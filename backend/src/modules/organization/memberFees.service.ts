import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { DatabaseError, NotFoundError, PublicAppError, ValidationError } from '@errors/AppError';

const id = z.string().uuid();
const amountMinor = z.number().int().min(1).max(99_999_999);
const date = z.string().date();
const reason = z.string().trim().min(1).max(250);
const received = {
  amountMinor,
  receivedOn: date,
  method: z.enum(['cash', 'upi', 'bank_transfer']),
  reference: z.string().trim().min(1).max(80).optional(),
};

export const memberFeeAction = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('due'), requestKey: id, amountMinor, dueOn: date, label: z.string().trim().min(1).max(120) }).strict(),
  z.object({ kind: z.literal('payment'), requestKey: id, dueId: id, ...received }).strict(),
  z.object({ kind: z.literal('correction'), requestKey: id, targetId: id, reason, ...received }).strict(),
  z.object({ kind: z.literal('void'), requestKey: id, targetId: id, reason }).strict(),
]);

const page = z.string().regex(/^\d+$/).default('1').transform(Number).pipe(z.number().int().min(1).max(10000));
const overviewQuery = z.object({ page, search: z.string().trim().max(100).default('') });
const ledgerQuery = z.object({ duePage: page, historyPage: page });

function feeError(code: string): never {
  if (code === 'P0002' || code === '23503') throw new NotFoundError('Member or fee entry was not found in this gym.');
  if (code === '23505') {
    throw new PublicAppError('GYM_FEE_CONFLICT', 'The fee balance or entry changed. Refresh the ledger and review the amount or correction.', 409);
  }
  if (['22023', '23514', '22007', '22P02'].includes(code)) throw new ValidationError('Check the amount and date. Payment dates must be today or earlier.');
  if (['PGRST202', '42883', '40001', '40P01'].includes(code)) {
    throw new PublicAppError('GYM_FEES_UNAVAILABLE', 'Member fees are temporarily unavailable. Retry shortly.', 503, true);
  }
  throw new DatabaseError('Unable to access the member fee ledger.');
}

export class MemberFeesService {
  constructor(private readonly database: SupabaseClient) {}

  async overview(orgId: string, query: unknown) {
    const input = overviewQuery.safeParse(query);
    if (!input.success) throw new ValidationError('Check the fee search and page number.');
    const { data, error } = await this.database.rpc('read_gym_fee_overview', {
      p_org: orgId, p_page: input.data.page, p_search: input.data.search,
    });
    if (error) feeError(error.code);
    if (!data) throw new DatabaseError('Unable to load member fees.');
    return data;
  }

  async ledger(orgId: string, memberId: string, query: unknown) {
    const input = ledgerQuery.safeParse(query);
    if (!input.success || !id.safeParse(memberId).success) throw new ValidationError('Check the member and ledger page numbers.');
    const { data, error } = await this.database.rpc('read_gym_member_fees', {
      p_org: orgId, p_member: memberId, p_due_page: input.data.duePage, p_history_page: input.data.historyPage,
    });
    if (error) feeError(error.code);
    if (!data) throw new DatabaseError('Unable to load the member fee ledger.');
    return data;
  }

  async record(orgId: string, memberId: string, actorId: string, payload: unknown) {
    const input = memberFeeAction.safeParse(payload);
    if (!input.success || !id.safeParse(memberId).success) {
      throw new ValidationError('Check the member, amount, date, and payment details.');
    }
    const { requestKey, ...action } = input.data;
    const { data, error } = await this.database.rpc('record_gym_member_fee', {
      p_org: orgId, p_member: memberId, p_actor: actorId, p_request: requestKey, p_action: action,
    });
    if (error) feeError(error.code);
    if (!id.safeParse(data).success) throw new DatabaseError('Unable to record the fee entry.');
    return { id: data as string };
  }
}
