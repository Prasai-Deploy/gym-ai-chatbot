-- Remove only non-unique indexes already covered by an equivalent unique index.
BEGIN;

SET LOCAL lock_timeout = '2s';

DO $cleanup$
DECLARE
  candidate record;
  redundant oid;
  retained oid;
  table_oid oid;
BEGIN
  FOR candidate IN
    SELECT * FROM (VALUES
      ('exercises', 'idx_exercises_slug', 'exercises_slug_key'),
      ('feature_usage', 'idx_feature_usage_user_feature', 'feature_usage_user_id_feature_key_key'),
      ('legacy_user_id_map', 'idx_legacy_user_map_profile', 'legacy_user_id_map_profile_id_key'),
      ('organization_billing_accounts', 'idx_org_billing_accounts_org', 'uq_org_billing_accounts_org'),
      ('organization_invitations', 'idx_organization_invitations_token', 'organization_invitations_token_key'),
      ('organization_invoices', 'idx_org_invoices_number', 'organization_invoices_invoice_number_key'),
      ('organization_members', 'idx_org_members_org_user', 'uq_organization_members_org_user'),
      ('organization_payment_events', 'idx_org_pay_events_event_id', 'organization_payment_events_event_id_key'),
      ('organization_subscription_plans', 'idx_org_sub_plans_code', 'organization_subscription_plans_plan_code_key'),
      ('organization_subscriptions', 'idx_org_subs_org', 'uq_org_subscriptions_org'),
      ('organization_subscriptions', 'idx_org_subs_razorpay_sub_id', 'organization_subscriptions_razorpay_subscription_id_key'),
      ('payment_events', 'idx_payment_events_event_id', 'payment_events_event_id_key'),
      ('recovery_logs', 'idx_recovery_logs_user_date', 'recovery_logs_user_id_date_key'),
      ('subscriptions', 'idx_subscriptions_razorpay_sub_id', 'subscriptions_razorpay_subscription_id_key'),
      ('subscriptions', 'idx_subscriptions_user_id', 'subscriptions_user_id_key')
    ) AS pairs(table_name, redundant_name, retained_name)
  LOOP
    IF pg_catalog.to_regclass(pg_catalog.format('public.%I', candidate.redundant_name)) IS NULL THEN
      CONTINUE;
    END IF;

    -- Hold the table lock while checking the replacement and removing the duplicate.
    EXECUTE pg_catalog.format('LOCK TABLE ONLY public.%I IN ACCESS EXCLUSIVE MODE', candidate.table_name);
    table_oid := pg_catalog.to_regclass(pg_catalog.format('public.%I', candidate.table_name));
    redundant := pg_catalog.to_regclass(pg_catalog.format('public.%I', candidate.redundant_name));
    retained := pg_catalog.to_regclass(pg_catalog.format('public.%I', candidate.retained_name));

    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_index a
      JOIN pg_catalog.pg_index b ON b.indrelid = a.indrelid
      JOIN pg_catalog.pg_class a_class ON a_class.oid = a.indexrelid
      JOIN pg_catalog.pg_class b_class ON b_class.oid = b.indexrelid
      JOIN pg_catalog.pg_am method ON method.oid = a_class.relam
      WHERE a.indexrelid = redundant AND b.indexrelid = retained AND a.indrelid = table_oid
        AND a_class.relkind = 'i' AND NOT a_class.relispartition
        AND b_class.relkind = 'i' AND NOT b_class.relispartition
        AND method.amname = 'btree' AND b_class.relam = a_class.relam
        AND a_class.reltablespace = b_class.reltablespace
        AND a_class.reloptions IS NOT DISTINCT FROM b_class.reloptions
        AND a.indisvalid AND a.indisready AND a.indislive AND b.indisvalid AND b.indisready AND b.indislive
        AND NOT a.indisunique AND NOT a.indisexclusion AND NOT a.indisreplident AND NOT a.indisclustered
        AND b.indisunique AND NOT b.indisexclusion
        AND a.indexprs IS NULL AND b.indexprs IS NULL AND a.indpred IS NULL AND b.indpred IS NULL
        AND a.indkey = b.indkey AND a.indnatts = b.indnatts AND a.indnkeyatts = b.indnkeyatts
        AND a.indclass = b.indclass AND a.indcollation = b.indcollation AND a.indoption = b.indoption
        AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conindid = a.indexrelid)
    ) THEN
      RAISE EXCEPTION 'Cannot verify that % is redundant with %', candidate.redundant_name, candidate.retained_name;
    END IF;

    EXECUTE pg_catalog.format('DROP INDEX public.%I RESTRICT', candidate.redundant_name);
  END LOOP;
END;
$cleanup$;

COMMIT;
