import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GYM_PLAN_CODES, GYM_PLAN_CATALOG } from '../../src/config/gymPlanCatalog';

const migration = (name: string) => readFileSync(
  new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8',
).replace(/\s+/g, ' ');

const directory = migration('202612020001_gym_member_directory.sql');
const ledger = migration('202612020002_gym_plan_ledger.sql');

describe('unapplied gym database contracts', () => {
  it('seeds exactly the public versioned plans and integer minor-unit prices', () => {
    const seed = /INSERT INTO public\.gym_plan_versions .*?VALUES (.*?);/.exec(ledger)![1];
    const launchTerms = GYM_PLAN_CODES.map(code => {
      const plan = GYM_PLAN_CATALOG[code];
      return `('${code}', ${plan.version}, ${plan.monthlyPriceMinor}, '${plan.currency}', ${plan.activeMemberLimit}, ${plan.trainerLimit})`;
    });
    expect(seed).toBe(launchTerms.join(', '));
  });

  it('limits gym plan history to one record per month, deduplicates retries and grants no browser access', () => {
    expect(ledger).toContain('PRIMARY KEY (organization_id, starts_on)');
    expect(ledger).toContain('UNIQUE (organization_id, request_key)');
    expect(ledger).toContain("starts_on + interval '1 month'");
    expect(ledger).toContain('WHERE organization_id = p_organization_id AND request_key = p_request_key');
    expect(ledger).toContain('existing.starts_on = p_starts_on AND existing.plan_code = p_plan_code AND existing.plan_version = p_plan_version');
    expect(ledger).toContain('ALTER TABLE public.gym_plan_periods ENABLE ROW LEVEL SECURITY');
    expect(ledger).toContain('REVOKE ALL ON public.gym_plan_versions, public.gym_plan_periods FROM PUBLIC, anon, authenticated, service_role');
    expect(ledger).toContain('GRANT INSERT ON public.gym_plan_periods TO service_role');
    expect(ledger).not.toMatch(/\b(?:INSERT INTO|UPDATE|DELETE FROM|ALTER TABLE) public\.(?:subscriptions|payments|invoices|org_billing\w*)\b/);
  });

  it('keeps directory work bounded and scoped through the page, location and attendance joins', () => {
    expect(directory).toContain('WHERE m.organization_id = p_organization_id');
    expect(directory).toContain('ORDER BY created_at DESC, id ASC LIMIT p_limit OFFSET (p_page - 1) * p_limit');
    expect(directory).toContain('SELECT count(*) FROM eligible');
    expect(directory).toContain('location.organization_id = p_organization_id');
    expect(directory).toContain('a.organization_id = p_organization_id AND a.user_id = page.user_id');
    expect(directory).toContain('ORDER BY a.check_in_time DESC LIMIT 1');
    expect(directory).toContain('ON public.attendance_logs (organization_id, user_id, check_in_time DESC)');
  });

  it.each([directory, ledger])('keeps the prepared functions invoker-only and checks browser privileges', sql => {
    expect(sql).toContain("SECURITY INVOKER SET search_path = ''");
    expect(sql).toContain('FROM PUBLIC, anon, authenticated');
    expect(sql).toContain('TO service_role');
    expect(sql).toContain('pg_catalog.has_function_privilege');
    expect(sql).not.toContain('SECURITY DEFINER');
    expect(sql.trimEnd()).toMatch(/COMMIT;$/);
  });
});
