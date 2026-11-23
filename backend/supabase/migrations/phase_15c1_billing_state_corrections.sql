-- Phase 15C-1. Preserve the invoice period and record provider termination separately.
BEGIN;

ALTER TABLE public.subscriptions ADD COLUMN razorpay_ended_at timestamptz;
ALTER TABLE public.consumer_checkouts ADD COLUMN last_transition_at timestamptz;
CREATE INDEX payment_events_reversal_review_idx ON public.payment_events (created_at, event_id)
    WHERE status = 'REVIEW_REQUIRED';
UPDATE public.payment_events SET status = 'REVIEW_REQUIRED', outcome = 'RECONCILIATION_REQUIRED', processed_at = NULL,
    payload = payload || jsonb_build_object('previousOutcome', outcome, 'previousProcessedAt', processed_at)
    WHERE status = 'PROCESSED' AND outcome = 'UNHANDLED_EVENT' AND payload_sha256 IS NOT NULL
      AND event_type ~ '^(refund[.]|payment[.]dispute[.])';
-- Older cancellation receipts did not prove that the provider transition or
-- its effective timestamp was committed. Permit a genuine signed replay.
UPDATE public.payment_events SET status = 'FAILED', outcome = 'CANCELLATION_REPLAY_REQUIRED', processed_at = NULL,
    payload = payload || jsonb_build_object('previousOutcome', outcome, 'previousProcessedAt', processed_at)
    WHERE status = 'PROCESSED' AND outcome = 'APPLIED' AND payload_sha256 IS NOT NULL
      AND event_type = 'subscription.cancelled';

-- Replace the old RPC signature so callers cannot bypass state validation.
DROP FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text);

CREATE FUNCTION public.apply_consumer_billing_event(
    p_event_id text, p_payload_sha256 text, p_checkout_id uuid, p_revision integer,
    p_provider_state text, p_paid_count integer, p_event_at timestamptz,
    p_charge jsonb, p_ignore_reason text, p_provider_ended_at timestamptz, p_signed_state text
)
RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    event_row public.payment_events;
    checkout public.consumer_checkouts;
    existing_sub public.subscriptions;
    effective_state text;
    is_current boolean;
    advances_period boolean;
    scheduled_cancel boolean;
    expected_states text[];
    terminal_end timestamptz;
    start_at timestamptz;
    end_at timestamptz;
    paid_at_value timestamptz;
    invoice_owner uuid;
    invoice_sub_id text;
    invoice_payment_id text;
    invoice_start_at timestamptz;
    invoice_end_at timestamptz;
    invoice_paid_at timestamptz;
    outcome_value text := 'APPLIED';
BEGIN
    SELECT * INTO STRICT event_row FROM public.payment_events WHERE event_id = p_event_id FOR UPDATE;
    IF event_row.payload_sha256 IS DISTINCT FROM p_payload_sha256 THEN
        RAISE EXCEPTION 'Event payload does not match' USING ERRCODE = '23514';
    END IF;
    IF event_row.status = 'REVIEW_REQUIRED' THEN RETURN 'RECONCILIATION_REQUIRED'; END IF;
    IF event_row.status = 'PROCESSED' THEN RETURN 'DUPLICATE'; END IF;

    IF p_ignore_reason = 'RECONCILIATION_REQUIRED' THEN
        IF event_row.event_type !~ '^(refund[.]|payment[.]dispute[.])' THEN
            RAISE EXCEPTION 'Expected a reversal event' USING ERRCODE = '23514';
        END IF;
        UPDATE public.payment_events SET status = 'REVIEW_REQUIRED',
            outcome = p_ignore_reason, error_message = NULL, processed_at = NULL
        WHERE event_id = p_event_id;
        RETURN p_ignore_reason;
    END IF;

    IF p_ignore_reason IS NOT NULL THEN
        outcome_value := p_ignore_reason;
    ELSE
        SELECT * INTO STRICT checkout FROM public.consumer_checkouts WHERE id = p_checkout_id;
        PERFORM pg_advisory_xact_lock(hashtextextended(checkout.user_id::text, 0));
        SELECT * INTO STRICT checkout FROM public.consumer_checkouts WHERE id = p_checkout_id FOR UPDATE;
        IF checkout.revision <> p_revision THEN
            RAISE EXCEPTION 'Checkout changed during provider verification' USING ERRCODE = '40001';
        END IF;
        IF checkout.provider_subscription_id IS NULL OR p_provider_state IS NULL
           OR p_provider_state NOT IN ('created', 'authenticated', 'active', 'resumed', 'pending', 'halted', 'paused', 'cancelled', 'completed', 'expired')
           OR p_paid_count IS NULL OR p_paid_count < 0 OR p_paid_count > checkout.total_count THEN
            RAISE EXCEPTION 'Invalid provider subscription snapshot' USING ERRCODE = '23514';
        END IF;

        -- Compare state-changing events under the same lock as the checkout update.
        -- A provider GET may lag a newly delivered event. Leave that event retryable.
        expected_states := CASE event_row.event_type
            WHEN 'subscription.authenticated' THEN ARRAY['authenticated']
            WHEN 'subscription.activated' THEN ARRAY['active']
            WHEN 'subscription.pending' THEN ARRAY['pending']
            WHEN 'subscription.halted' THEN ARRAY['halted']
            WHEN 'subscription.paused' THEN ARRAY['paused']
            WHEN 'subscription.resumed' THEN ARRAY['resumed', 'active']
            WHEN 'subscription.cancelled' THEN ARRAY['cancelled']
            WHEN 'subscription.completed' THEN ARRAY['completed']
            WHEN 'subscription.expired' THEN ARRAY['expired']
            WHEN 'subscription.updated' THEN CASE
                WHEN p_signed_state = 'resumed' THEN ARRAY['resumed', 'active']
                WHEN p_signed_state IS NOT NULL THEN ARRAY[p_signed_state] END
        END;
        IF event_row.event_type = 'subscription.updated' AND p_signed_state IS NULL THEN
            RAISE EXCEPTION 'Subscription update has no signed state' USING ERRCODE = 'P1501';
        END IF;

        effective_state := p_provider_state;
        IF (checkout.provider_state IN ('cancelled', 'completed', 'expired')
                AND checkout.provider_state <> p_provider_state)
           OR p_paid_count < checkout.provider_paid_count
           OR (p_event_at < checkout.last_event_at AND p_provider_state NOT IN ('cancelled', 'completed', 'expired')) THEN
            effective_state := coalesce(checkout.provider_state, p_provider_state);
        END IF;

        IF expected_states IS NOT NULL THEN
            IF p_event_at < checkout.last_transition_at
               AND NOT (expected_states && ARRAY['cancelled', 'completed', 'expired']) THEN
                UPDATE public.payment_events SET status = 'PROCESSED', outcome = 'SUPERSEDED',
                    error_message = NULL, processed_at = now() WHERE event_id = p_event_id;
                RETURN 'SUPERSEDED';
            END IF;
            IF NOT (p_provider_state = ANY(expected_states) AND effective_state = ANY(expected_states)) THEN
                RAISE EXCEPTION 'Provider state has not confirmed the subscription event' USING ERRCODE = 'P1501';
            END IF;
        END IF;

        SELECT * INTO existing_sub FROM public.subscriptions WHERE user_id = checkout.user_id FOR UPDATE;
        is_current := existing_sub.razorpay_subscription_id IS NOT DISTINCT FROM checkout.provider_subscription_id;
        IF effective_state = 'cancelled' THEN
            IF p_provider_state = 'cancelled' THEN
                IF p_provider_ended_at IS NULL OR NOT isfinite(p_provider_ended_at)
                   OR p_provider_ended_at <= to_timestamp(0) OR p_provider_ended_at > statement_timestamp() THEN
                    RAISE EXCEPTION 'Provider cancellation end time is unconfirmed' USING ERRCODE = 'P1501';
                END IF;
                terminal_end := p_provider_ended_at;
            END IF;
            IF is_current THEN
                terminal_end := least(terminal_end, existing_sub.razorpay_ended_at);
            END IF;
        END IF;

        IF p_charge IS NOT NULL THEN
            start_at := (p_charge->>'periodStart')::timestamptz;
            end_at := (p_charge->>'periodEnd')::timestamptz;
            paid_at_value := (p_charge->>'paidAt')::timestamptz;
            IF (p_charge->>'amountPaise')::integer IS DISTINCT FROM checkout.amount_paise
               OR p_charge->>'currency' IS DISTINCT FROM checkout.currency
               OR start_at IS NULL OR end_at IS NULL OR paid_at_value IS NULL OR start_at >= end_at
               OR coalesce(p_charge->>'paymentId', '') !~ '^pay_[A-Za-z0-9]{8,40}$'
               OR coalesce(p_charge->>'invoiceId', '') !~ '^inv_[A-Za-z0-9]{8,40}$' THEN
                RAISE EXCEPTION 'Charge does not match checkout' USING ERRCODE = '23514';
            END IF;

            INSERT INTO public.invoices (
                user_id, subscription_id, amount_paid, currency, status, paid_at,
                razorpay_invoice_id, razorpay_payment_id, razorpay_subscription_id, billing_period_start, billing_period_end
            ) VALUES (
                checkout.user_id, existing_sub.id, checkout.amount_paise / 100.0, checkout.currency, 'paid', paid_at_value,
                p_charge->>'invoiceId', p_charge->>'paymentId', checkout.provider_subscription_id, start_at, end_at
            ) ON CONFLICT (razorpay_invoice_id) DO NOTHING;
            SELECT user_id, razorpay_subscription_id, razorpay_payment_id, billing_period_start, billing_period_end, paid_at
                INTO STRICT invoice_owner, invoice_sub_id, invoice_payment_id, invoice_start_at, invoice_end_at, invoice_paid_at
                FROM public.invoices WHERE razorpay_invoice_id = p_charge->>'invoiceId';
            IF invoice_owner <> checkout.user_id OR invoice_sub_id <> checkout.provider_subscription_id
               OR invoice_payment_id <> p_charge->>'paymentId'
               OR invoice_start_at IS DISTINCT FROM start_at OR invoice_end_at IS DISTINCT FROM end_at
               OR invoice_paid_at IS DISTINCT FROM paid_at_value THEN
                RAISE EXCEPTION 'Invoice belongs to a different checkout' USING ERRCODE = '23514';
            END IF;
        END IF;

        advances_period := p_charge IS NOT NULL
            AND (is_current OR checkout.state = 'open')
            AND (NOT is_current OR existing_sub.verified_paid_at IS NULL OR end_at > existing_sub.current_period_end);
        scheduled_cancel := is_current AND effective_state NOT IN ('cancelled', 'completed', 'expired')
            AND coalesce(existing_sub.cancel_at_period_end, false);

        -- Preserve a trial until money has been verified. A late invoice from a
        -- closed checkout still enters the ledger but cannot replace a newer subscription.
        IF advances_period OR (is_current AND existing_sub.verified_paid_at IS NOT NULL) THEN
            INSERT INTO public.subscriptions (
                user_id, tier, interval, status, provider, razorpay_subscription_id, razorpay_payment_id,
                razorpay_state, verified_paid_at, current_period_start, current_period_end, cancel_at_period_end, razorpay_ended_at
            ) VALUES (
                checkout.user_id, checkout.tier, checkout.interval,
                (CASE effective_state
                    WHEN 'pending' THEN 'past_due' WHEN 'halted' THEN 'past_due' WHEN 'paused' THEN 'past_due'
                    WHEN 'cancelled' THEN 'canceled' WHEN 'completed' THEN 'canceled'
                    WHEN 'active' THEN 'active' WHEN 'resumed' THEN 'active' ELSE 'incomplete'
                END)::public.subscription_status,
                'razorpay', checkout.provider_subscription_id,
                CASE WHEN advances_period THEN p_charge->>'paymentId' ELSE existing_sub.razorpay_payment_id END,
                effective_state, CASE WHEN advances_period THEN paid_at_value ELSE existing_sub.verified_paid_at END,
                CASE WHEN advances_period THEN
                    CASE WHEN is_current AND existing_sub.verified_paid_at IS NOT NULL
                           AND start_at <= existing_sub.current_period_end
                         THEN least(existing_sub.current_period_start, start_at) ELSE start_at END
                    ELSE existing_sub.current_period_start END,
                CASE WHEN advances_period THEN end_at ELSE existing_sub.current_period_end END,
                scheduled_cancel, terminal_end
            ) ON CONFLICT (user_id) DO UPDATE SET
                tier = EXCLUDED.tier, interval = EXCLUDED.interval, status = EXCLUDED.status,
                provider = EXCLUDED.provider, razorpay_subscription_id = EXCLUDED.razorpay_subscription_id,
                razorpay_payment_id = EXCLUDED.razorpay_payment_id, razorpay_state = EXCLUDED.razorpay_state,
                verified_paid_at = EXCLUDED.verified_paid_at, current_period_start = EXCLUDED.current_period_start,
                current_period_end = EXCLUDED.current_period_end, cancel_at_period_end = EXCLUDED.cancel_at_period_end,
                razorpay_ended_at = EXCLUDED.razorpay_ended_at,
                canceled_at = CASE WHEN scheduled_cancel THEN public.subscriptions.canceled_at ELSE terminal_end END;
            UPDATE public.invoices SET subscription_id = (
                SELECT id FROM public.subscriptions WHERE user_id = checkout.user_id
            ) WHERE razorpay_invoice_id = p_charge->>'invoiceId' AND subscription_id IS NULL;
        ELSIF is_current THEN
            UPDATE public.subscriptions SET razorpay_state = effective_state, razorpay_ended_at = terminal_end,
                cancel_at_period_end = scheduled_cancel
            WHERE user_id = checkout.user_id;
        END IF;

        UPDATE public.consumer_checkouts SET
            state = CASE WHEN effective_state IN ('cancelled', 'completed', 'expired')
                AND (p_paid_count = 0 OR p_charge IS NOT NULL OR (is_current AND existing_sub.verified_paid_at IS NOT NULL))
                THEN 'closed' ELSE checkout.state END,
            provider_state = effective_state,
            provider_paid_count = greatest(checkout.provider_paid_count, p_paid_count),
            last_event_at = greatest(checkout.last_event_at, p_event_at),
            last_transition_at = CASE WHEN expected_states IS NOT NULL
                THEN greatest(checkout.last_transition_at, p_event_at) ELSE checkout.last_transition_at END,
            revision = checkout.revision + 1
        WHERE id = checkout.id;
    END IF;

    UPDATE public.payment_events SET status = 'PROCESSED', outcome = outcome_value,
        error_message = NULL, processed_at = now()
    WHERE event_id = p_event_id;
    RETURN outcome_value;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text, timestamptz, text) TO service_role;

COMMIT;
