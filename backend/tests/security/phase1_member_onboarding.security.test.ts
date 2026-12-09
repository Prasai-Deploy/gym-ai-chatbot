import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { MemberOnboardingService, parseMemberCsv } from '../../src/modules/organization/memberOnboarding.service';
import { GymSetupService } from '../../src/modules/identity/gymSetup.service';
import { GymMembershipRenewalService } from '../../src/modules/organization/gymMembershipRenewal.service';

describe('Phase 1 member onboarding validation', () => {
  it('retains line numbers and normalizes UTF-8 CSV contact and date fields', () => {
    expect(parseMemberCsv('\uFEFFname,email,phone,status,renewal_date\r\n"Rao, Asha",ASHA@EXAMPLE.TEST,9876543210,,2027-01-01\r\nInvalid,,,,2027-02-30\r\nExtra,,,,,value\r\n'))
      .toEqual([
        { rowNumber: 2, name: 'Rao, Asha', email: 'asha@example.test', phone: '+919876543210', status: 'active', renewalDate: '2027-01-01' },
        { rowNumber: 3, reason: expect.stringContaining('renewalDate') },
        { rowNumber: 4, reason: 'Column count differs from the header.' },
      ]);
  });

  it.each([
    'name,name\nA,B',
    'name,organization_id\nA,external',
    'email\nperson@example.test',
    'name\n"unterminated',
    'name\n' + 'a\n'.repeat(2001),
    'name\n' + 'a'.repeat(1_048_576),
  ])('rejects malformed or oversized input %#', (csv) => {
    expect(() => parseMemberCsv(csv)).toThrow();
  });

  it('validates the input before using verified gym and actor IDs', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { id: 'member' }, error: null });
    const service = new MemberOnboardingService({ rpc } as unknown as SupabaseClient);
    await expect(service.save('verified-gym','verified-actor', { name: 'Asha', organization_id: 'another-gym' })).rejects.toThrow('Check the member details');
    expect(rpc).not.toHaveBeenCalled();
    await service.save('verified-gym','verified-actor', { name: 'Asha' });
    expect(rpc).toHaveBeenCalledWith('save_gym_member', {
      p_org: 'verified-gym', p_actor: 'verified-actor', p_member: null,
      p_values: { name: 'Asha', email: null, phone: null, status: 'active', renewalDate: null },
    });
  });

  it.each([
    ['2028-01-31', 1, '2028-02-29'],
    ['2027-01-31', 1, '2027-02-28'],
    ['2027-12-01', 1, '2027-12-31'],
    ['2027-12-15', 2, '2028-02-14'],
  ])('calculates a valid-through date from %s and %d months', async (membershipStartDate, membershipDurationMonths, renewalDate) => {
    const rpc = vi.fn().mockResolvedValue({ data: {}, error: null });
    const service = new MemberOnboardingService({ rpc } as unknown as SupabaseClient);
    await service.save('gym', 'actor', { name: 'Member', membershipStartDate, membershipDurationMonths });
    expect(rpc).toHaveBeenCalledWith('save_gym_member', {
      p_org: 'gym', p_actor: 'actor', p_member: null,
      p_values: { name: 'Member', email: null, phone: null, status: 'active', renewalDate },
    });
  });

  it('rejects an incomplete, conflicting, or invalid term and preserves dates on status edits', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: {}, error: null });
    const service = new MemberOnboardingService({ rpc } as unknown as SupabaseClient);
    const memberId = crypto.randomUUID();
    for (const payload of [
      { membershipStartDate: '2027-01-01' },
      { membershipStartDate: '2027-01-01', membershipDurationMonths: 1, renewalDate: null },
      { membershipStartDate: '2027-02-29', membershipDurationMonths: 1 },
      { membershipStartDate: '9999-12-31', membershipDurationMonths: 2 },
    ]) {
      await expect(service.save('gym', 'actor', payload, memberId)).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(rpc).not.toHaveBeenCalled();
    await service.save('gym', 'actor', { status: 'inactive' }, memberId);
    expect(rpc).toHaveBeenCalledWith('save_gym_member', {
      p_org: 'gym', p_actor: 'actor', p_member: memberId, p_values: { status: 'inactive' },
    });
  });
});

describe('owner feedback permissions', () => {
  it('binds setup to the email-confirmed JWT identity and rejects caller-supplied ownership', async () => {
    const id = crypto.randomUUID();
    const rpc = vi.fn().mockResolvedValue({ data: { id, created: true }, error: null });
    const setup = new GymSetupService({ rpc } as unknown as SupabaseClient, true);
    const account = { id: 'verified-actor', email: 'owner@example.test', app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' };
    const gym = { name: 'Gym', locationName: 'Main', slug: 'the-gym', timezone: 'Asia/Kolkata' };
    await expect(setup.create(account, gym)).rejects.toMatchObject({ statusCode: 403 });
    const verified = { ...account, email_confirmed_at: new Date().toISOString() };
    await expect(setup.create(verified, { ...gym, ownerId: 'other' })).rejects.toMatchObject({ statusCode: 400 });
    expect(rpc).not.toHaveBeenCalled();
    await expect(setup.create(verified, gym)).resolves.toEqual({ id, created: true });
    expect(rpc).toHaveBeenCalledWith('setup_first_gym', {
      p_actor: 'verified-actor', p_name: 'Gym', p_location: 'Main', p_slug: 'the-gym', p_timezone: 'Asia/Kolkata',
    });
  });

  it('disables renewal writes by default and rejects tenant IDs in enabled requests', async () => {
    const rpc = vi.fn();
    const data = { rpc } as unknown as SupabaseClient;
    const id = crypto.randomUUID();
    await expect(new GymMembershipRenewalService(data, false).configure('gym', 'actor', id, { durationMonths: 1 }))
      .rejects.toMatchObject({ statusCode: 503 });
    await expect(new GymMembershipRenewalService(data, true).configure('gym', 'actor', id, { durationMonths: 1, gym: 'foreign' }))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(rpc).not.toHaveBeenCalled();
  });
});
