import { SupabaseClient } from '@supabase/supabase-js';
import { PublicAppError } from '../../../errors/AppError';

export class AIQuotaService {
  constructor(private readonly db: SupabaseClient) {}

  async consume(userId: string): Promise<void> {
    const { data, error } = await this.db.rpc('consume_consumer_ai_quota', { p_user_id: userId });
    const quota = Array.isArray(data) ? data[0] : undefined;
    if (error || typeof quota?.allowed !== 'boolean') {
      throw new PublicAppError('AI_ALLOWANCE_UNAVAILABLE', 'Unable to check AI allowance. Please try again.', 500, true);
    }
    if (!quota.allowed) {
      const resetTime = typeof quota.resets_at === 'string' ? Date.parse(quota.resets_at) : NaN;
      const retry = Number.isFinite(resetTime) ? ' Please try again after ' + new Date(resetTime).toISOString() + '.' : ' Please wait and try again.';
      throw new PublicAppError('RATE_LIMIT_EXCEEDED', 'Daily AI limit reached.' + retry, 429, true);
    }
  }
}
