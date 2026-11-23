import { afterEach, describe, expect, it, vi } from 'vitest';
import { advisorApi } from '../api/advisorApi';
import { coachApi } from '../api/coachApi';
import { httpClient } from '../api/httpClient';

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'fixture-token' } } }) } },
}));

const defaultAdapter = httpClient.defaults.adapter;
afterEach(() => { httpClient.defaults.adapter = defaultAdapter; });

function mockStream(chunks: string[], close = false) {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      if (close) controller.close();
    },
    cancel,
  });
  vi.mocked(fetch).mockResolvedValue(new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }));
  return { body, cancel };
}

describe('TRINETRA browser streaming', () => {
  it('ends as soon as a complete success frame arrives, even if the transport stays open', async () => {
    const { body, cancel } = mockStream([
      'event: tool_call\r\ndata: {"tool":"get_profile"}\r\n\r',
      '\nevent: done\r\ndata: {"message":"Saved reply",',
      '"conversationId":"fixture-conversation"}\r\n\r\n',
    ]);
    const onEvent = vi.fn();
    await coachApi.streamChat({ message: 'Review my progress' }, onEvent);
    expect(onEvent.mock.calls).toEqual([
      ['tool_call', { tool: 'get_profile' }],
      ['done', { message: 'Saved reply', conversationId: 'fixture-conversation' }],
    ]);
    expect(cancel).toHaveBeenCalledOnce();
    expect(body.locked).toBe(false);
  });

  it('treats a server error as the sole terminal event', async () => {
    mockStream(['event: error\ndata: {"message":"Please retry"}\n\nevent: done\ndata: {}\n\n']);
    const onEvent = vi.fn();
    await coachApi.streamChat({ message: 'Rest today?' }, onEvent);
    expect(onEvent).toHaveBeenCalledExactlyOnceWith('error', { message: 'Please retry' });
  });

  it.each([
    'event: token\ndata: {"token":"Partial"}\n\n',
    'event: done\ndata: {"message":"Truncated"',
    'event: done\ndata: {"message":"Missing conversation"}\n\n',
  ])('rejects a stream without a valid success frame', async chunk => {
    const { body } = mockStream([chunk], true);
    const onEvent = vi.fn();
    await expect(coachApi.streamChat({ message: 'Review my progress' }, onEvent)).rejects.toThrow('before finishing');
    expect(onEvent.mock.calls.some(([event]) => event === 'done')).toBe(false);
    expect(body.locked).toBe(false);
  });
});

describe('TRINETRA organization advisor transport', () => {
  it('uses the mounted API paths and reads the response envelope once', async () => {
    const conversation = { id: 'fixture', title: 'Progress', status: 'ACTIVE' };
    const assistant = { conversationId: 'fixture', agentId: 'business_advisor', message: 'Saved reply' };
    const responses = [assistant, [conversation], [{ role: 'assistant', content: 'Saved reply' }], conversation, null];
    const adapter = vi.fn(async config => ({
      config, status: 200, statusText: 'OK', headers: {}, data: { success: true, data: responses.shift() },
    }));
    httpClient.defaults.adapter = adapter;

    await expect(advisorApi.sendMessage({ message: 'Review attendance' })).resolves.toEqual(assistant);
    await expect(advisorApi.listConversations()).resolves.toEqual([conversation]);
    await expect(advisorApi.getConversationHistory('fixture')).resolves.toEqual([{ role: 'assistant', content: 'Saved reply' }]);
    await expect(advisorApi.renameConversation('fixture', 'Progress')).resolves.toEqual(conversation);
    await advisorApi.deleteConversation('fixture');

    expect(adapter.mock.calls.map(([config]) => [config.method, httpClient.getUri(config)])).toEqual([
      ['post', '/api/v1/organizations/current/advisor/chat'],
      ['get', '/api/v1/organizations/current/advisor/conversations'],
      ['get', '/api/v1/organizations/current/advisor/conversations/fixture/messages'],
      ['patch', '/api/v1/organizations/current/advisor/conversations/fixture'],
      ['delete', '/api/v1/organizations/current/advisor/conversations/fixture'],
    ]);
  });
});
