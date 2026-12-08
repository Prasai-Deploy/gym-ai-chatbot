import React, { useState } from 'react';
import { RefreshCw, AlertCircle, BarChart3, TrendingUp, ShieldAlert } from 'lucide-react';
import { useOwnerAnalytics } from '../hooks/useOwnerAnalytics';
import { TimeWindow } from '../../../api/analyticsApi';
import { AnalyticsTimeWindowSelector } from '../components/analytics/AnalyticsTimeWindowSelector';
import { MemberAnalyticsCard } from '../components/analytics/MemberAnalyticsCard';
import { AttendanceAnalyticsCard } from '../components/analytics/AttendanceAnalyticsCard';
import { TrainerAnalyticsCard } from '../components/analytics/TrainerAnalyticsCard';
import { RetentionAnalyticsCard } from '../components/analytics/RetentionAnalyticsCard';
import { GymExportPanel } from '../../../design-system/owner/GymExportPanel';

export const OwnerAnalyticsPage: React.FC = () => {
  const [window, setWindow] = useState<TimeWindow>('30d');

  // Load analytics telemetry
  const {
    data: analyticsData,
    isLoading: isAnalyticsLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useOwnerAnalytics(window);

  const periodText = analyticsData?.period
    ? `${analyticsData.period.from} to ${analyticsData.period.to} (${analyticsData.period.days} days)`
    : undefined;

  return (
    <div className="min-w-0">

      {/* 3. Main Analytics Content */}
      <main className="staff-page space-y-6">
        {/* Page Title & Refresh Control */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="staff-page-heading">
              Gym Analytics & Trends
            </h1>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="min-h-[44px] px-4 py-2 bg-staff-surface hover:bg-staff-subtle border border-staff-line text-staff-muted text-xs font-semibold rounded-xl transition-colors flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-staff-accent-text cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-staff-accent-text' : ''}`} />
              <span>{isFetching ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        <GymExportPanel />

        {/* Bounded Time Window Selector */}
        <AnalyticsTimeWindowSelector
          selectedWindow={window}
          onChange={setWindow}
          periodText={periodText}
          disabled={isFetching}
        />

        {/* Error State */}
        {isError && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-staff-danger/10 border border-staff-danger/25 text-staff-danger flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <div>
                <span className="text-xs font-bold block">
                  Failed to load gym analytics
                </span>
                <span className="text-xs text-staff-danger block">
                  {(error as any)?.message ||
                    'Database query error or unauthorized organization tenant context.'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-staff-danger/10 hover:bg-staff-danger/10 text-staff-text text-xs font-bold transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State Skeleton */}
        {isAnalyticsLoading && (
          <div className="space-y-6 motion-safe:animate-pulse" role="status" aria-label="Loading gym analytics">
            <div className="h-44 bg-staff-subtle rounded-2xl border border-staff-line" />
            <div className="h-64 bg-staff-subtle rounded-2xl border border-staff-line" />
            <div className="h-64 bg-staff-subtle rounded-2xl border border-staff-line" />
          </div>
        )}

        {/* Loaded Analytics Telemetry */}
        {!isAnalyticsLoading && !isError && analyticsData && (
          <div className="space-y-7">
            {/* 1. Member Growth & Acquisition */}
            <MemberAnalyticsCard data={analyticsData.members} />

            {/* 2. Facility Attendance & Peak Floor Traffic */}
            <AttendanceAnalyticsCard data={analyticsData.attendance} />

            {/* 3. Retention & Return Rate */}
            <RetentionAnalyticsCard data={analyticsData.retention} />

            {/* 4. Trainer Workload & Client Assignments */}
            <TrainerAnalyticsCard data={analyticsData.trainers} />

          </div>
        )}
      </main>
    </div>
  );
};
