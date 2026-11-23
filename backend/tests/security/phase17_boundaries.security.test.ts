import { readFileSync } from 'node:fs';
import type { Router } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../../src/database/supabase', () => ({ supabase: db, supabaseAdmin: db, createUserClient: () => db }));
vi.mock('../../src/config/env', () => ({ env: {} }));
vi.mock('../../src/logger/index', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { OrgBillingService } from '../../src/modules/billing/organization/orgBilling.service';
import { BillingService } from '../../src/modules/billing/services/BillingService';
import { orgBillingController } from '../../src/modules/billing/organization/orgBilling.controller';
import { orgBillingRouter } from '../../src/modules/billing/organization/orgBilling.routes';
import { billingRouter } from '../../src/modules/billing/routes';
import { integrationRouter } from '../../src/modules/integrations/integration.routes';
import { syncEngine } from '../../src/modules/integrations/SyncEngine';
import { workoutRouter } from '../../src/modules/workout/routes';
import { V2WorkoutSessionRepository } from '../../src/modules/workout/repositories/V2WorkoutSessionRepository';
import { MemoryEngine } from '../../src/modules/ai/agents/MemoryEngine';
import { MemoryRetriever } from '../../src/modules/ai/agents/MemoryRetriever';
import { AgentRunner } from '../../src/modules/ai/agents/AgentRunner';
import { AIUsageRepository } from '../../src/modules/ai/repositories/AIUsageRepository';
import { StreamManager } from '../../src/modules/ai/core/StreamManager';
import { errorHandler } from '../../src/middleware/errorHandler';
import { resolveTenant } from '../../src/middleware/tenant.middleware';
import { AppError, PublicAppError, ValidationError } from '../../src/errors/AppError';
import { AIProviderError } from '../../src/modules/ai/providers/AIProviderError';

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function route(router: Router, method: string, path: string) {
  const layer = (router as any).stack.find((entry: any) => entry.route?.path === path && entry.route.methods[method]);
  expect(layer, method + ' ' + path).toBeDefined();
  return layer.route.stack.map((entry: any) => entry.handle);
}

function response() {
  const res: any = { status: vi.fn(), json: vi.fn(), getHeader: vi.fn(), write: vi.fn(), end: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

async function invoke(handler: Function, request: object = {}) {
  const res = response();
  const next = vi.fn();
  await handler(request, res, next);
  if (next.mock.calls[0]?.[0]) errorHandler(next.mock.calls[0][0], request as any, res, vi.fn());
  return res;
}

describe('Phase 17 organization and workout boundaries', () => {
  const tenantId = 'organization-a';
  const userId = 'member-a';

  it.each([
    ['active', 'Member', false, 'Member'],
    ['active', 'Gym Manager', false, 'Gym Manager'],
    ['suspended', 'Gym Manager', false, null],
    ['inactive', 'Organization Owner', false, null],
    ['suspended', 'Member', true, 'Organization Owner'],
  ])('authorizes %s %s with direct ownership %s as %s', async (status, role, directOwner, expected) => {
    db.from.mockImplementation((table: string) => ({ select: () => ({ eq: async () => ({
      data: table === 'organization_members' ? [{ organization_id: tenantId, user_id: userId, status, role }]
        : directOwner ? [{ id: tenantId, owner_id: userId }] : [], error: null,
    }) }) }));
    const req: any = { user: { id: userId }, headers: { 'x-organization-id': tenantId } };
    const next = vi.fn();
    await resolveTenant()(req, response(), next);
    if (expected) {
      expect(next).toHaveBeenCalledExactlyOnceWith();
      expect(req.organizationContext).toEqual({ organizationId: tenantId, roleKey: expected });
    } else {
      expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });
      expect(req.organizationContext).toBeUndefined();
    }
  });

  it.each(['mvp_free', 'subscription'])('blocks consumer mandate setup before storage and provider access in %s mode', async mode => {
    vi.stubEnv('STRIVA_PRODUCT_MODE', mode);
    const noAccess = new Proxy({}, { get() { throw new Error('Unexpected mandate dependency access'); } });
    const service = new BillingService(noAccess as any, noAccess as any);
    const result = await service.createRazorpayCheckout('consumer-fixture', 'pro', 'yearly');
    expect(result.isFailure()).toBe(true);
    expect(result.error).toMatchObject({ code: 'BILLING_RETIRED', statusCode: 410 });
  });

  it('pauses checkout and verification at the service boundary', async () => {
    const repository = new Proxy({}, { get() { throw new Error('Unexpected repository access'); } });
    const provider = vi.fn();
    vi.stubGlobal('fetch', provider);
    const service = new OrgBillingService(repository as any);
    await expect(service.createCheckoutIntent(tenantId)).rejects.toMatchObject({ code: 'ORGANIZATION_PAYMENT_UNAVAILABLE', statusCode: 503 });
    await expect(service.verifyPayment(tenantId)).rejects.toMatchObject({ code: 'ORGANIZATION_PAYMENT_UNAVAILABLE', statusCode: 503 });
    expect(provider).not.toHaveBeenCalled();
  });

  it.each([
    [billingRouter, '/webhook/razorpay/organization'],
    [billingRouter, '/webhook/organization'],
    [orgBillingRouter, '/webhook'],
  ] as const)('keeps organization webhook route %s %s retryable without acknowledging payment', async (router, url) => {
    const handlers = route(router, 'post', url);
    expect(handlers.at(-1)).toBe(orgBillingController.handleWebhook);
    const req = Object.defineProperty({}, 'body', { get() { throw new Error('Unexpected body access'); } });
    const res = await invoke(handlers.at(-1), req);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, error: expect.objectContaining({
      code: 'ORGANIZATION_PAYMENT_UNAVAILABLE', retryable: true,
    }) }));
    expect(db.from).not.toHaveBeenCalled();
  });

  it('returns only an invoice belonging to the requested organization', async () => {
    const invoice = { id: 'invoice', organization_id: tenantId };
    const getInvoiceById = vi.fn().mockResolvedValueOnce(invoice).mockResolvedValueOnce({ ...invoice, organization_id: 'organization-b' });
    const service = new OrgBillingService({ getInvoiceById } as any);
    await expect(service.getInvoiceById(tenantId, invoice.id)).resolves.toEqual(invoice);
    await expect(service.getInvoiceById(tenantId, invoice.id)).rejects.toMatchObject({ statusCode: 404 });
    expect(getInvoiceById).toHaveBeenCalledWith(tenantId, invoice.id);
  });

  it('disables wearable events before reading caller data or starting sync', async () => {
    const sync = vi.spyOn(syncEngine, 'syncProvider');
    const req = Object.defineProperty({}, 'body', { get() { throw new Error('Unexpected body access'); } });
    const res = await invoke(route(integrationRouter, 'post', '/webhook/:provider').at(-1), req);
    expect(res.status).toHaveBeenCalledWith(410);
    expect(res.json.mock.calls[0][0].error.code).toBe('WEARABLE_WEBHOOK_DISABLED');
    expect(sync).not.toHaveBeenCalled();
  });

  it('retires direct set edits while keeping the locked workout RPCs', async () => {
    const handlers = route(workoutRouter, 'patch', '/sets/:setId');
    expect(handlers).toHaveLength(2);
    const res = await invoke(handlers.at(-1));
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json.mock.calls[0][0].error.code).toBe('WORKOUT_SET_UPDATE_UNAVAILABLE');
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();

    db.rpc.mockResolvedValue({ data: { id: 'saved' }, error: null });
    const repository = new V2WorkoutSessionRepository(db as any);
    const set = { exercise_id: 'exercise', reps: 6, weight_kg: 50, set_number: 1, rpe: 7 };
    expect((await repository.logPlannedSet(userId, 'session', set)).isSuccess()).toBe(true);
    expect((await repository.finishSession(userId, 'session', 'Finished as planned')).isSuccess()).toBe(true);
    expect(db.rpc).toHaveBeenNthCalledWith(1, 'log_consumer_workout_set', {
      p_user_id: userId, p_session_id: 'session', p_exercise_id: 'exercise',
      p_set_number: 1, p_reps: 6, p_weight_kg: 50, p_rpe: 7,
    });
    expect(db.rpc).toHaveBeenNthCalledWith(2, 'complete_consumer_workout', {
      p_user_id: userId, p_session_id: 'session', p_notes: 'Finished as planned',
    });
  });
});

describe('Phase 17 AI isolation and public errors', () => {
  it('never accesses organization memory with missing scope and filters exact scoped reads and deletes', async () => {
    const engine = new MemoryEngine(db as any);
    const retriever = new MemoryRetriever(db as any);
    expect(await retriever.getRelevantMemories('user', '', 'agent')).toEqual([]);
    expect((await engine.recall('user', 'goal', 'organization')).value).toBeNull();
    expect((await engine.clearMemory('user', 'organization')).isFailure()).toBe(true);
    expect((await engine.remember('user', 'goal', 'value', 30, 'organization')).isFailure()).toBe(true);
    const candidate = { userId: 'user', organizationId: 'organization', agentId: 'other', category: 'GOALS',
      key: 'goal', value: 'value', source: 'explicit', confidence: 'high' } as const;
    expect((await engine.persistCandidate(candidate, 'user', 'organization', 'agent')).isFailure()).toBe(true);
    expect(db.from).not.toHaveBeenCalled();

    const query = { select: vi.fn().mockReturnThis(), delete: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis() };
    db.from.mockReturnValue(query);
    await retriever.getRelevantMemories('user', 'organization', 'agent');
    expect(query.eq.mock.calls).toEqual([['user_id', 'user'], ['organization_id', 'organization'], ['agent_id', 'agent']]);
    query.eq.mockClear();
    expect((await engine.clearMemory('user', 'organization', 'agent')).isSuccess()).toBe(true);
    expect(query.eq.mock.calls).toEqual([['user_id', 'user'], ['organization_id', 'organization'], ['agent_id', 'agent']]);
  });

  it.each(['mvp_free', 'subscription'])('uses server accounting and skips organization memory in %s configuration', async (mode) => {
    vi.stubEnv('STRIVA_PRODUCT_MODE', mode);
    db.rpc.mockResolvedValue({ data: [{ allowed: true }], error: null });
    const insert = vi.fn().mockReturnValue({ select: () => ({ single: async () => ({ data: {}, error: null }) }) });
    db.from.mockReturnValue({ insert });
    const memory = { persistCandidate: vi.fn(), buildContextSummary: vi.fn() };
    const provider = { generateCompletion: vi.fn()
      .mockResolvedValueOnce({ finish_reason: 'tool_calls', message: { role: 'assistant', content: '', tool_calls: [
        { id: 'fixture-call', function: { name: 'unregistered fixture name', arguments: '{}' } },
      ] } })
      .mockResolvedValueOnce({ message: { role: 'assistant', content: 'Ready' }, model: 'fixture', provider: 'fixture',
        usage: { prompt_tokens: 3, completion_tokens: 4, total_tokens: 7 } }) };
    const runner = new AgentRunner(provider as any, memory as any, new AIUsageRepository());
    const stream = response();
    const result = await runner.run('I prefer to train in the morning',
      { userId: 'u', organizationId: '', conversationId: 'c', userRole: 'Member' }, [], stream, true);
    expect(result.toolsCalled).toEqual([]);
    expect(JSON.stringify(stream.write.mock.calls)).not.toContain('unregistered fixture name');
    expect(memory.persistCandidate).not.toHaveBeenCalled();
    expect(memory.buildContextSummary).not.toHaveBeenCalled();
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith('consume_consumer_ai_quota', { p_user_id: 'u' });
    expect(db.from).toHaveBeenCalledExactlyOnceWith('ai_usage_analytics');
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u', organization_id: null, total_tokens: 7 }));
  });

  it.each([new AppError('private diagnostic', 503), new AIProviderError('private diagnostic', 429),
    new ValidationError('private diagnostic', { detail: 'private diagnostic' }), new Error('private diagnostic')])(
    'hides internal diagnostics while retaining HTTP and stream status for %s', async (err) => {
      const http = await invoke((_req: any, _res: any, next: Function) => next(err));
      expect(http.status).toHaveBeenCalledWith(err instanceof AppError ? err.statusCode : 500);
      expect(JSON.stringify(http.json.mock.calls)).not.toContain('private diagnostic');
      const stream = response();
      new StreamManager().sendError(stream, err);
      expect(stream.write).toHaveBeenCalledOnce();
      expect(stream.write.mock.calls[0][0]).not.toContain('private diagnostic');
      expect(stream.end).toHaveBeenCalledOnce();
    },
  );

  it('keeps an explicit public message and sends only tool names and outcome', async () => {
    const err = new PublicAppError('PHASE17_FIXTURE', 'Please retry.', 503, true);
    const http = await invoke((_req: any, _res: any, next: Function) => next(err));
    expect(http.json.mock.calls[0][0].error).toEqual({ code: 'PHASE17_FIXTURE', message: 'Please retry.', retryable: true });
    const stream = response();
    const streams = new StreamManager();
    streams.sendToolCall(stream, 'get_profile');
    streams.sendToolResult(stream, 'get_profile', false);
    expect(stream.write.mock.calls.map(([frame]: [string]) => JSON.parse(frame.split('data: ')[1]))).toEqual([
      { tool: 'get_profile' }, { tool: 'get_profile', success: false },
    ]);
  });

  it('declares only restrictive browser writes and retains service and read access in SQL', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/phase_17_browser_write_boundaries.sql', import.meta.url), 'utf8');
    for (const table of ['v2_workout_sessions', 'exercise_sets', 'ai_usage_analytics']) {
      for (const action of ['INSERT', 'UPDATE', 'DELETE']) {
        expect(sql).toContain('ON public.' + table + '\n    AS RESTRICTIVE FOR ' + action + ' TO anon, authenticated');
      }
    }
    expect(sql).toContain('c.relrowsecurity');
    expect(sql).toContain('DROP POLICY IF EXISTS "Users insert own consumer AI usage analytics"');
    expect(sql).not.toMatch(/FOR SELECT|FROM[^;]*service_role|DISABLE ROW LEVEL SECURITY/i);
  });
});
