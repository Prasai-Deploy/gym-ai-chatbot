import type { SupabaseClient } from '@supabase/supabase-js';
import type { Organization } from '../../src/modules/organization/organization.types';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../../src/database/supabase', () => ({ supabase: {}, supabaseAdmin: { from } }));

import { healthRouter } from '../../src/app/health';
import { OrganizationRepository } from '../../src/modules/organization/organization.repository';

afterEach(() => vi.restoreAllMocks());

function overviewRepository(memberCount: number | null, memberError: unknown = null) {
  const client = {
    from: vi.fn((table: string) => {
      const result = table === 'organization_members'
        ? { count: memberCount, error: memberError }
        : { count: 0, error: null };
      return { select: () => ({ eq: () => ({ eq: () => result, gte: () => result }) }) };
    }),
  } as unknown as SupabaseClient;
  const repository = new OrganizationRepository(client);
  vi.spyOn(repository, 'findById').mockResolvedValue({ id: 'gym-fixture' } as Organization);
  vi.spyOn(repository, 'getLocations').mockResolvedValue([]);
  vi.spyOn(repository, 'getBranding').mockResolvedValue(null);
  vi.spyOn(repository, 'getStaff').mockResolvedValue([]);
  return repository;
}

describe('pilot read paths', () => {
  it('preserves a successful zero member count', async () => {
    const result = await overviewRepository(0).getOverview('gym-fixture');
    expect(result?.metrics.totalMembers).toBe(0);
    expect(result?.attentionItems.some(item => item.id === 'no-members')).toBe(true);
  });

  it.each([[null, { message: 'upstream failure' }], [null, null], [15, { message: 'upstream failure' }]])(
    'rejects an unavailable or failed count', async (count, error) => {
      await expect(overviewRepository(count, error).getOverview('gym-fixture')).rejects.toThrow('Unable to count gym members');
    },
  );

  it.each([[null, 200, 'READY'], [{ message: 'private upstream failure' }, 503, 'UNAVAILABLE']])(
    'reports database readiness with a bounded probe', async (error, code, expectedStatus) => {
      const abortSignal = vi.fn().mockResolvedValue({ error });
      from.mockReturnValue({ select: () => ({ limit: () => ({ abortSignal }) }) });
      const handler = healthRouter.stack.find(layer => layer.route?.path === '/ready')!.route!.stack[0].handle;
      const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
      await handler({}, response, vi.fn());
      expect(from).toHaveBeenCalledWith('organizations');
      expect(abortSignal).toHaveBeenCalledWith(expect.any(AbortSignal));
      expect(response.status).toHaveBeenCalledWith(code);
      expect(response.json).toHaveBeenCalledWith({ status: expectedStatus, timestamp: expect.any(String) });
    },
  );
});
