import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../../context/AuthContext';
import { httpClient } from '../../../api/httpClient';
import { rememberVerifiedGym, requestedGym } from '../../../lib/gymWorkspace';

type StaffRole = 'Organization Owner' | 'Platform Super Admin';

export type StaffWorkspace = {
  userId: string;
  role: StaffRole;
  organizationId: string | null;
  gyms: Array<{ id: string; name: string; role: StaffRole }>;
};

export function useOwnerAccess() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['staff', 'workspace', user?.id],
    enabled: Boolean(user?.id),
    retry: false,
    queryFn: async ({ signal }) => {
      if (!user) throw new Error('Sign in to open a gym workspace.');
      const selector = requestedGym(user.id);
      const response = await httpClient.get<unknown, { data: StaffWorkspace }>('/identity/workspace', {
        signal, params: selector ? { organization_id: selector } : undefined,
      });
      const workspace = response.data;
      if (workspace.userId !== user.id || !['Organization Owner', 'Platform Super Admin'].includes(workspace.role)
        || (selector && workspace.organizationId !== selector)) {
        throw new Error('The gym workspace could not be verified.');
      }
      if (signal.aborted) throw new Error('Workspace verification was cancelled.');
      rememberVerifiedGym(user.id, workspace.organizationId);
      return workspace;
    },
  });
}
