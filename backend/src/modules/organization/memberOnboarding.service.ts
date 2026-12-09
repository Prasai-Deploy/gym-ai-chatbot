import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { ConflictError, DatabaseError, NotFoundError, ValidationError } from '@errors/AppError';

const MAX_CSV_ROWS = 2_000;
export const MAX_CSV_BYTES = 1_048_576;
const columns = ['name', 'email', 'phone', 'status', 'renewal_date'];

const phone = z.string().trim().transform(value => {
  const compact = value.replace(/[\s().-]/g, '');
  return /^[6-9]\d{9}$/.test(compact) ? '+91' + compact : compact;
}).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, 'Use a valid phone number with a country code'));

const fields = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(120),
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()).nullable(),
  phone: phone.nullable(),
  status: z.enum(['active', 'inactive']),
  renewalDate: z.string().date().nullable(),
});
const createInput = fields.extend({
  email: fields.shape.email.default(null),
  phone: fields.shape.phone.default(null),
  status: fields.shape.status.default('active'),
  renewalDate: fields.shape.renewalDate.default(null),
}).strict();
const durationInput = z.object({
  membershipStartDate: z.string().date().optional(),
  membershipDurationMonths: z.number().int().min(1).max(36).optional(),
});
const createMemberInput = createInput.extend(durationInput.shape);
const editMemberInput = fields.partial().extend(durationInput.shape).strict()
  .refine(value => Object.keys(value).length > 0, 'Provide a change');
const memberIdInput = z.guid();

function membershipEndDate(startDate: string, months: number) {
  const start = new Date(startDate + 'T00:00:00Z');
  const end = new Date(start);
  end.setUTCDate(1);
  end.setUTCMonth(start.getUTCMonth() + months + 1, 0);
  // End one day before the recurring day, or on the target month's last day.
  if (start.getUTCDate() <= end.getUTCDate()) end.setUTCDate(start.getUTCDate() - 1);
  const date = end.toISOString().split('T')[0];
  if (start.getUTCFullYear() < 1 || !fields.shape.renewalDate.safeParse(date).success) {
    throw new ValidationError('The membership dates are out of range.');
  }
  return date;
}

export function parseMemberCsv(csv: string) {
  if (Buffer.byteLength(csv, 'utf8') > MAX_CSV_BYTES) throw new ValidationError('CSV must be 1 MiB or smaller.');
  const records: { record: string[]; rowNumber: number }[] = [];
  try {
    parse(csv, {
      bom: true, trim: true, skip_empty_lines: true,
      relax_column_count: true, max_record_size: 4096,
      to: MAX_CSV_ROWS + 2,
      on_record(record, info) {
        records.push({ record, rowNumber: info.lines });
        return null;
      },
    });
  } catch {
    throw new ValidationError('The CSV contains a malformed row or an oversized field.');
  }
  const header = records.shift()?.record.map(value => value.toLowerCase());
  if (!header || !header.includes('name') || header.some(value => !columns.includes(value))
      || new Set(header).size !== header.length) {
    throw new ValidationError('Use the member CSV template with a name column and unique supported headers.');
  }
  if (!records.length || records.length > MAX_CSV_ROWS) throw new ValidationError('Upload between 1 and 2,000 member rows.');
  return records.map(({ record, rowNumber }) => {
    if (record.length !== header.length) return { rowNumber, reason: 'Column count differs from the header.' };
    const row = Object.fromEntries(header.map((column, index) => [column, record[index]]));
    const result = createInput.safeParse({
      name: row.name, email: row.email || null, phone: row.phone || null,
      status: row.status?.toLowerCase() || undefined, renewalDate: row.renewal_date || null,
    });
    if (!result.success) {
      const issue = result.error.issues[0];
      return { rowNumber, reason: `${issue.path.join('.') || 'member'} — ${issue.message}` };
    }
    return { rowNumber, ...result.data };
  });
}

export class MemberOnboardingService {
  constructor(private readonly supabase: SupabaseClient) {}

  async save(orgId: string, actorId: string, payload: unknown, memberId?: string) {
    if (memberId !== undefined && !memberIdInput.safeParse(memberId).success) {
      throw new ValidationError('Provide a valid gym member ID.');
    }
    const result = (memberId === undefined ? createMemberInput : editMemberInput).safeParse(payload);
    if (!result.success) throw new ValidationError('Check the member details.', result.error.flatten());
    const { membershipStartDate, membershipDurationMonths, ...values } = result.data;
    if (membershipStartDate !== undefined || membershipDurationMonths !== undefined) {
      if (!membershipStartDate || membershipDurationMonths === undefined || Object.hasOwn(payload as object, 'renewalDate')) {
        throw new ValidationError('Provide both a membership start date and duration, or provide an exact renewal date.');
      }
      values.renewalDate = membershipEndDate(membershipStartDate, membershipDurationMonths);
    }
    const { data, error } = await this.supabase.rpc('save_gym_member', {
      p_org: orgId, p_actor: actorId, p_member: memberId ?? null, p_values: values,
    });
    if (error?.code === '23505') throw new ConflictError('A member with this name and contact already exists.');
    if (error?.code === 'P0002') throw new NotFoundError('Member not found in this gym.');
    if (error) throw new DatabaseError('Unable to save the member.');
    return data;
  }

  async import(orgId: string, actorId: string, csv: unknown, commit: boolean) {
    if (typeof csv !== 'string') throw new ValidationError('Upload a UTF-8 CSV.');
    const rows = parseMemberCsv(csv);
    const { data, error } = await this.supabase.rpc('import_gym_members', {
      p_org: orgId, p_actor: actorId, p_rows: rows, p_commit: commit,
      p_checksum: createHash('sha256').update(csv).digest('hex'),
    });
    if (error) throw new DatabaseError('Unable to process the member import.');
    return data;
  }
}
