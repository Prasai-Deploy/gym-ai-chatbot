import { httpClient } from './httpClient';

export interface GymStaffMember {
  user_id: string;
  role: 'Organization Owner' | 'Trainer';
  status: string;
  profiles: { full_name: string | null; email: string | null } | null;
}

interface StaffAccess {
  staff: GymStaffMember[];
  invitations: { id: string; email: string; expires_at: string }[];
}

const staffPath = '/organizations/current/staff';

export const organizationStaffApi = {
  directory: () => httpClient.get<unknown, { data: StaffAccess }>(staffPath + '/access'),
  invite: (email: string) => httpClient.post<unknown, { data: { token: string } }>(staffPath + '/invitations', { email }),
  accept: (token: string) => httpClient.post<unknown, { data: { organizationId: string } }>('/organizations/invitations/accept-trainer', { token }),
  revoke: (userId: string) => httpClient.post<unknown, { data: { endedAssignments: number } }>(
    staffPath + '/' + encodeURIComponent(userId) + '/revoke-access'),
};
