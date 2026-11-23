import { z } from 'zod';
import { env } from '../src/config/env';
import { ProviderSubscriptionId } from '../src/modules/billing/domain/BillingSchemas';
import { RazorpayProvider } from '../src/modules/billing/providers/RazorpayProvider';
import { SubscriptionRepository } from '../src/modules/billing/repositories/SubscriptionRepository';
import { BillingService } from '../src/modules/billing/services/BillingService';
import { AppError } from '../src/errors/AppError';
import { assertConsumerBillingEnabled } from '../src/config/productMode';

export async function runConsumerReconciliation(argv: string[], print = console.log) {
  const [mode, ...args] = argv;
  const selector = z.tuple([z.string().uuid(), ProviderSubscriptionId]);
  const target = selector.safeParse(mode === '--apply' ? args.slice(0, 2) : args);
  if ((mode === '--apply' && (!target.success || args.length !== 4 || args[2] !== '--confirm' || args[3] !== args[1])) ||
      (mode === '--dry-run' && args.length > 0 && !target.success) ||
      (mode === '--review-reversals' && args.length > 0) ||
      !['--dry-run', '--apply', '--review-reversals'].includes(mode)) {
    throw new AppError('Use --dry-run [user-uuid subscription-id], --review-reversals, or --apply user-uuid subscription-id --confirm subscription-id', 400);
  }

  if (mode === '--apply') assertConsumerBillingEnabled();

  const url = new URL(env.SUPABASE_URL);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash || process.env.RAZORPAY_MODE !== 'test') {
    throw new AppError('Reconciliation requires a disposable loopback Supabase target and explicit Razorpay Test mode', 400);
  }
  const { supabaseAdmin } = await import('../src/database/supabase');
  const repository = new SubscriptionRepository(supabaseAdmin);
  const provider = new RazorpayProvider();
  const service = new BillingService(repository, provider);
  const pageSize = 100;

  if (mode === '--review-reversals') {
    for (let offset = 0; ; offset += pageSize) {
      const events = await repository.listReversalReviews(offset, pageSize);
      for (const event of events) print(JSON.stringify(event));
      if (events.length < pageSize) return;
    }
  }

  provider.assertCredentials('test');
  if (mode === '--apply' && target.success) {
    await service.reconcileSubscription(...target.data);
    print('Consumer subscription reconciled.');
    return;
  }

  const disputes = await provider.listDisputes().catch(() => null);
  if (target.success) {
    const [userId, subscriptionId] = target.data;
    const candidate = await repository.findLegacySubscription(subscriptionId);
    if (candidate?.user_id !== userId) throw new AppError('Subscription is not bound to the requested account', 404);
    print(JSON.stringify(await service.inspectReconciliation(candidate, disputes)));
    return;
  }
  for (let offset = 0; ; offset += pageSize) {
    const candidates = await repository.listReconciliationCandidates(offset, pageSize);
    for (const candidate of candidates) print(JSON.stringify(await service.inspectReconciliation(candidate, disputes)));
    if (candidates.length < pageSize) return;
  }
}

if (require.main === module) {
  runConsumerReconciliation(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof AppError ? error.message : 'Consumer subscription reconciliation failed.');
    process.exitCode = 1;
  });
}
