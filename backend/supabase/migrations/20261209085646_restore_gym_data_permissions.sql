BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '20s';

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON public.gym_plan_versions FROM service_role RESTRICT;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON public.gym_member_details FROM service_role RESTRICT;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON public.gym_member_imports FROM service_role RESTRICT;

DO $verify$
DECLARE
  contract record;
  role_row record;
  privilege_name text;
  forbidden_table text;
  forbidden_columns text;
  table_privileges constant text[] := ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'];
  column_privileges constant text[] := ARRAY['SELECT','INSERT','UPDATE','REFERENCES'];
  table_grant_options constant text := 'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION,UPDATE WITH GRANT OPTION';
  column_grant_options constant text := 'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION,UPDATE WITH GRANT OPTION';
BEGIN
  FOR contract IN SELECT * FROM (VALUES
    ('public.gym_plan_versions'::regclass, ARRAY['SELECT']),
    ('public.gym_member_details'::regclass, ARRAY['SELECT','INSERT','UPDATE']),
    ('public.gym_member_imports'::regclass, ARRAY['SELECT','INSERT'])
  ) AS contracts(relation, allowed)
  LOOP
    IF NOT EXISTS (SELECT FROM pg_class WHERE oid = contract.relation
      AND relowner = 'postgres'::regrole AND relrowsecurity) THEN
      RAISE EXCEPTION 'Unexpected owner or RLS configuration for %', contract.relation;
    END IF;

    FOREACH privilege_name IN ARRAY contract.allowed LOOP
      IF NOT has_table_privilege('service_role', contract.relation, privilege_name) THEN
        RAISE EXCEPTION 'Expected % access is missing for %', privilege_name, contract.relation;
      END IF;
    END LOOP;

    SELECT string_agg(p, ',') INTO forbidden_table FROM unnest(table_privileges) p WHERE NOT p = ANY (contract.allowed);
    SELECT string_agg(p, ',') INTO forbidden_columns FROM unnest(column_privileges) p WHERE NOT p = ANY (contract.allowed);

    FOR role_row IN SELECT oid, rolname, rolsuper FROM pg_roles
      WHERE rolname = 'service_role' OR pg_has_role('service_role', oid, 'SET')
    LOOP
      IF role_row.rolsuper
        OR has_table_privilege(role_row.oid, contract.relation, forbidden_table)
        OR has_table_privilege(role_row.oid, contract.relation, table_grant_options)
        OR has_any_column_privilege(role_row.oid, contract.relation, forbidden_columns)
        OR has_any_column_privilege(role_row.oid, contract.relation, column_grant_options) THEN
        RAISE EXCEPTION 'Effective access for % exceeds the service contract for %', role_row.rolname, contract.relation;
      END IF;
    END LOOP;

    FOR role_row IN SELECT oid, rolname, rolsuper FROM pg_roles
      WHERE rolname IN ('anon', 'authenticated')
        OR pg_has_role('anon', oid, 'SET') OR pg_has_role('authenticated', oid, 'SET')
    LOOP
      IF role_row.rolsuper
        OR has_table_privilege(role_row.oid, contract.relation, array_to_string(table_privileges, ','))
        OR has_any_column_privilege(role_row.oid, contract.relation, array_to_string(column_privileges, ',')) THEN
        RAISE EXCEPTION 'Browser-reachable role % can access %', role_row.rolname, contract.relation;
      END IF;
    END LOOP;
  END LOOP;
END;
$verify$;

COMMIT;
