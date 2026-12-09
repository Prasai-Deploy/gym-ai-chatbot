BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '20s';

-- Restore the SELECT/INSERT contract for the two append-only ledgers.
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLE public.gym_member_fee_entries, public.gym_plan_periods
  FROM service_role RESTRICT;

DO $verify$
DECLARE
  ledger regclass;
  browser name;
  mutation_privileges constant text := 'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN';
  all_privileges constant text := 'SELECT,INSERT,' || mutation_privileges;
BEGIN
  FOREACH ledger IN ARRAY ARRAY[
    'public.gym_member_fee_entries'::regclass,
    'public.gym_plan_periods'::regclass
  ] LOOP
    IF NOT EXISTS (
      SELECT FROM pg_class
      WHERE oid = ledger AND relowner = 'postgres'::regrole AND relrowsecurity
    ) THEN
      RAISE EXCEPTION 'Unexpected ledger owner or RLS configuration on %', ledger;
    END IF;

    IF NOT has_table_privilege('service_role', ledger, 'SELECT')
       OR NOT has_table_privilege('service_role', ledger, 'INSERT')
       OR has_table_privilege('service_role', ledger, mutation_privileges)
       OR has_table_privilege('service_role', ledger, 'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION')
       OR has_any_column_privilege('service_role', ledger,
           'UPDATE,REFERENCES,SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION') THEN
      RAISE EXCEPTION 'Unexpected effective service ledger grants on %', ledger;
    END IF;

    IF EXISTS (
      SELECT FROM pg_roles r
      WHERE r.rolname <> 'service_role'
        AND pg_has_role('service_role', r.oid, 'SET')
        AND (r.rolsuper
             OR has_table_privilege(r.oid, ledger, mutation_privileges)
             OR has_table_privilege(r.oid, ledger, 'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION')
             OR has_any_column_privilege(r.oid, ledger,
                 'UPDATE,REFERENCES,SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION'))
    ) THEN
      RAISE EXCEPTION 'A role available to service_role through SET retains excess grants on %', ledger;
    END IF;

    FOREACH browser IN ARRAY ARRAY['anon', 'authenticated']::name[] LOOP
      IF pg_has_role(browser, 'service_role', 'MEMBER') OR EXISTS (
        SELECT FROM pg_roles r
        WHERE (r.rolname = browser OR pg_has_role(browser, r.oid, 'SET'))
          AND (r.rolsuper OR has_table_privilege(r.oid, ledger, all_privileges)
               OR has_any_column_privilege(r.oid, ledger, 'SELECT,INSERT,UPDATE,REFERENCES'))
      ) THEN
        RAISE EXCEPTION 'Unexpected browser ledger grants on % for %', ledger, browser;
      END IF;
    END LOOP;
  END LOOP;
END;
$verify$;

COMMIT;
