import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { ConflictError, DatabaseError, ForbiddenError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';
import { ResendEmailRejected, type ResendMemberEmail } from './resendMemberEmail';

const email = z.string().trim().email().max(254).toLowerCase();
const emailStatus = z.enum(['pending', 'accepted', 'delivered', 'bounced', 'delayed', 'failed', 'complained', 'suppressed']);
const emailInput = z.object({
  requestId: z.guid(),
  expectedEmail: email,
  subject: z.string().trim().min(1).max(160).regex(/^[^\r\n]+$/),
  text: z.string().trim().min(1).max(4_000),
}).strict();
const history = z.array(z.object({
  id: z.guid(), subject: z.string(), status: emailStatus, created_at: z.iso.datetime({ offset: true }),
})).max(10);
const updatedEvents = {
  'email.delivered': 'delivered',
  'email.bounced': 'bounced',
  'email.delivery_delayed': 'delayed',
  'email.failed': 'failed',
  'email.complained': 'complained',
  'email.suppressed': 'suppressed',
} as const;

export class GymMemberEmailsService {
  constructor(private readonly database: SupabaseClient, private readonly provider?: Pick<ResendMemberEmail, 'send' | 'sender'>) {}

  async read(orgId: string, memberId: string) {
    if (!z.guid().safeParse(memberId).success) throw new ValidationError('Provide a valid member ID.');
    if (!this.provider) return { available: false, messages: [] };
    const { data, error } = await this.database.from('gym_member_emails').select('id,subject,status,created_at')
      .eq('organization_id', orgId).eq('member_id', memberId).order('created_at', { ascending: false }).limit(10);
    const result = history.safeParse(data);
    if (error || !result.success) throw new DatabaseError('Unable to read email history.');
    return {
      available: true,
      messages: result.data.map(row => ({ id: row.id, subject: row.subject, status: row.status, createdAt: row.created_at })),
    };
  }

  async send(orgId: string, actorId: string, memberId: string, payload: unknown) {
    if (!this.provider) throw new PublicAppError('MEMBER_EMAIL_DISABLED', 'Direct email is unavailable.', 503);
    const result = emailInput.safeParse(payload);
    if (!z.guid().safeParse(memberId).success || !result.success) throw new ValidationError('Check the recipient, subject and message.');
    const { requestId, expectedEmail, subject, text } = result.data;
    const contentHash = createHash('sha256').update(JSON.stringify([this.provider.sender, expectedEmail, subject, text])).digest('hex');
    const { data, error } = await this.database.rpc('prepare_gym_member_email', {
      p_org: orgId, p_member: memberId, p_actor: actorId, p_request: requestId, p_expected_email: expectedEmail,
      p_subject: subject, p_content_hash: contentHash,
    });
    switch (error?.code) {
      case '42501': throw new ForbiddenError('Only an active gym owner can send email.');
      case 'P0002': throw new NotFoundError('Member not found in this gym.');
      case '22023': throw new ConflictError('The member’s email changed or is missing. Reload their profile before sending.');
      case '23505': throw new ConflictError('This email request was already used with different details.');
      case 'P0001': throw new ConflictError('The retry window ended. Check the email history before sending a new message.');
      case 'PT429': throw new PublicAppError('MEMBER_EMAIL_LIMIT', 'This gym reached its hourly email limit.', 429, true);
    }
    if (error) throw new DatabaseError('Unable to prepare the email.');
    const prepared = z.object({ id: z.guid(), status: emailStatus, recipient: email.optional() }).safeParse(data);
    if (!prepared.success) throw new DatabaseError('Unable to read the email record.');
    const { id, status, recipient } = prepared.data;
    if (status !== 'pending') return { id, status };
    if (recipient !== expectedEmail) throw new DatabaseError('Unable to confirm the email recipient.');

    let providerId: string;
    try {
      providerId = await this.provider.send({ id, recipient, subject, text });
    } catch (failure) {
      if (!(failure instanceof ResendEmailRejected)) {
        throw new PublicAppError('MEMBER_EMAIL_UNCONFIRMED', 'Email acceptance is unconfirmed. Retry this same message.', 503, true);
      }
      await this.recordAttempt(orgId, memberId, id, null);
      return { id, status: 'failed' as const };
    }
    await this.recordAttempt(orgId, memberId, id, providerId);
    return { id, status: 'accepted' as const };
  }

  private async recordAttempt(org: string, member: string, id: string, providerId: string | null) {
    const matching = this.database.from('gym_member_emails')
      .update({ provider_id: providerId, status: providerId ? 'accepted' : 'failed' })
      .eq('organization_id', org).eq('member_id', member).eq('id', id).is('provider_id', null);
    const { error } = await (providerId ? matching.in('status', ['pending', 'failed']) : matching.eq('status', 'pending'));
    if (error) throw new PublicAppError('MEMBER_EMAIL_UNCONFIRMED', 'Email status could not be saved. Retry this same message.', 503, true);
  }

  async applyEvent(payload: unknown) {
    const envelope = z.object({ type: z.string() }).safeParse(payload);
    if (!envelope.success) throw new ValidationError('Invalid email event.');
    if (!Object.hasOwn(updatedEvents, envelope.data.type)) return;
    const event = z.object({
      created_at: z.iso.datetime({ offset: true }), data: z.object({ email_id: z.guid() }),
    }).safeParse(payload);
    if (!event.success) throw new ValidationError('Invalid email event.');
    const { data, error } = await this.database.rpc('apply_gym_member_email_event', {
      p_provider_id: event.data.data.email_id,
      p_status: updatedEvents[envelope.data.type as keyof typeof updatedEvents],
      p_event_at: event.data.created_at,
    });
    if (error || data !== true) {
      throw new PublicAppError('MEMBER_EMAIL_EVENT_DEFERRED', 'The email event could not be recorded yet.', 503, true);
    }
  }
}
