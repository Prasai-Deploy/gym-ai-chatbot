import { httpClient } from './httpClient';

export type MemberPlanKind = 'workout' | 'diet';

export interface MemberPlanDraft {
  title: string;
  instructions: string;
  expectedRevision: number;
}

export interface MemberPlan {
  kind: MemberPlanKind;
  title: string;
  instructions: string;
  revision: number;
  updatedAt: string;
}

const planPath = (memberId: string) => '/organizations/current/members/' + encodeURIComponent(memberId) + '/plans';

export const memberPlansApi = {
  list: (memberId: string): Promise<{ data: MemberPlan[] }> => httpClient.get(planPath(memberId)),
  save: (memberId: string, kind: MemberPlanKind, draft: MemberPlanDraft): Promise<{ data: MemberPlan }> =>
    httpClient.put(planPath(memberId) + '/' + kind, draft),
};
