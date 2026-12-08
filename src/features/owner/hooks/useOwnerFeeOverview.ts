import { useQuery } from '@tanstack/react-query';
import { memberFeesApi } from '../../../api/memberFeesApi';

export function useOwnerFeeOverview(page = 1, search = '') {
  const query = search.trim();
  return useQuery({
    queryKey: ['owner', 'fees', 'overview', page, query],
    queryFn: async () => (await memberFeesApi.overview(page, query)).data,
  });
}
