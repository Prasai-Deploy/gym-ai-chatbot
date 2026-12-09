import { httpClient } from './httpClient';

const base = '/organizations/current';

export type CallbackRequest = { id: string; memberId: string; memberName: string; requestedAt: string };
export type MemberEmailStatus = 'pending' | 'accepted' | 'delivered' | 'bounced' | 'delayed' | 'failed' | 'complained' | 'suppressed';
export type MemberEmail = { id: string; subject: string; status: MemberEmailStatus; createdAt: string };
export type MemberEmailDraft = { requestId: string; expectedEmail: string; subject: string; text: string };

export const memberCommunicationsApi = {
  async callbacks() {
    const result = await httpClient.get<unknown, { data: { available: boolean; requests: CallbackRequest[] } }>(base + '/callbacks');
    return result.data;
  },
  async callbackLink(memberId: string) {
    const result = await httpClient.post<unknown, { data: { token: string; expiresAt: string } }>(base + '/members/' + memberId + '/callback-link');
    return result.data;
  },
  resolveCallback: (callbackId: string) => httpClient.post(base + '/callbacks/' + callbackId + '/resolve'),
  async emails(memberId: string) {
    const result = await httpClient.get<unknown, { data: { available: boolean; messages: MemberEmail[] } }>(base + '/members/' + memberId + '/emails');
    return result.data;
  },
  async sendEmail(memberId: string, draft: MemberEmailDraft) {
    const result = await httpClient.post<unknown, { data: { id: string; status: MemberEmailStatus } }>(base + '/members/' + memberId + '/emails', draft);
    return result.data;
  },
};
