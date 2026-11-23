BEGIN;

CREATE TABLE public.consumer_payment_reversals (
    payment_id text PRIMARY KEY REFERENCES public.invoices(razorpay_payment_id),
    refunded_paise bigint NOT NULL CHECK (refunded_paise >= 0),
    refund_cutoff timestamptz,
    dispute_cutoff timestamptz,
    effective_termination_at timestamptz GENERATED ALWAYS AS (least(refund_cutoff, dispute_cutoff)) STORED
);

CREATE TABLE public.consumer_processed_refunds (
    refund_id text PRIMARY KEY,
    payment_id text NOT NULL REFERENCES public.invoices(razorpay_payment_id),
    amount_paise bigint NOT NULL CHECK (amount_paise > 0),
    effective_epoch bigint,
    timestamp_source text CHECK (timestamp_source IN ('provider_processed_at', 'signed_processed_at', 'webhook_created_at')),
    source_event_id text NOT NULL REFERENCES public.payment_events(event_id),
    CHECK ((effective_epoch IS NULL) = (timestamp_source IS NULL))
);

CREATE TABLE public.consumer_payment_disputes (
    dispute_id text PRIMARY KEY,
    payment_id text NOT NULL REFERENCES public.invoices(razorpay_payment_id),
    amount_paise bigint NOT NULL CHECK (amount_paise > 0),
    status text NOT NULL CHECK (status IN ('open', 'under_review', 'action_required', 'won', 'lost')),
    effective_epoch bigint NOT NULL,
    outcome_epoch bigint NOT NULL CHECK (outcome_epoch >= effective_epoch),
    previous_final_epoch bigint CHECK (previous_final_epoch < outcome_epoch),
    timestamp_source text NOT NULL CHECK (timestamp_source IN ('provider_resolved_at', 'signed_resolved_at', 'webhook_created_at')),
    source_event_id text NOT NULL REFERENCES public.payment_events(event_id)
);

CREATE TABLE public.consumer_reversal_review_audit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id text NOT NULL REFERENCES public.payment_events(event_id),
    operator_id uuid NOT NULL,
    reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000),
    outcome text NOT NULL,
    decided_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.consumer_payment_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumer_processed_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumer_payment_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumer_reversal_review_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.consumer_payment_reversals, public.consumer_processed_refunds,
    public.consumer_payment_disputes, public.consumer_reversal_review_audit FROM PUBLIC, anon, authenticated, service_role;
CREATE POLICY consumer_reversal_service_read ON public.consumer_payment_reversals FOR SELECT TO service_role USING (true);
CREATE POLICY consumer_refund_service_read ON public.consumer_processed_refunds FOR SELECT TO service_role USING (true);
CREATE POLICY consumer_dispute_service_read ON public.consumer_payment_disputes FOR SELECT TO service_role USING (true);
CREATE POLICY consumer_reversal_audit_service_read ON public.consumer_reversal_review_audit FOR SELECT TO service_role USING (true);
GRANT SELECT ON public.consumer_payment_reversals, public.consumer_processed_refunds,
    public.consumer_payment_disputes, public.consumer_reversal_review_audit TO service_role;

CREATE INDEX consumer_processed_refunds_payment_idx ON public.consumer_processed_refunds(payment_id);
CREATE INDEX consumer_payment_disputes_payment_idx ON public.consumer_payment_disputes(payment_id);
CREATE INDEX consumer_reversal_review_audit_event_idx ON public.consumer_reversal_review_audit(event_id);
CREATE INDEX consumer_verified_invoices_user_idx ON public.invoices(user_id, billing_period_end)
    WHERE razorpay_invoice_id IS NOT NULL;

-- Preserve the provider cancellation cutoff when the user's subscription row
-- later points to a replacement provider subscription.
ALTER TABLE public.consumer_checkouts ADD COLUMN provider_ended_at timestamptz;
UPDATE public.consumer_checkouts c SET provider_ended_at = s.razorpay_ended_at
FROM public.subscriptions s
WHERE c.provider_subscription_id = s.razorpay_subscription_id AND c.user_id = s.user_id
    AND s.razorpay_ended_at IS NOT NULL;

CREATE FUNCTION public.remember_consumer_checkout_end() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    UPDATE public.consumer_checkouts
    SET provider_ended_at = least(provider_ended_at, NEW.razorpay_ended_at)
    WHERE provider_subscription_id = NEW.razorpay_subscription_id AND user_id = NEW.user_id;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.remember_consumer_checkout_end() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER remember_consumer_checkout_end
AFTER INSERT OR UPDATE OF razorpay_ended_at ON public.subscriptions
FOR EACH ROW WHEN (NEW.razorpay_ended_at IS NOT NULL)
EXECUTE FUNCTION public.remember_consumer_checkout_end();

CREATE FUNCTION public.apply_consumer_reversal(
    p_event_id text, p_digest text, p_evidence jsonb, p_operator uuid, p_reason text, p_dismiss boolean
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    event_row public.payment_events;
    receipt public.invoices;
    owner_id uuid;
    existing_dispute public.consumer_payment_disputes;
    provider_refund record;
    provider_dispute record;
    replaces_final_dispute boolean;
    signed_dispute_epoch bigint;
    captured bigint;
    provider_total bigint;
    total bigint;
    snapshot_count bigint;
    snapshot_unique_count bigint;
    refund_end timestamptz;
    dispute_end timestamptz;
    resolution text;
    issue text := p_evidence->>'reason';
    decision text := p_evidence->>'decision';
    refund_event boolean;
BEGIN
    SELECT * INTO STRICT event_row FROM public.payment_events WHERE event_id = p_event_id FOR UPDATE;
    IF p_digest IS NULL OR event_row.payload_sha256 IS DISTINCT FROM p_digest
       OR event_row.event_type !~ '^(refund[.]|payment[.]dispute[.])' THEN
        RAISE EXCEPTION 'Expected a signed reversal receipt' USING ERRCODE = '23514';
    END IF;
    IF p_operator IS NOT NULL AND (
        p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 1000 OR NOT EXISTS (
            SELECT 1 FROM auth.users WHERE id = p_operator
                AND raw_app_meta_data->>'role' = 'Platform Super Admin' AND lower(coalesce(email, '')) <> 'demo@sweatfix.com'
        )
    ) THEN
        RAISE EXCEPTION 'A review decision requires an authorized operator and reason' USING ERRCODE = '42501';
    END IF;
    IF event_row.status = 'PROCESSED' AND NOT (
        p_operator IS NOT NULL AND NOT p_dismiss AND event_row.outcome = 'REVIEW_DISMISSED'
    ) THEN
        IF p_operator IS NOT NULL AND p_dismiss AND event_row.outcome = 'DISPUTE_LOST' AND NOT EXISTS (
            SELECT 1 FROM public.consumer_reversal_review_audit
            WHERE event_id = p_event_id AND outcome = 'LOSS_ACKNOWLEDGED'
        ) THEN
            INSERT INTO public.consumer_reversal_review_audit(event_id, operator_id, reason, outcome)
            VALUES (p_event_id, p_operator, p_reason, 'LOSS_ACKNOWLEDGED');
            RETURN 'LOSS_ACKNOWLEDGED';
        END IF;
        RETURN 'DUPLICATE';
    END IF;
    IF p_operator IS NOT NULL AND event_row.status <> 'REVIEW_REQUIRED'
        AND event_row.outcome IS DISTINCT FROM 'REVIEW_DISMISSED' THEN
        RETURN 'NOT_IN_REVIEW';
    END IF;
    IF p_dismiss AND p_operator IS NOT NULL THEN
        IF event_row.event_type IN ('payment.dispute.closed', 'payment.dispute.withdrawn') AND NOT EXISTS (
            SELECT 1 FROM public.consumer_payment_disputes d
            WHERE d.dispute_id = event_row.payload->>'reversalId' AND d.payment_id = event_row.payload->>'paymentId'
                AND d.status IN ('won', 'lost')
        ) THEN
            RETURN 'FINAL_OUTCOME_REQUIRED';
        END IF;
        INSERT INTO public.consumer_reversal_review_audit(event_id, operator_id, reason, outcome)
        VALUES (p_event_id, p_operator, p_reason, 'REVIEW_DISMISSED');
        UPDATE public.payment_events SET status = 'PROCESSED', outcome = 'REVIEW_DISMISSED',
            processed_at = now(), error_message = NULL WHERE event_id = p_event_id;
        RETURN 'REVIEW_DISMISSED';
    END IF;

    refund_event := event_row.event_type LIKE 'refund.%';
    IF issue IS NULL THEN
        SELECT user_id INTO owner_id FROM public.consumer_checkouts
        WHERE provider_subscription_id = p_evidence->>'subscriptionId';
        IF owner_id IS NOT NULL THEN
            PERFORM pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
        END IF;
        SELECT i.* INTO receipt FROM public.invoices i
        JOIN public.consumer_checkouts c ON c.provider_subscription_id = i.razorpay_subscription_id
            AND c.user_id = i.user_id
        JOIN public.subscriptions s ON s.id = i.subscription_id AND s.user_id = i.user_id
        WHERE i.razorpay_payment_id = event_row.payload->>'paymentId'
            AND i.razorpay_payment_id = p_evidence->>'paymentId'
            AND i.razorpay_invoice_id = p_evidence->>'invoiceId'
            AND i.razorpay_subscription_id = p_evidence->>'subscriptionId'
            AND c.mode = split_part(p_event_id, ':', 2)
            AND i.currency = p_evidence->>'currency' AND i.currency = c.currency AND i.status = 'paid'
            AND i.amount_paid * 100 = (p_evidence->>'capturedPaise')::bigint
            AND i.amount_paid * 100 = c.amount_paise
            AND i.paid_at = (p_evidence->>'paidAt')::timestamptz
            AND i.billing_period_start = (p_evidence->>'periodStart')::timestamptz
            AND i.billing_period_end = (p_evidence->>'periodEnd')::timestamptz;
        IF NOT FOUND THEN
            issue := 'VERIFIED_INVOICE_BINDING_NOT_FOUND';
        ELSE
            captured := receipt.amount_paid * 100;
            provider_total := (p_evidence->>'refundedPaise')::bigint;
        END IF;
    END IF;

    IF issue IS NULL AND refund_event THEN
        IF decision = 'REFUND_STATUS_RECORDED' THEN
            resolution := 'REFUND_STATUS_RECORDED';
        ELSIF decision = 'REFUND_PROCESSED' AND event_row.event_type = 'refund.processed' THEN
            -- The candidate snapshot can lag a concurrent delivery. It may supply
            -- missing timestamp evidence but cannot subtract a committed refund.
            SELECT coalesce(sum(amount), 0), count(*), count(DISTINCT id)
            INTO total, snapshot_count, snapshot_unique_count
            FROM jsonb_to_recordset(p_evidence->'refunds') AS r(id text, amount bigint);
            IF snapshot_count <> snapshot_unique_count OR total IS DISTINCT FROM provider_total OR total > captured OR NOT EXISTS (
                SELECT 1 FROM jsonb_to_recordset(p_evidence->'refunds') AS r(id text, amount bigint)
                WHERE id = event_row.payload->>'reversalId' AND amount = (event_row.payload->>'amountPaise')::bigint
            ) OR EXISTS (
                SELECT 1 FROM jsonb_to_recordset(p_evidence->'refunds') AS r(id text, amount bigint, epoch bigint, source text)
                LEFT JOIN public.consumer_processed_refunds f ON f.refund_id = r.id
                WHERE r.id !~ '^rfnd_[a-zA-Z0-9]{8,40}$' OR r.amount IS NULL OR r.amount <= 0 OR r.amount > captured
                   OR (r.epoch IS NULL) <> (r.source IS NULL)
                   OR (r.source = 'webhook_created_at' AND (r.id IS DISTINCT FROM event_row.payload->>'reversalId'
                       OR r.epoch IS DISTINCT FROM (event_row.payload->>'createdAt')::bigint))
                   OR (r.source = 'signed_processed_at' AND (r.id IS DISTINCT FROM event_row.payload->>'reversalId'
                       OR r.epoch IS DISTINCT FROM (event_row.payload->>'signedResolutionAt')::bigint))
                   OR (r.epoch IS NOT NULL AND (to_timestamp(r.epoch) < receipt.paid_at OR to_timestamp(r.epoch) > now()))
                   OR (f.refund_id IS NOT NULL AND (f.payment_id <> receipt.razorpay_payment_id OR f.amount_paise <> r.amount
                       OR (f.timestamp_source IN ('provider_processed_at', 'signed_processed_at')
                           AND r.source IN ('provider_processed_at', 'signed_processed_at')
                           AND f.effective_epoch <> r.epoch)))
            ) OR EXISTS (
                SELECT 1 FROM jsonb_to_recordset(p_evidence->'refundRecords') AS r(id text, status text)
                JOIN public.consumer_processed_refunds f ON f.refund_id = r.id AND f.payment_id = receipt.razorpay_payment_id
                WHERE r.status <> 'processed'
            ) THEN
                issue := 'REFUND_LEDGER_CONFLICT';
            ELSE
                SELECT coalesce(sum(amount), 0) INTO total FROM (
                    SELECT f.refund_id, f.amount_paise AS amount FROM public.consumer_processed_refunds f
                    WHERE f.payment_id = receipt.razorpay_payment_id
                    UNION
                    SELECT r.id, r.amount FROM jsonb_to_recordset(p_evidence->'refunds') AS r(id text, amount bigint)
                ) totals;
                IF total > captured OR (total > provider_total AND EXISTS (
                    SELECT 1 FROM jsonb_to_recordset(p_evidence->'refunds') AS r(id text)
                    WHERE NOT EXISTS (SELECT 1 FROM public.consumer_processed_refunds f WHERE f.refund_id = r.id)
                )) THEN
                    issue := 'REFUND_LEDGER_AGGREGATE_CONFLICT';
                ELSE
                    FOR provider_refund IN
                        SELECT * FROM jsonb_to_recordset(p_evidence->'refunds') AS r(id text, amount bigint, epoch bigint, source text)
                    LOOP
                        INSERT INTO public.consumer_processed_refunds AS f
                            (refund_id, payment_id, amount_paise, effective_epoch, timestamp_source, source_event_id)
                        VALUES (provider_refund.id, receipt.razorpay_payment_id, provider_refund.amount,
                            provider_refund.epoch, provider_refund.source, p_event_id)
                        ON CONFLICT (refund_id) DO UPDATE SET
                            effective_epoch = EXCLUDED.effective_epoch, timestamp_source = EXCLUDED.timestamp_source,
                            source_event_id = EXCLUDED.source_event_id
                        WHERE f.payment_id = EXCLUDED.payment_id AND f.amount_paise = EXCLUDED.amount_paise
                          AND EXCLUDED.effective_epoch IS NOT NULL
                          AND (f.effective_epoch IS NULL
                            OR (f.timestamp_source = 'webhook_created_at' AND
                                (EXCLUDED.timestamp_source IN ('provider_processed_at', 'signed_processed_at')
                                    OR EXCLUDED.effective_epoch < f.effective_epoch)));
                        IF NOT EXISTS (SELECT 1 FROM public.consumer_processed_refunds f
                            WHERE f.refund_id = provider_refund.id AND f.payment_id = receipt.razorpay_payment_id
                                AND f.amount_paise = provider_refund.amount) THEN
                            RAISE EXCEPTION 'Refund identity changed concurrently' USING ERRCODE = '40001';
                        END IF;
                    END LOOP;

                    SELECT CASE WHEN count(*) = count(effective_epoch) AND sum(amount_paise) = captured
                            THEN to_timestamp(max(effective_epoch)) END
                    INTO refund_end FROM public.consumer_processed_refunds WHERE payment_id = receipt.razorpay_payment_id;

                    INSERT INTO public.consumer_payment_reversals AS p (payment_id, refunded_paise, refund_cutoff)
                    VALUES (receipt.razorpay_payment_id, total, refund_end)
                    ON CONFLICT (payment_id) DO UPDATE
                    SET refunded_paise = EXCLUDED.refunded_paise, refund_cutoff = EXCLUDED.refund_cutoff;

                    IF total = captured AND refund_end IS NULL THEN
                        issue := 'MISSING_CUMULATIVE_REFUND_TIMESTAMPS';
                    ELSE
                        resolution := CASE WHEN refund_end IS NOT NULL THEN 'FULL_REFUND_VERIFIED' ELSE 'PARTIAL_REFUND_VERIFIED' END;
                    END IF;
                END IF;
            END IF;
        ELSE
            issue := 'REFUND_DECISION_UNVERIFIED';
        END IF;
    ELSIF issue IS NULL THEN
        SELECT * INTO provider_dispute FROM jsonb_to_record(p_evidence->'dispute')
            AS d(id text, status text, amount bigint, epoch bigint, source text);
        SELECT * INTO existing_dispute FROM public.consumer_payment_disputes WHERE dispute_id = provider_dispute.id;
        signed_dispute_epoch := CASE WHEN event_row.payload->>'createdAt' ~ '^[1-9][0-9]{0,11}$'
            THEN (event_row.payload->>'createdAt')::bigint END;
        replaces_final_dispute := coalesce(existing_dispute.status IN ('won', 'lost')
            AND provider_dispute.status IN ('won', 'lost') AND existing_dispute.status <> provider_dispute.status, false);
        IF decision IS DISTINCT FROM 'DISPUTE_RECORDED'
            OR provider_dispute.id IS DISTINCT FROM event_row.payload->>'reversalId'
            OR provider_dispute.amount IS DISTINCT FROM (event_row.payload->>'amountPaise')::bigint
            OR provider_dispute.status IS NULL OR provider_dispute.source IS NULL
            OR provider_dispute.epoch IS NULL OR to_timestamp(provider_dispute.epoch) < receipt.paid_at
            OR to_timestamp(provider_dispute.epoch) > now()
            OR (provider_dispute.status IN ('won', 'lost') AND event_row.event_type <> 'payment.dispute.' || provider_dispute.status
                AND NOT (NOT replaces_final_dispute AND p_operator IS NOT NULL AND provider_dispute.source = 'provider_resolved_at'
                    AND event_row.event_type IN ('payment.dispute.closed', 'payment.dispute.withdrawn')))
            OR (provider_dispute.source = 'webhook_created_at' AND
                (provider_dispute.epoch IS DISTINCT FROM (event_row.payload->>'createdAt')::bigint
                OR (provider_dispute.status IN ('won', 'lost')
                    AND event_row.event_type <> 'payment.dispute.' || provider_dispute.status)))
            OR (provider_dispute.source = 'signed_resolved_at' AND
                (provider_dispute.epoch IS DISTINCT FROM (event_row.payload->>'signedResolutionAt')::bigint
                OR event_row.event_type <> 'payment.dispute.' || provider_dispute.status))
            OR (existing_dispute.dispute_id IS NOT NULL AND (
                existing_dispute.payment_id <> receipt.razorpay_payment_id OR existing_dispute.amount_paise <> provider_dispute.amount
                OR (existing_dispute.status = provider_dispute.status AND existing_dispute.status IN ('won', 'lost')
                    AND existing_dispute.timestamp_source IN ('provider_resolved_at', 'signed_resolved_at')
                    AND provider_dispute.source IN ('provider_resolved_at', 'signed_resolved_at')
                    AND existing_dispute.effective_epoch <> provider_dispute.epoch
                    AND (existing_dispute.previous_final_epoch IS NULL
                        OR provider_dispute.epoch > existing_dispute.previous_final_epoch)))) THEN
            issue := 'DISPUTE_LEDGER_CONFLICT';
        ELSIF replaces_final_dispute AND (provider_dispute.epoch = existing_dispute.outcome_epoch
            OR signed_dispute_epoch = existing_dispute.outcome_epoch) THEN
            issue := 'DISPUTE_OUTCOME_TIME_CONFLICT';
        ELSIF (replaces_final_dispute AND (provider_dispute.epoch < existing_dispute.outcome_epoch
            OR signed_dispute_epoch < existing_dispute.outcome_epoch))
            OR (existing_dispute.status IN ('won', 'lost') AND provider_dispute.status NOT IN ('won', 'lost'))
            OR provider_dispute.epoch <= existing_dispute.previous_final_epoch THEN
            resolution := 'SUPERSEDED';
        ELSE
            INSERT INTO public.consumer_payment_disputes AS d
                (dispute_id, payment_id, amount_paise, status, effective_epoch, outcome_epoch,
                    previous_final_epoch, timestamp_source, source_event_id)
            VALUES (provider_dispute.id, receipt.razorpay_payment_id, provider_dispute.amount, provider_dispute.status,
                provider_dispute.epoch, provider_dispute.epoch, CASE WHEN replaces_final_dispute THEN existing_dispute.outcome_epoch END,
                provider_dispute.source, p_event_id)
            ON CONFLICT (dispute_id) DO UPDATE SET status = EXCLUDED.status, effective_epoch = EXCLUDED.effective_epoch,
                -- A more precise cutoff can move earlier without making an older
                -- opposing outcome eligible to replace the committed outcome.
                outcome_epoch = greatest(d.outcome_epoch, EXCLUDED.outcome_epoch),
                previous_final_epoch = coalesce(EXCLUDED.previous_final_epoch, d.previous_final_epoch),
                timestamp_source = EXCLUDED.timestamp_source,
                source_event_id = CASE WHEN d.status = EXCLUDED.status AND d.status = 'lost'
                    THEN d.source_event_id ELSE EXCLUDED.source_event_id END
            WHERE d.payment_id = EXCLUDED.payment_id AND d.amount_paise = EXCLUDED.amount_paise
              AND (replaces_final_dispute OR (d.status NOT IN ('won', 'lost') AND
                    (EXCLUDED.status IN ('won', 'lost') OR EXCLUDED.effective_epoch >= d.effective_epoch))
                   OR (d.status = EXCLUDED.status AND d.status IN ('won', 'lost')
                       AND d.timestamp_source = 'webhook_created_at'
                       AND (EXCLUDED.timestamp_source IN ('provider_resolved_at', 'signed_resolved_at')
                           OR EXCLUDED.effective_epoch < d.effective_epoch)));

            IF NOT EXISTS (SELECT 1 FROM public.consumer_payment_disputes d
                WHERE d.dispute_id = provider_dispute.id AND d.payment_id = receipt.razorpay_payment_id
                    AND d.amount_paise = provider_dispute.amount) THEN
                RAISE EXCEPTION 'Dispute identity changed concurrently' USING ERRCODE = '40001';
            END IF;
            SELECT to_timestamp(min(effective_epoch)) INTO dispute_end FROM public.consumer_payment_disputes
            WHERE payment_id = receipt.razorpay_payment_id AND status = 'lost';
            IF dispute_end IS NOT NULL OR replaces_final_dispute THEN
                INSERT INTO public.consumer_payment_reversals AS p (payment_id, refunded_paise, dispute_cutoff)
                VALUES (receipt.razorpay_payment_id, 0, dispute_end)
                ON CONFLICT (payment_id) DO UPDATE SET dispute_cutoff = EXCLUDED.dispute_cutoff;
            END IF;
            resolution := CASE WHEN provider_dispute.status = 'lost' THEN 'DISPUTE_LOST'
                WHEN provider_dispute.status = 'won' THEN 'DISPUTE_WON' ELSE 'DISPUTE_REVIEW_OPEN' END;
            IF coalesce((p_evidence->>'disputeNeedsReview')::boolean, false) THEN
                issue := 'DISPUTE_FINAL_OUTCOME_UNCONFIRMED';
            END IF;
        END IF;
    END IF;

    IF issue IS NOT NULL THEN resolution := 'RECONCILIATION_REQUIRED'; END IF;
    UPDATE public.payment_events SET
        status = CASE WHEN issue IS NULL THEN 'PROCESSED' ELSE 'REVIEW_REQUIRED' END,
        outcome = resolution, error_message = issue, processed_at = CASE WHEN issue IS NULL THEN now() END,
        payload = payload || jsonb_build_object('verification', p_evidence, 'reviewReason', issue,
            'localInvoiceId', receipt.id, 'localSubscriptionId', receipt.subscription_id, 'verifiedUserId', receipt.user_id,
            'refundCutoff', refund_end, 'disputeCutoff', dispute_end,
            'previousDisputeOutcome', CASE WHEN replaces_final_dispute THEN jsonb_build_object(
                'status', existing_dispute.status, 'epoch', existing_dispute.effective_epoch,
                'outcomeEpoch', existing_dispute.outcome_epoch,
                'source', existing_dispute.timestamp_source, 'eventId', existing_dispute.source_event_id) END)
    WHERE event_id = p_event_id;
    IF p_operator IS NOT NULL THEN
        INSERT INTO public.consumer_reversal_review_audit(event_id, operator_id, reason, outcome)
        VALUES (p_event_id, p_operator, p_reason, resolution);
    END IF;
    RETURN resolution;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_consumer_reversal(text, text, jsonb, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_consumer_reversal(text, text, jsonb, uuid, text, boolean) TO service_role;

CREATE VIEW public.consumer_reversal_reviews AS
SELECT e.event_id, e.event_type, e.payload, e.payload_sha256, e.created_at, e.status, e.outcome, e.error_message, e.processed_at,
    d.status AS dispute_status,
    coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM public.consumer_reversal_review_audit a
        WHERE a.event_id = e.event_id), '[]'::jsonb) AS decisions
FROM public.payment_events e
LEFT JOIN public.consumer_payment_disputes d ON d.source_event_id = e.event_id
WHERE (e.status = 'REVIEW_REQUIRED' AND NOT (
    (e.error_message IS NOT DISTINCT FROM 'DISPUTE_FINAL_OUTCOME_UNCONFIRMED' AND EXISTS (
        SELECT 1 FROM public.consumer_payment_disputes final
        WHERE final.dispute_id = e.payload->>'reversalId' AND final.payment_id = e.payload->>'paymentId'
          AND final.status IN ('won', 'lost')
    )) OR (e.error_message IS NOT DISTINCT FROM 'MISSING_CUMULATIVE_REFUND_TIMESTAMPS' AND EXISTS (
        SELECT 1 FROM public.consumer_payment_reversals r
        WHERE r.payment_id = e.payload->>'paymentId' AND r.refund_cutoff IS NOT NULL
    ))
)) OR d.status IN ('open', 'under_review', 'action_required')
    OR (d.status = 'lost' AND NOT EXISTS (SELECT 1 FROM public.consumer_reversal_review_audit a
        WHERE a.event_id = e.event_id AND a.outcome = 'LOSS_ACKNOWLEDGED'));
REVOKE ALL ON public.consumer_reversal_reviews FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.consumer_reversal_reviews TO service_role;

-- PostgREST computed field. Subscriptions and invoice coverage share one read
-- snapshot, including a concurrent renewal or reversal transaction.
CREATE FUNCTION public.paid_coverage(public.subscriptions) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'paymentId', i.razorpay_payment_id, 'providerSubscriptionId', i.razorpay_subscription_id,
        'periodStart', i.billing_period_start, 'periodEnd', i.billing_period_end, 'paidAt', i.paid_at,
        'reversedAt', r.effective_termination_at,
        'providerState', c.provider_state, 'providerEndedAt', c.provider_ended_at
    ) ORDER BY i.billing_period_end DESC, i.id), '[]'::jsonb)
    FROM public.invoices i
    JOIN public.consumer_checkouts c ON c.provider_subscription_id = i.razorpay_subscription_id AND c.user_id = i.user_id
    LEFT JOIN public.consumer_payment_reversals r ON r.payment_id = i.razorpay_payment_id
    WHERE i.user_id = $1.user_id AND i.subscription_id = $1.id AND i.razorpay_invoice_id IS NOT NULL
        AND ($1.user_id = auth.uid() OR current_setting('role', true) = 'service_role');
$$;
REVOKE ALL ON FUNCTION public.paid_coverage(public.subscriptions) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.paid_coverage(public.subscriptions) TO authenticated, service_role;

COMMIT;
