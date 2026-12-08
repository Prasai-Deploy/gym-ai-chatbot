import { httpClient } from './httpClient';

export type FeeMethod = 'cash' | 'upi' | 'bank_transfer';

interface PaymentFields {
  amountMinor: number;
  receivedOn: string;
  method: FeeMethod;
  reference?: string;
}

export type MemberFeeAction =
  | { kind: 'due'; amountMinor: number; dueOn: string; label: string }
  | ({ kind: 'payment'; dueId: string } & PaymentFields)
  | ({ kind: 'correction'; targetId: string; reason: string } & PaymentFields)
  | { kind: 'void'; targetId: string; reason: string };

export interface FeeDue {
  id: string;
  label: string;
  dueOn: string;
  amountMinor: number;
  paidMinor: number;
  openMinor: number;
  voided: boolean;
}

export interface FeeEntry {
  id: string;
  kind: MemberFeeAction['kind'];
  dueId: string | null;
  targetId: string | null;
  amountMinor: number | null;
  date: string | null;
  method: FeeMethod | null;
  reference: string | null;
  label: string | null;
  reason: string | null;
  actorId: string;
  actorName: string | null;
  recordedAt: string;
  replaced: boolean;
}

export interface FeeLedger {
  currency: 'INR';
  outstandingMinor: number;
  overdueMinor: number;
  paidMinor: number;
  dueCount: number;
  historyCount: number;
  dues: FeeDue[];
  history: FeeEntry[];
}

export interface FeeOverview {
  currency: 'INR';
  total: number;
  outstandingMinor: number;
  overdueMinor: number;
  renewalsSoon: number;
  members: Array<{
    memberId: string;
    name: string;
    status: string;
    renewalOn: string | null;
    outstandingMinor: number;
    overdueMinor: number;
  }>;
}

const root = '/organizations/current';
const ledgerPath = (memberId: string) => `${root}/members/${encodeURIComponent(memberId)}/fees`;

export const memberFeesApi = {
  overview: (page: number, search: string): Promise<{ data: FeeOverview }> =>
    httpClient.get(`${root}/fees`, { params: { page, search } }),
  ledger: (memberId: string, duePage: number, historyPage: number): Promise<{ data: FeeLedger }> =>
    httpClient.get(ledgerPath(memberId), { params: { duePage, historyPage } }),
  record: (memberId: string, action: MemberFeeAction, requestKey: string): Promise<{ data: { id: string } }> =>
    httpClient.post(ledgerPath(memberId), { ...action, requestKey }),
};
