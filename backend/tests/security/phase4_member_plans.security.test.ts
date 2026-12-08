import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { MemberPlansService } from '../../src/modules/organization/memberPlans.service';

const memberId = 'b2c76708-73ba-4370-ab0d-289e0cb48a19';
const draft = { title: 'Building strength', instructions: 'Monday: squat, three sets.\nFriday: repeat.', expectedRevision: 0 };
const plan = { kind: 'workout', title: draft.title, instructions: draft.instructions, revision: 1, updatedAt: '2026-12-08T10:00:00+00:00' };

describe('staff-authored member plans', () => {
  it.each([
    { ...draft, title: ' ' },
    { ...draft, instructions: 'a'.repeat(6001) },
    { ...draft, expectedRevision: -1 },
    { ...draft, expectedRevision: 1.2 },
    { ...draft, expectedRevision: '1' },
    { ...draft, actorId: memberId },
    { ...draft, organizationId: memberId },
  ])('rejects invalid content, revisions or client-supplied authority %#', async body => {
    const rpc = vi.fn();
    const service = new MemberPlansService({ rpc } as unknown as SupabaseClient);
    await expect(service.save('verified-gym', 'verified-staff', memberId, 'workout', body)).rejects.toMatchObject({ statusCode: 400 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('validates the plan kind and member ID before using the database', async () => {
    const rpc = vi.fn();
    const service = new MemberPlansService({ rpc } as unknown as SupabaseClient);
    await expect(service.list('verified-gym', 'verified-staff', 'invalid')).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.save('verified-gym', 'verified-staff', memberId, 'unknown', draft)).rejects.toMatchObject({ statusCode: 400 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('passes only verified gym and actor identity and normalized plan fields', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: plan, error: null });
    const service = new MemberPlansService({ rpc } as unknown as SupabaseClient);
    const input = { ...draft, title: ' ' + draft.title + ' ' };
    await expect(service.save('verified-gym', 'verified-staff', memberId, 'workout', input)).resolves.toEqual(plan);
    expect(rpc).toHaveBeenCalledWith('save_gym_member_plan', {
      p_org: 'verified-gym', p_actor: 'verified-staff', p_member: memberId, p_kind: 'workout',
      p_title: draft.title, p_instructions: draft.instructions, p_expected_revision: 0,
    });
  });

  it('only returns an empty list when the database returns an empty list', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({ data: null, error: null });
    const service = new MemberPlansService({ rpc } as unknown as SupabaseClient);
    await expect(service.list('verified-gym', 'verified-staff', memberId)).resolves.toEqual([]);
    await expect(service.list('verified-gym', 'verified-staff', memberId)).rejects.toMatchObject({ statusCode: 500 });
    expect(rpc).toHaveBeenCalledWith('read_gym_member_plans', {
      p_org: 'verified-gym', p_actor: 'verified-staff', p_member: memberId,
    });
  });

  it.each([['P0002', 404], ['23505', 409], ['22023', 400], ['PGRST202', 503]])(
    'maps database condition %s without surfacing upstream details', async (code, statusCode) => {
      const rpc = vi.fn().mockResolvedValue({ data: null, error: { code, message: 'confidential upstream text' } });
      const service = new MemberPlansService({ rpc } as unknown as SupabaseClient);
      await expect(service.save('verified-gym', 'verified-staff', memberId, 'workout', draft)).rejects.toMatchObject({ statusCode });
      await expect(service.save('verified-gym', 'verified-staff', memberId, 'workout', draft)).rejects.not.toThrow('confidential upstream text');
    },
  );
});
