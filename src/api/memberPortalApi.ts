import { httpClient } from './httpClient';

type PortalResponse<T> = { success: true; data: T };
export type MemberGym = { id: string; name: string };
export type MemberPortalStatus = { status: 'active' | 'pending' | 'inactive'; expiresAt?: string | null };
export type MemberActivationCode = MemberPortalStatus & { memberId: string; code: string; expiresAt: string };
export type MemberSummary = {
  memberId: string;
  memberName: string;
  status: 'active' | 'inactive' | 'expired';
  expiresOn: string | null;
  timezone: string;
};
export type MemberAttendance = {
  visits: { id: string; checkInAt: string; checkOutAt: string | null }[];
  hasMore: boolean;
};
export type MemberFees = {
  currency: 'INR';
  outstandingMinor: number;
  paidMinor: number;
  dueCount: number;
  historyCount: number;
  dues: { id: string; label: string; dueOn: string; amountMinor: number; openMinor: number; voided: boolean }[];
  history: { id: string; kind: string; date: string; label: string | null; amountMinor: number; method: string | null; replaced: boolean }[];
};
export type MemberPlan = { kind: 'workout' | 'diet'; title: string; instructions: string; updatedAt: string };

const accessPath = (memberId: string) => '/organizations/current/members/' + encodeURIComponent(memberId) + '/portal-access';
const gymPath = (gymId: string) => '/member/gyms/' + encodeURIComponent(gymId);

export const memberPortalApi = {
  status: (memberId: string, signal: AbortSignal) => httpClient.get<unknown, PortalResponse<MemberPortalStatus>>(accessPath(memberId), { signal }),
  issue: (memberId: string) => httpClient.post<unknown, PortalResponse<MemberActivationCode>>(accessPath(memberId)),
  revoke: (memberId: string) => httpClient.delete<unknown, PortalResponse<MemberPortalStatus>>(accessPath(memberId)),
  activate: (memberId: string, code: string) => httpClient.post<unknown, PortalResponse<{ gymId: string }>>('/member/activate', { memberId, code }),
  gyms: (signal: AbortSignal) => httpClient.get<unknown, PortalResponse<MemberGym[]>>('/member/gyms', { signal }),
  summary: (gym: string, signal: AbortSignal) => httpClient.get<unknown, PortalResponse<MemberSummary>>(gymPath(gym) + '/summary', { signal }),
  attendance: (gym: string, page: number, signal: AbortSignal) =>
    httpClient.get<unknown, PortalResponse<MemberAttendance>>(gymPath(gym) + '/attendance', { params: { page }, signal }),
  fees: (gym: string, page: number, historyPage: number, signal: AbortSignal) =>
    httpClient.get<unknown, PortalResponse<MemberFees>>(gymPath(gym) + '/fees', { params: { page, historyPage }, signal }),
  plans: (gym: string, signal: AbortSignal) => httpClient.get<unknown, PortalResponse<MemberPlan[]>>(gymPath(gym) + '/plans', { signal }),
};
