import { useQuery } from '@tanstack/react-query';
import { analyticsApi, TimeWindow, OwnerAnalyticsOverviewResponse } from '../../../api/analyticsApi';

const analyticsStaleTime = 60_000;

function retryAnalytics(failureCount: number, error: Error) {
  const { status } = error as Error & { status?: number };
  return status !== 401 && status !== 403 && failureCount < 2;
}

export function useOwnerAnalytics(window: TimeWindow = '30d') {
  return useQuery<OwnerAnalyticsOverviewResponse>({
    queryKey: ['owner', 'analytics', window],
    queryFn: async () => {
      const data = await analyticsApi.getOverview({ window });
      return data;
    },
    staleTime: analyticsStaleTime,
    retry: retryAnalytics,
  });
}

export function useDashboardAnalytics(from: string, to: string) {
  const members = useQuery({
    queryKey: ['owner', 'analytics', 'members', from, to],
    queryFn: () => analyticsApi.getMembers({ from, to }),
    staleTime: analyticsStaleTime,
    retry: retryAnalytics,
  });
  const attendance = useQuery({
    queryKey: ['owner', 'analytics', 'attendance', from, to],
    queryFn: () => analyticsApi.getAttendance({ from, to }),
    staleTime: analyticsStaleTime,
    retry: retryAnalytics,
  });
  return { members, attendance };
}
