import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { MemberOnboardingService, parseMemberCsv } from '../../src/modules/organization/memberOnboarding.service';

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
});
