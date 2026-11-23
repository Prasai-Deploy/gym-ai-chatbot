import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../../src/database/supabase', () => ({ supabase: db, supabaseAdmin: db, createUserClient: () => db }));

import { AIController } from '../../src/modules/ai/controllers/AIController';
import { OrgAdvisorController } from '../../src/modules/ai/advisor/orgAdvisor.controller';
import { AgentRunner } from '../../src/modules/ai/agents/AgentRunner';
import { ConversationManager } from '../../src/modules/ai/core/ConversationManager';
import { ToolExecutor } from '../../src/modules/ai/core/ToolExecutor';
import { ToolRegistry } from '../../src/modules/ai/tools/ToolRegistry';
import { LogWaterTool } from '../../src/modules/ai/tools/impl/TrinetraTools';
import type { ChatMessage } from '../../src/modules/ai/providers/IAIProvider';
import { DatabaseError } from '../../src/errors/AppError';
import { fail, ok } from '../../src/shared/core/Result';

const reply = {
  agentId: 'fitness_coach', message: { role: 'assistant', content: 'Your summary is ready.' },
  toolsCalled: [], promptTokens: 3, completionTokens: 5, totalTokens: 8,
};

function response() {
  const res = {
    headersSent: false, writableEnded: false, closed: false,
    setHeader: vi.fn(), getHeader: vi.fn(), json: vi.fn(), status: vi.fn(), write: vi.fn(),
    flushHeaders: vi.fn(() => { res.headersSent = true; }),
    end: vi.fn(() => { res.writableEnded = true; }),
  };
  res.status.mockReturnValue(res);
  return res;
}

function chatFixture(scope: string, stream: boolean) {
  const run = vi.fn().mockResolvedValue(reply);
  const runner = { run } as unknown as AgentRunner;
  const history = vi.spyOn(ConversationManager.prototype, 'getHistory').mockResolvedValue(ok([]));
  const append = vi.spyOn(ConversationManager.prototype, 'appendMessage').mockResolvedValueOnce(ok({}));
  const manager = new ConversationManager(db as any);
  const advisor = scope === 'advisor';
  const controller = advisor ? new OrgAdvisorController(runner) : new AIController(runner, manager);
  const req = {
    authToken: 'fixture-token',
    user: { id: 'fixture-user' },
    ...(advisor ? { organizationContext: { organizationId: 'fixture-org', roleKey: 'Gym Manager' } } : {}),
    headers: {}, body: { message: 'Review my progress', conversationId: 'fixture-conversation', stream },
  } as Request;
  const res = response();
  const next = vi.fn();
  return { dispatch: () => controller.chat(req, res as unknown as Response, next), res, next, run, history, append };
}

afterEach(() => {
  vi.restoreAllMocks();
  db.from.mockReset();
  db.rpc.mockReset();
});

describe('Phase 18 tool arguments', () => {
  it.each(['{invalid', 'null', '[]', '42', '{"amount_ml": "500"}'])('rejects malformed arguments without calling the domain service (%s)', async input => {
    const addWaterLog = vi.fn();
    const tool = new LogWaterTool({ addWaterLog } as any);
    const registry = new ToolRegistry();
    registry.register(tool);
    const result = await new ToolExecutor(registry).executeToolCall(tool.name, input, {
      userId: 'fixture-user', userRole: 'Member',
    });
    expect(result.isFailure()).toBe(true);
    expect(result.error.statusCode).toBe(400);
    expect(addWaterLog).not.toHaveBeenCalled();
  });
});

describe.each(['consumer', 'advisor'])('Phase 18 %s chat', scope => {
  it.each([false, true])('waits for the assistant write before success (stream=%s)', async stream => {
    const fixture = chatFixture(scope, stream);
    let confirmSave!: (row: ReturnType<typeof ok>) => void;
    fixture.append.mockReturnValueOnce(new Promise(resolve => { confirmSave = resolve; }));
    const result = fixture.dispatch();
    await vi.waitFor(() => expect(fixture.append).toHaveBeenCalledTimes(2));
    expect(fixture.history).toHaveBeenCalledWith('fixture-conversation', {
      userId: 'fixture-user', organizationId: scope === 'advisor' ? 'fixture-org' : '',
    }, { recentContext: true });
    expect(fixture.append).toHaveBeenNthCalledWith(2, 'fixture-conversation', 'assistant', reply.message.content);
    expect(fixture.run.mock.calls[0].slice(-2)).toEqual([stream, stream]);
    expect(fixture.res.write).not.toHaveBeenCalled();
    expect(fixture.res.json).not.toHaveBeenCalled();
    expect(fixture.res.end).not.toHaveBeenCalled();
    confirmSave(ok({ id: 'persisted-message' }));
    await result;

    if (stream) {
      expect(fixture.res.write.mock.calls.map(([frame]) => frame.split('\n')[0])).toEqual(['event: token', 'event: done']);
      expect(fixture.res.end).toHaveBeenCalledOnce();
    } else {
      expect(fixture.res.status).toHaveBeenCalledWith(200);
      expect(fixture.res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    }
    expect(fixture.next).not.toHaveBeenCalled();
  });

  it.each([false, true])('reports a failed assistant write without success (stream=%s)', async stream => {
    const fixture = chatFixture(scope, stream);
    const storageError = new DatabaseError('private storage diagnostic');
    fixture.append.mockResolvedValueOnce(fail(storageError));
    await fixture.dispatch();
    expect(fixture.res.json).not.toHaveBeenCalled();
    if (stream) {
      expect(fixture.res.write).toHaveBeenCalledOnce();
      const frame = fixture.res.write.mock.calls[0][0];
      expect(frame).toContain('event: error');
      expect(frame).not.toContain('private storage diagnostic');
      expect(fixture.res.end).toHaveBeenCalledOnce();
    } else {
      expect(fixture.next).toHaveBeenCalledExactlyOnceWith(storageError);
    }
  });
});

describe('Phase 18 model context and incomplete responses', () => {
  it('fetches only the recent scoped chat messages for model context', async () => {
    const conversation = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'fixture-conversation' }, error: null }),
    };
    const messages = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(), limit: vi.fn().mockResolvedValue({ data: [
        { id: 'new', role: 'assistant', content: 'New' }, { id: 'old', role: 'user', content: 'Old' },
      ], error: null }),
    };
    db.from.mockReturnValueOnce(conversation).mockReturnValueOnce(messages);
    const manager = new ConversationManager(db as any);
    const result = await manager.getHistory('fixture-conversation', {
      userId: 'fixture-user', organizationId: 'fixture-org',
    }, { recentContext: true });
    expect(result.value.map(message => message.content)).toEqual(['Old', 'New']);
    expect(conversation.eq.mock.calls).toEqual([
      ['id', 'fixture-conversation'], ['user_id', 'fixture-user'], ['organization_id', 'fixture-org'], ['scope', 'organization_advisor'],
    ]);
    expect(messages.in).toHaveBeenCalledWith('role', ['user', 'assistant']);
    expect(messages.order.mock.calls).toEqual([['created_at', { ascending: false }], ['id', { ascending: false }]]);
    expect(messages.limit).toHaveBeenCalledWith(10);
  });

  const context = {
    userId: 'fixture-user', organizationId: 'fixture-org', conversationId: 'fixture-conversation',
    userRole: 'Gym Manager' as const, scope: 'organization_advisor' as const,
  };

  it('continues a long conversation using the latest messages without replaying historical tools', async () => {
    const provider = { generateCompletion: vi.fn().mockResolvedValue({ finish_reason: 'stop', message: reply.message }) };
    const usage = { recordUsage: vi.fn().mockResolvedValue(ok({})) };
    const agent = new AgentRunner(provider, undefined, usage as any);
    const prior = Array.from({ length: 30 }, (_, index): ChatMessage => ({
      role: index % 2 === 0 ? 'user' : 'assistant', content: `Message ${index}`,
    }));
    prior.push({ role: 'tool', content: 'Legacy tool output', tool_call_id: 'old-tool' });
    await agent.run('Review the last session', context, prior);
    const providerMessages: ChatMessage[] = provider.generateCompletion.mock.calls[0][0];
    expect(providerMessages.slice(1, -1).map(message => message.content)).toEqual(prior.slice(20, 30).map(message => message.content));
    expect(providerMessages.at(-1)).toEqual({ role: 'user', content: 'Review the last session' });
  });

  it.each([
    { finish_reason: 'length', message: reply.message, code: 'AI_RESPONSE_INCOMPLETE' },
    { finish_reason: 'stop', message: { role: 'assistant', content: ' ' }, code: 'AI_RESPONSE_INCOMPLETE' },
    { finish_reason: 'tool_calls', message: { role: 'assistant', content: '' }, code: 'AI_RESPONSE_INCOMPLETE' },
    { finish_reason: 'tool_calls', message: { role: 'assistant', content: '', tool_calls: Array.from({ length: 6 }, () => ({})) }, code: 'AI_TOOL_LIMIT_EXCEEDED' },
  ])('fails closed for $finish_reason responses with $code', async providerResult => {
    const provider = { generateCompletion: vi.fn().mockResolvedValue(providerResult) };
    const usage = { recordUsage: vi.fn().mockResolvedValue(ok({})) };
    const agent = new AgentRunner(provider, undefined, usage as any);
    const res = response();
    await expect(agent.run('Review the last session', context, [], res as unknown as Response, true, true))
      .rejects.toMatchObject({ code: providerResult.code, statusCode: 502 });
    expect(provider.generateCompletion).toHaveBeenCalledOnce();
    expect(res.write.mock.calls.map(([frame]) => frame.split('\n')[0])).toEqual(['event: error']);
    expect(res.end).toHaveBeenCalledOnce();
    expect(usage.recordUsage).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ success: false }));
  });
});
