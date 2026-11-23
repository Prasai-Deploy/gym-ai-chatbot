import { httpClient } from './httpClient';

export interface AdvisorMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolsCalled?: string[];
  createdAt?: string;
}

export interface AdvisorConversation {
  id: string;
  title: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ChatResponseData {
  conversationId: string;
  agentId: string;
  message: string;
  toolsCalled?: string[];
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  durationMs?: number;
  model?: string;
  provider?: string;
}

type AdvisorResponse<T> = { success: boolean; data: T };
type AdvisorHistoryRow = Pick<AdvisorMessage, 'role' | 'content'> & {
  created_at?: string;
  tool_calls?: Array<{ function?: { name?: string }; name?: string }>;
};

const advisorPath = '/organizations/current/advisor';

export const advisorApi = {
  async sendMessage(params: {
    message: string;
    conversationId?: string;
  }): Promise<ChatResponseData> {
    const res = await httpClient.post<AdvisorResponse<ChatResponseData>, AdvisorResponse<ChatResponseData>>(
      `${advisorPath}/chat`,
      params
    );
    return res.data;
  },

  async listConversations(): Promise<AdvisorConversation[]> {
    const res = await httpClient.get<AdvisorResponse<AdvisorConversation[]>, AdvisorResponse<AdvisorConversation[]>>(
      `${advisorPath}/conversations`
    );
    return res.data;
  },

  async getConversationHistory(conversationId: string): Promise<AdvisorMessage[]> {
    const res = await httpClient.get<AdvisorResponse<AdvisorHistoryRow[]>, AdvisorResponse<AdvisorHistoryRow[]>>(
      `${advisorPath}/conversations/${encodeURIComponent(conversationId)}/messages`
    );
    return res.data.map((m) => ({
      role: m.role,
      content: m.content,
      toolsCalled: m.tool_calls
        ? m.tool_calls.map((t) => t.function?.name || t.name || 'tool')
        : undefined,
      createdAt: m.created_at,
    }));
  },

  async renameConversation(conversationId: string, title: string): Promise<AdvisorConversation> {
    const res = await httpClient.patch<AdvisorResponse<AdvisorConversation>, AdvisorResponse<AdvisorConversation>>(
      `${advisorPath}/conversations/${encodeURIComponent(conversationId)}`,
      { title }
    );
    return res.data;
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await httpClient.delete(
      `${advisorPath}/conversations/${encodeURIComponent(conversationId)}`
    );
  },
};
