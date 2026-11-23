-- Phase 15B. Keep trial provisioning and the existing billing tables.
BEGIN;

ALTER TABLE public.subscriptions
    ADD COLUMN verified_paid_at timestamptz,
    ADD COLUMN razorpay_state text,
    ADD CONSTRAINT subscriptions_verified_charge_requires_provider_period CHECK (
        verified_paid_at IS NULL OR (
            provider = 'razorpay' AND razorpay_subscription_id IS NOT NULL
            AND razorpay_payment_id IS NOT NULL AND razorpay_state IS NOT NULL
            AND current_period_end > current_period_start
        )
    );

ALTER TABLE public.invoices
    ADD COLUMN razorpay_invoice_id text UNIQUE,
    ADD COLUMN razorpay_payment_id text UNIQUE,
    ADD COLUMN razorpay_subscription_id text,
    ADD COLUMN billing_period_start timestamptz,
    ADD COLUMN billing_period_end timestamptz,
    ADD CONSTRAINT invoices_razorpay_receipt_requires_verified_details CHECK (
        razorpay_invoice_id IS NULL OR (
            razorpay_payment_id IS NOT NULL AND razorpay_subscription_id IS NOT NULL
            AND status = 'paid' AND currency = 'INR' AND amount_paid > 0 AND paid_at IS NOT NULL
            AND billing_period_start IS NOT NULL AND billing_period_end > billing_period_start
            AND billing_period_end IS NOT NULL
        )
    );

ALTER TABLE public.payment_events
    ADD COLUMN payload_sha256 text,
    ADD COLUMN outcome text;

CREATE TABLE public.consumer_checkouts (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tier public.subscription_tier NOT NULL CHECK (tier = 'pro'),
    interval public.billing_interval NOT NULL,
    plan_id text NOT NULL CHECK (plan_id ~ '^plan_[A-Za-z0-9]{8,40}$'),
    amount_paise integer NOT NULL CHECK (
        (interval = 'monthly' AND amount_paise = 79900)
        OR (interval = 'yearly' AND amount_paise = 699900)
    ),
    currency text NOT NULL CHECK (currency = 'INR'),
    total_count integer NOT NULL CHECK (total_count > 0),
    mode text NOT NULL CHECK (mode IN ('test', 'live')),
    provider_subscription_id text UNIQUE CHECK (provider_subscription_id ~ '^sub_[A-Za-z0-9]{8,40}$'),
    state text NOT NULL CHECK (state IN ('creating', 'open', 'closed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revision integer NOT NULL DEFAULT 0,
    last_event_at timestamptz,
    provider_state text,
    provider_paid_count integer NOT NULL DEFAULT 0,
    CHECK ((state = 'creating') = (provider_subscription_id IS NULL)),
    CHECK (expires_at > created_at)
);
CREATE UNIQUE INDEX consumer_checkouts_one_open_per_user ON public.consumer_checkouts (user_id)
    WHERE state IN ('creating', 'open');
CREATE INDEX consumer_checkouts_user_id_idx ON public.consumer_checkouts (user_id);
ALTER TABLE public.consumer_checkouts ENABLE ROW LEVEL SECURITY;

-- Checkout details and the event ledger stay on the server. Retain existing
-- authenticated SELECT policies for each user's subscriptions and invoices.
REVOKE ALL ON public.consumer_checkouts, public.payment_events FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscriptions, public.invoices FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.consumer_checkouts, public.payment_events TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.subscriptions, public.invoices TO service_role;

CREATE FUNCTION public.reserve_consumer_checkout(
    p_id uuid, p_user_id uuid, p_interval public.billing_interval,
    p_plan_id text, p_amount_paise integer, p_total_count integer, p_mode text
)
RETURNS public.consumer_checkouts
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    checkout public.consumer_checkouts;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
    SELECT * INTO checkout FROM public.consumer_checkouts
        WHERE user_id = p_user_id AND state IN ('creating', 'open');
    IF FOUND THEN RETURN checkout; END IF;

    IF EXISTS (
        SELECT 1 FROM public.subscriptions
        WHERE user_id = p_user_id AND razorpay_subscription_id IS NOT NULL
          AND (razorpay_state IS NULL OR razorpay_state NOT IN ('cancelled', 'completed', 'expired')
               OR (verified_paid_at IS NOT NULL AND current_period_end > now()
                   AND (cancel_at_period_end OR razorpay_state = 'completed')))
    ) THEN
        RAISE EXCEPTION 'An existing subscription must be resolved first' USING ERRCODE = '23514';
    END IF;

    INSERT INTO public.consumer_checkouts (
        id, user_id, tier, interval, plan_id, amount_paise, currency, total_count, mode, state, expires_at
    ) VALUES (
        p_id, p_user_id, 'pro', p_interval, p_plan_id, p_amount_paise, 'INR',
        p_total_count, p_mode, 'creating', now() + interval '30 minutes'
    ) RETURNING * INTO checkout;
    RETURN checkout;
END;
$$;

-- Legacy rows gain an immutable binding only after the application verifies
-- the provider's original ownership note and configured plan for that row.
CREATE FUNCTION public.bind_legacy_consumer_checkout(
    p_id uuid, p_user_id uuid, p_subscription_id text, p_plan_id text,
    p_amount_paise integer, p_total_count integer, p_mode text
)
RETURNS public.consumer_checkouts
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    checkout public.consumer_checkouts;
    existing_sub public.subscriptions;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
    SELECT * INTO checkout FROM public.consumer_checkouts WHERE provider_subscription_id = p_subscription_id;
    IF FOUND THEN
        IF checkout.user_id <> p_user_id THEN RAISE EXCEPTION 'Conflicting checkout owner' USING ERRCODE = '23514'; END IF;
        RETURN checkout;
    END IF;

    SELECT * INTO STRICT existing_sub FROM public.subscriptions
        WHERE user_id = p_user_id AND provider = 'razorpay' AND razorpay_subscription_id = p_subscription_id
        FOR UPDATE;
    INSERT INTO public.consumer_checkouts (
        id, user_id, tier, interval, plan_id, amount_paise, currency, total_count,
        mode, provider_subscription_id, state, expires_at
    ) VALUES (
        p_id, p_user_id, 'pro', existing_sub.interval, p_plan_id, p_amount_paise, 'INR',
        p_total_count, p_mode, p_subscription_id, 'open', now() + interval '30 minutes'
    ) RETURNING * INTO checkout;
    RETURN checkout;
END;
$$;

-- One transaction serializes the provider snapshot, verified invoice, entitlement
-- and audit outcome. A stale snapshot is refetched by the caller after a conflict.
CREATE FUNCTION public.apply_consumer_billing_event(
    p_event_id text, p_payload_sha256 text, p_checkout_id uuid, p_revision integer,
    p_provider_state text, p_paid_count integer, p_event_at timestamptz,
    p_charge jsonb, p_ignore_reason text DEFAULT NULL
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
    IF event_row.status = 'PROCESSED' THEN RETURN 'DUPLICATE'; END IF;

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

        SELECT * INTO existing_sub FROM public.subscriptions WHERE user_id = checkout.user_id FOR UPDATE;
        is_current := existing_sub.razorpay_subscription_id IS NOT DISTINCT FROM checkout.provider_subscription_id;
        effective_state := p_provider_state;
        IF checkout.provider_state IN ('cancelled', 'completed', 'expired')
           OR p_paid_count < checkout.provider_paid_count
           OR p_event_at < checkout.last_event_at THEN
            effective_state := coalesce(checkout.provider_state, p_provider_state);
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
        scheduled_cancel := is_current AND coalesce(existing_sub.cancel_at_period_end, false);

        -- Preserve a trial until money has been verified. A late invoice from a
        -- closed checkout still enters the ledger but cannot replace a newer subscription.
        IF advances_period OR (is_current AND existing_sub.verified_paid_at IS NOT NULL) THEN
            INSERT INTO public.subscriptions (
                user_id, tier, interval, status, provider, razorpay_subscription_id, razorpay_payment_id,
                razorpay_state, verified_paid_at, current_period_start, current_period_end, cancel_at_period_end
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
                scheduled_cancel
            ) ON CONFLICT (user_id) DO UPDATE SET
                tier = EXCLUDED.tier, interval = EXCLUDED.interval, status = EXCLUDED.status,
                provider = EXCLUDED.provider, razorpay_subscription_id = EXCLUDED.razorpay_subscription_id,
                razorpay_payment_id = EXCLUDED.razorpay_payment_id, razorpay_state = EXCLUDED.razorpay_state,
                verified_paid_at = EXCLUDED.verified_paid_at, current_period_start = EXCLUDED.current_period_start,
                current_period_end = EXCLUDED.current_period_end, cancel_at_period_end = EXCLUDED.cancel_at_period_end,
                canceled_at = CASE WHEN scheduled_cancel THEN public.subscriptions.canceled_at ELSE NULL END;
            UPDATE public.invoices SET subscription_id = (
                SELECT id FROM public.subscriptions WHERE user_id = checkout.user_id
            ) WHERE razorpay_invoice_id = p_charge->>'invoiceId' AND subscription_id IS NULL;
        ELSIF is_current THEN
            UPDATE public.subscriptions SET razorpay_state = effective_state
            WHERE user_id = checkout.user_id;
        END IF;

        UPDATE public.consumer_checkouts SET
            state = CASE WHEN effective_state IN ('cancelled', 'completed', 'expired')
                AND (p_paid_count = 0 OR p_charge IS NOT NULL OR (is_current AND existing_sub.verified_paid_at IS NOT NULL))
                THEN 'closed' ELSE checkout.state END,
            provider_state = effective_state,
            provider_paid_count = greatest(checkout.provider_paid_count, p_paid_count),
            last_event_at = greatest(checkout.last_event_at, p_event_at),
            revision = checkout.revision + 1
        WHERE id = checkout.id;
    END IF;

    UPDATE public.payment_events SET status = 'PROCESSED', outcome = outcome_value,
        error_message = NULL, processed_at = now()
    WHERE event_id = p_event_id;
    RETURN outcome_value;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_consumer_checkout(uuid, uuid, public.billing_interval, text, integer, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bind_legacy_consumer_checkout(uuid, uuid, text, text, integer, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_consumer_checkout(uuid, uuid, public.billing_interval, text, integer, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.bind_legacy_consumer_checkout(uuid, uuid, text, text, integer, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.apply_consumer_billing_event(text, text, uuid, integer, text, integer, timestamptz, jsonb, text) TO service_role;

COMMIT;
