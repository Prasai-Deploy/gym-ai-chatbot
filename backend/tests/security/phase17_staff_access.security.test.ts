import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ForbiddenError, ValidationError } from '../../src/errors/AppError';
import { OrganizationStaffService } from '../../src/modules/organization/organizationStaff.service';

describe('owner staff access service', () => {
  it('stores only the digest and uses the same digest when the trainer accepts', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: { id: 'invitation', expiresAt: '2026-12-15' } })
      .mockResolvedValueOnce({ data: { organizationId: 'gym' } });
    const service = new OrganizationStaffService({ rpc } as unknown as SupabaseClient);

    const invitation = await service.invite('gym', 'owner', 'coach@example.test');
    expect(invitation.token).toMatch(/^[a-f0-9]{64}$/);
    const digest = 'trainer-v1:' + createHash('sha256').update(invitation.token).digest('hex');
    expect(rpc).toHaveBeenNthCalledWith(1, 'invite_gym_trainer', {
      p_org: 'gym', p_actor: 'owner', p_email: 'coach@example.test', p_digest: digest,
    });
    await expect(service.accept('coach', invitation.token)).resolves.toEqual({ organizationId: 'gym' });
    expect(rpc).toHaveBeenNthCalledWith(2, 'accept_gym_trainer_invite', { p_actor: 'coach', p_digest: digest });
  });

  it('propagates denied staff accesses and used invitations as public errors', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ error: { code: '42501' } })
      .mockResolvedValueOnce({ error: { code: '22023' } });
    const service = new OrganizationStaffService({ rpc } as unknown as SupabaseClient);

    await expect(service.revoke('gym', 'trainer', 'other')).rejects.toBeInstanceOf(ForbiddenError);
    expect(rpc).toHaveBeenNthCalledWith(1, 'revoke_gym_trainer_access', {
      p_org: 'gym', p_actor: 'trainer', p_trainer: 'other',
    });
    await expect(service.accept('trainer', 'token')).rejects.toBeInstanceOf(ValidationError);
  });
});
