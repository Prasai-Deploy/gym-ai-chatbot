import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { memberFeeAction, MemberFeesService } from '../../src/modules/organization/memberFees.service';

const memberId = 'b2c76708-73ba-4370-ab0d-289e0cb48a19';
const requestKey = '814c8525-a777-49e0-8650-2774b2437ae5';
const due = { kind: 'due', requestKey, label: 'December membership', dueOn: '2026-12-20', amountMinor: 125050 };
const payment = { kind: 'payment', requestKey, dueId: memberId, amountMinor: 50000, method: 'upi', receivedOn: '2026-12-06' };

describe('manual member fees', () => {
  it.each([
    { ...due, amountMinor: 50.5 },
    { ...due, amountMinor: 0 },
    { ...due, amountMinor: 100_000_000 },
    { ...due, dueOn: '2026-02-31' },
    { ...payment, method: 'card' },
    { ...payment, dueId: 'wrong' },
    { ...payment, actorId: memberId },
    { ...payment, organizationId: memberId },
    { kind: 'void', requestKey, targetId: memberId, reason: ' ' },
  ])('rejects invalid or client-supplied authority %#', candidate => {
    expect(memberFeeAction.safeParse(candidate).success).toBe(false);
  });

  it('passes only server-resolved identity and the validated request to the ledger', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: memberId, error: null });
    const service = new MemberFeesService({ rpc } as unknown as SupabaseClient);
    await expect(service.record('verified-gym', memberId, 'verified-owner', due)).resolves.toEqual({ id: memberId });
    expect(rpc).toHaveBeenCalledWith('record_gym_member_fee', {
      p_org: 'verified-gym', p_member: memberId, p_actor: 'verified-owner', p_request: requestKey,
      p_action: { kind: 'due', label: 'December membership', dueOn: '2026-12-20', amountMinor: 125050 },
    });
  });

  it.each([
    ['23505', 409], ['P0002', 404], ['22023', 400], ['PGRST202', 503],
  ])('maps database condition %s to a safe API error', async (code, statusCode) => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code, message: 'private upstream message' } });
    const service = new MemberFeesService({ rpc } as unknown as SupabaseClient);
    await expect(service.record('verified-gym', memberId, 'verified-owner', payment)).rejects.toMatchObject({ statusCode });
    await expect(service.record('verified-gym', memberId, 'verified-owner', payment)).rejects.not.toThrow('private upstream message');
  });

  it('checks ledger pages and member identifiers before a database read', async () => {
    const rpc = vi.fn();
    const service = new MemberFeesService({ rpc } as unknown as SupabaseClient);
    await expect(service.ledger('verified-gym', memberId, { duePage: '0' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.ledger('verified-gym', 'wrong', {})).rejects.toMatchObject({ statusCode: 400 });
    expect(rpc).not.toHaveBeenCalled();
  });
});
