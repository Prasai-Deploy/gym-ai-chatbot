import React from 'react';
import { Users, UserPlus, TrendingUp, UserMinus, ShieldCheck } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { MemberAnalyticsData } from '../../../../api/analyticsApi';

interface Props {
  data?: MemberAnalyticsData;
}

export const MemberAnalyticsCard: React.FC<Props> = ({ data }) => {
  if (!data || !data.hasData || data.totalMembers === 0) {
    return (
      <div className="bg-staff-surface p-6 rounded-2xl border border-staff-line flex flex-col justify-between">
        <div className="flex items-center justify-between pb-4 border-b border-staff-line">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-staff-info/10 text-staff-info">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-staff-text">Member Growth & Retention</h2>
              <p className="text-xs text-staff-muted">Roster acquisition and active status</p>
            </div>
          </div>
        </div>
        <div className="py-12 text-center text-staff-muted text-xs">
          <p className="font-semibold text-staff-muted">Not enough member history to show a trend.</p>
          <p className="text-[11px] text-staff-muted mt-1">
            New members added to the organization roster will automatically establish telemetry.
          </p>
        </div>
      </div>
    );
  }

  const {
    totalMembers,
    activeMembers,
    inactiveMembers,
    newMembers,
    growth,
    trendSeries,
  } = data;

  const isGrowthPositive = growth.change >= 0;

  return (
    <section
      aria-labelledby="member-analytics-heading"
      className="bg-staff-surface p-5 sm:p-6 rounded-2xl border border-staff-line space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-staff-line">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-staff-info/10 text-staff-info border border-staff-info/25">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 id="member-analytics-heading" className="text-base font-bold text-staff-text tracking-tight">
              Member Growth & Distribution
            </h2>
            <p className="text-xs text-staff-muted">Authoritative roster statistics from organization records</p>
          </div>
        </div>

        {/* Growth Badge */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span
            className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1.5 ${
              isGrowthPositive
                ? 'bg-staff-positive/10 text-staff-positive border-staff-positive/25'
                : 'bg-staff-danger/10 text-staff-danger border-staff-danger/25'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{growth.comparisonText}</span>
          </span>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
            Total Members
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-text font-mono">{totalMembers}</span>
            <span className="text-xs text-staff-muted">registered</span>
          </div>
        </div>

        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-staff-positive" />
            <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
              Active Members
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-positive font-mono">{activeMembers}</span>
            <span className="text-[11px] text-staff-muted font-mono">
              ({totalMembers > 0 ? Math.round((activeMembers / totalMembers) * 100) : 0}%)
            </span>
          </div>
        </div>

        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <div className="flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-staff-info" />
            <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
              New in Window
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-info font-mono">+{newMembers}</span>
            <span className="text-[11px] text-staff-muted">joined</span>
          </div>
        </div>

        <div className="bg-staff-surface p-4 rounded-xl border border-staff-line">
          <div className="flex items-center gap-1.5">
            <UserMinus className="w-3.5 h-3.5 text-staff-warning" />
            <span className="text-[11px] font-semibold text-staff-muted uppercase tracking-wider block">
              Inactive Members
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-staff-warning font-mono">{inactiveMembers}</span>
            <span className="text-[11px] text-staff-muted">
              inactive
            </span>
          </div>
        </div>
      </div>

      {/* Chart Visual: Real Recharts AreaChart */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-staff-muted px-1">
          <span className="font-semibold text-staff-muted">Cumulative Member Growth Trajectory</span>
          <span className="text-[11px] font-mono text-staff-muted">Real database timestamps</span>
        </div>

        <div className="h-60 w-full bg-staff-surface p-3 rounded-xl border border-staff-line">
          {trendSeries.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="memberGrowthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--owner-strong-lime)" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="var(--owner-strong-lime)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  stroke="var(--owner-workflow-muted)"
                  fontSize={10}
                  tickLine={false}
                  tickFormatter={(val: string) => val.slice(5)} // MM-DD
                />
                <YAxis
                  stroke="var(--owner-workflow-muted)"
                  fontSize={10}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--owner-surface)',
                    borderColor: 'var(--owner-border)',
                    borderRadius: '8px',
                    fontSize: '11px',
                    color: 'var(--owner-text)',
                  }}
                  labelStyle={{ color: 'var(--owner-workflow-muted)', fontWeight: 'bold' }}
                  itemStyle={{ color: 'var(--owner-text)' }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeMembers"
                  name="Total Members"
                  stroke="var(--owner-strong-lime)"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#memberGrowthGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-staff-muted">
              Not enough data points to plot curve
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
