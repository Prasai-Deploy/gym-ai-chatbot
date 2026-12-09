import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

type OutboundEmail = { id: string; recipient: string; subject: string; text: string };

export class ResendEmailRejected extends Error {}

export class ResendMemberEmail {
  constructor(private readonly apiKey: string, readonly sender: string, private readonly sendRequest: typeof fetch = fetch) {}

  async send(message: OutboundEmail) {
    const response = await this.sendRequest('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + this.apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'striva-member-email/' + message.id,
      },
      body: JSON.stringify({ from: this.sender, to: [message.recipient], subject: message.subject, text: message.text }),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status >= 400 && response.status < 500 && ![408, 409, 429].includes(response.status)) {
        throw new ResendEmailRejected('Resend declined the message.');
      }
      throw new Error('Resend did not confirm acceptance.');
    }
    return z.object({ id: z.guid() }).parse(await response.json()).id;
  }
}

export function verifyResendEmailWebhook(
  secret: string, raw: Buffer, headers: { id?: string; timestamp?: string; signature?: string },
  now = Date.now(),
) {
  const { id, timestamp, signature } = headers;
  if (!id || !/^[A-Za-z0-9_-]{1,120}$/.test(id) || !timestamp || !/^[0-9]{10}$/.test(timestamp)
      || !signature || signature.length > 2048 || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  if (!/^whsec_[A-Za-z0-9+/]+={0,2}$/.test(secret)) return false;
  const key = Buffer.from(secret.slice(6), 'base64');
  if (key.length < 16) return false;
  const expected = createHmac('sha256', key).update(id + '.' + timestamp + '.').update(raw).digest();
  return signature.split(' ').some(entry => {
    if (!/^v1,[A-Za-z0-9+/]{43}=$/.test(entry)) return false;
    const received = Buffer.from(entry.slice(3), 'base64');
    return received.length === expected.length && timingSafeEqual(received, expected);
  });
}
