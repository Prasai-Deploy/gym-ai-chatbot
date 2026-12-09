import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { AttendanceRepository } from '../../src/modules/attendance/attendance.repository';
import { GymMemberCallbacksService } from '../../src/modules/organization/gymMemberCallbacks.service';
import { GymMemberEmailsService } from '../../src/modules/organization/gymMemberEmails.service';
import { ResendMemberEmail, verifyResendEmailWebhook } from '../../src/modules/organization/resendMemberEmail';

const asDatabase = (value: object) => value as SupabaseClient;

describe('member callbacks', () => {
  it('passes the verified scope and only stores a digest of the returned link token', async () => {
    const expiresAt = '2026-12-16T08:00:00+00:00';
    const rpc = vi.fn().mockResolvedValueOnce({ data: expiresAt, error: null }).mockResolvedValueOnce({ data: true, error: null });
    const callbacks = new GymMemberCallbacksService(asDatabase({ rpc }), true);
    const memberId = randomUUID();
    const link = await callbacks.create('gym', 'actor', memberId);
    const digest = createHash('sha256').update(link.token).digest('hex');
    expect(link).toEqual({ token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), expiresAt });
    expect(rpc).toHaveBeenNthCalledWith(1, 'create_gym_member_callback', {
      p_org: 'gym', p_member: memberId, p_actor: 'actor', p_token_hash: digest,
    });
    await callbacks.request({ token: link.token });
    expect(rpc).toHaveBeenNthCalledWith(2, 'request_gym_member_callback', { p_token_hash: digest });
  });

  it('rejects identifiers in anonymous callback submissions and exposes expired links uniformly', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
    const callbacks = new GymMemberCallbacksService(asDatabase({ rpc }), true);
    const token = 'f'.repeat(43);
    await expect(callbacks.request({ token, memberId: randomUUID() })).rejects.toMatchObject({ statusCode: 404 });
    expect(rpc).not.toHaveBeenCalled();
    await expect(callbacks.request({ token })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('direct member email', () => {
  const draft = { requestId: randomUUID(), expectedEmail: 'member@example.test', subject: 'Membership update', text: 'Please contact the gym.' };

  it('reuses the database email ID as the provider idempotency key and sends plain text to the verified address', async () => {
    const providerId = randomUUID();
    const deliveryId = randomUUID();
    const sendRequest = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: providerId }), { status: 200 }));
    const provider = new ResendMemberEmail('fixture-key', 'club@example.test', sendRequest);
    const rpc = vi.fn().mockResolvedValue({ data: { id: deliveryId, status: 'pending', recipient: draft.expectedEmail }, error: null });
    const updateResult = {
      eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
      then: (done: (value: unknown) => void) => done({ error: null }),
    };
    const update = vi.fn().mockReturnValue(updateResult);
    const service = new GymMemberEmailsService(asDatabase({ rpc, from: vi.fn().mockReturnValue({ update }) }), provider);
    const memberId = randomUUID();
    await expect(service.send('verified-gym', 'actor', memberId, draft)).resolves.toEqual({ id: deliveryId, status: 'accepted' });
    expect(rpc).toHaveBeenCalledWith('prepare_gym_member_email', expect.objectContaining({
      p_org: 'verified-gym', p_actor: 'actor', p_member: memberId, p_request: draft.requestId, p_expected_email: draft.expectedEmail,
    }));
    const [url, request] = sendRequest.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(request.headers['Idempotency-Key']).toBe('striva-member-email/' + deliveryId);
    expect(JSON.parse(request.body)).toEqual({
      from: 'club@example.test', to: [draft.expectedEmail], subject: draft.subject, text: draft.text,
    });
    expect(update).toHaveBeenCalledWith({ provider_id: providerId, status: 'accepted' });
    expect(updateResult.is).toHaveBeenCalledWith('provider_id', null);
  });

  it('leaves a timed-out request pending and never sends again when the DB has a delivery status', async () => {
    const id = randomUUID();
    const rpc = vi.fn().mockResolvedValueOnce({ data: { id, status: 'pending', recipient: draft.expectedEmail }, error: null })
      .mockResolvedValueOnce({ data: { id, status: 'delivered' }, error: null });
    const send = vi.fn().mockRejectedValue(new Error('Simulated timeout'));
    const from = vi.fn();
    const service = new GymMemberEmailsService(asDatabase({ rpc, from }), { sender: 'club@example.test', send });
    const member = randomUUID();
    await expect(service.send('gym', 'actor', member, draft)).rejects.toMatchObject({ code: 'MEMBER_EMAIL_UNCONFIRMED' });
    expect(from).not.toHaveBeenCalled();
    await expect(service.send('gym', 'actor', member, draft)).resolves.toEqual({ id, status: 'delivered' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('accepts only signed raw webhook bytes and rejects stale signatures', () => {
    const key = Buffer.alloc(32, 2);
    const secret = 'whsec_' + key.toString('base64');
    const now = 1796800000000;
    const id = 'msg_fixture';
    const timestamp = String(now / 1000);
    const payload = Buffer.from('{"type":"email.delivered"}');
    const signature = 'v1,' + createHmac('sha256', key).update(id + '.' + timestamp + '.').update(payload).digest('base64');
    expect(verifyResendEmailWebhook(secret, payload, { id, timestamp, signature }, now)).toBe(true);
    expect(verifyResendEmailWebhook(secret, Buffer.from('{}'), { id, timestamp, signature }, now)).toBe(false);
    expect(verifyResendEmailWebhook(secret, payload, { id, timestamp, signature }, now + 301_000)).toBe(false);
  });

  it('applies delivery events by provider ID without exposing recipient data', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    const service = new GymMemberEmailsService(asDatabase({ rpc }));
    const emailId = randomUUID();
    const timestamp = '2026-12-09T08:00:00.000Z';
    await service.applyEvent({ type: 'email.delivered', created_at: timestamp, data: { email_id: emailId, to: ['member@example.test'] } });
    expect(rpc).toHaveBeenCalledWith('apply_gym_member_email_event', {
      p_provider_id: emailId, p_status: 'delivered', p_event_at: timestamp,
    });
  });
});

it('surfaces an inactive membership from the check-in RPC without invoking fallback writes', async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'PT403' } });
  const from = vi.fn();
  const repository = new AttendanceRepository(asDatabase({ rpc, from }));
  await expect(repository.checkInMember('gym', randomUUID(), null, null)).rejects.toMatchObject({ code: 'MEMBER_INACTIVE', statusCode: 403 });
  expect(from).not.toHaveBeenCalled();
});
