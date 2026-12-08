import { Link } from 'react-router-dom';
import { Card } from '../../../design-system/components/Card';
import { StatCard } from '../../../design-system/components/StatCard';
import { Button } from '../../../design-system/components/Button';
import { LoadingSkeleton } from '../../../design-system/components/LoadingSkeleton';
import { Badge } from '../../../design-system/components/Badge';
import { feeAmount } from '../../../design-system/owner/MemberFeeLedger';
import { useOwnerOverview } from '../hooks/useOwnerOverview';
import { useDashboardAnalytics } from '../hooks/useOwnerAnalytics';
import { useTodayAttendance } from '../hooks/useOwnerAttendance';
import { useOwnerFeeOverview } from '../hooks/useOwnerFeeOverview';
import { OwnerAttentionSection } from '../components/OwnerAttentionSection';
import { OwnerQuickActions } from '../components/OwnerQuickActions';
import { OwnerMetricsSection } from '../components/OwnerMetricsSection';
import type { ReactNode } from 'react';
import type { AttendanceAnalyticsData } from '../../../api/analyticsApi';
import type { TodayAttendanceItem } from '../../../api/attendanceApi';

const count = new Intl.NumberFormat();
const utcDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
const dayOfMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });

type ReadState = {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => unknown;
};

function DashboardRead({ read, label, children, hasCachedData = Boolean(children) }: {
  read: ReadState;
  label: string;
  children?: ReactNode;
  hasCachedData?: boolean;
}) {
  if (read.isPending) {
    return <div role="status" aria-label={`Loading ${label}`}><LoadingSkeleton className="h-6" /></div>;
  }

  return (
    <>
      {children}
      {read.isError && (
        <div className="owner-read-error">
          <p className="owner-error text-sm" role="alert">
            {hasCachedData ? `Unable to refresh ${label}. Showing the last loaded data.` : `Unable to load ${label}.`}
          </p>
          <Button type="button" variant="outline" size="sm" aria-label={`Retry ${label}`}
            disabled={read.isFetching} onClick={() => void read.refetch()}>Retry</Button>
        </div>
      )}
    </>
  );
}

function DashboardMetric({ title, value, description, read }: {
  title: string;
  value?: string;
  description: string;
  read: ReadState;
}) {
  return (
    <StatCard title={title} value={value ?? '—'} description={description}
      feedback={read.isPending || read.isError
        ? <DashboardRead read={read} label={title.toLowerCase()} hasCachedData={value !== undefined} />
        : undefined} />
  );
}

function AttendanceChart({ data, from, to }: { data: AttendanceAnalyticsData; from: string; to: string }) {
  const { trendSeries, totalVisits } = data;
  const maximum = Math.max(0, ...trendSeries.map(day => day.visits));
  const step = Math.max(1, Math.ceil(maximum / 4));
  const ceiling = step * 4;
  return (
    <figure className="mt-3">
      <figcaption className="owner-chart-caption">
        <span>{utcDate.formatRange(new Date(from), new Date(to))}</span>
        <strong>{count.format(totalVisits)} check-ins</strong>
      </figcaption>
      {maximum === 0 ? <p className="owner-empty-panel">No attendance recorded in this period.</p> : (
        <>
          <div className="owner-chart" aria-hidden="true">
            <div className="owner-chart-axis">{[4, 3, 2, 1, 0].map(tick => <span key={tick}>{count.format(tick * step)}</span>)}</div>
            <div className="owner-chart-plot">
              {trendSeries.map(day => (
                <div className="owner-chart-day" key={day.date} title={`${utcDate.format(new Date(day.date))}: ${day.visits} check-ins`}>
                  <span className="owner-chart-bar" style={{ height: `${day.visits / ceiling * 100}%` }}>
                    <span>{count.format(day.visits)}</span>
                  </span>
                  <span className="owner-chart-date">{dayOfMonth.format(new Date(day.date))}</span>
                </div>
              ))}
            </div>
          </div>
          <ul className="sr-only" aria-label="Daily check-in totals">
            {trendSeries.map(day => <li key={day.date}>{utcDate.format(new Date(day.date))}: {count.format(day.visits)} check-ins</li>)}
          </ul>
        </>
      )}
    </figure>
  );
}

function activityTime(activity: TodayAttendanceItem) {
  return activity.checkOutTime ?? activity.checkInTime;
}

function RecentActivity({ visits }: { visits: TodayAttendanceItem[] }) {
  const recent = [...visits].sort((first, second) => Date.parse(activityTime(second)) - Date.parse(activityTime(first))).slice(0, 4);
  return (
    <>
      {recent.length ? (
        <ul className="owner-activity-list" aria-label="Recent attendance activity">
          <li className="owner-activity-row owner-activity-labels" aria-hidden="true">
            <span>Member</span><span>Activity</span><span>Time</span>
          </li>
          {recent.map(visit => (
            <li key={visit.id} className="owner-activity-row">
              <span className="owner-activity-person">
                <span className="owner-initials" aria-hidden="true">{visit.name.trim().split(/\s+/, 2).map(part => part[0]).join('').toUpperCase()}</span>
                <span className="font-semibold break-words">{visit.name}</span>
              </span>
              <span>{visit.checkOutTime ? 'Checked out' : 'Checked in'}</span>
              <time className="owner-muted tabular-nums" dateTime={activityTime(visit)}>{time.format(new Date(activityTime(visit)))}</time>
            </li>
          ))}
        </ul>
      ) : <p className="owner-empty-panel">No attendance recorded today.</p>}
      <Link className="owner-action-link mt-3" to="/owner/attendance">View attendance</Link>
    </>
  );
}

export function OwnerDashboardPage() {
  const date = new Date();
  const to = date.toISOString().slice(0, 10);
  const from = new Date(date.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);
  const overview = useOwnerOverview();
  const { members: membershipQuery, attendance: attendanceChartQuery } = useDashboardAnalytics(from, to);
  const attendance = useTodayAttendance();
  const fees = useOwnerFeeOverview();
  const membership = membershipQuery.data;
  const attendanceChart = attendanceChartQuery.data;
  const balances = fees.data?.members.filter(member => member.outstandingMinor > 0).slice(0, 2);
  const membershipTotal = membership ? membership.statusDistribution.active + membership.statusDistribution.inactive : 0;

  return (
    <main className="owner-overview">
      <div>
        <h1 className="owner-page-heading">Overview</h1>
        <p className="owner-muted mt-1 text-sm"><time dateTime={to}>{utcDate.format(date)}</time></p>
      </div>
      <section className="owner-dashboard-metrics" aria-label="Gym metrics">
        <DashboardMetric title="Total members" value={overview.data ? count.format(overview.data.metrics.totalMembers) : undefined}
          description="Gym member records" read={overview} />
        <DashboardMetric title="Active memberships" value={membership ? count.format(membership.activeMembers) : undefined}
          description="Current active members" read={membershipQuery} />
        <DashboardMetric title="Today’s attendance" value={attendance.data ? count.format(attendance.data.totalCheckInsToday) : undefined}
          description="Check-ins recorded" read={attendance} />
        <DashboardMetric title="Pending payments" value={fees.data ? feeAmount(fees.data.outstandingMinor) : undefined}
          description="Outstanding member fees" read={fees} />
      </section>

      <div className="owner-dashboard-panels">
        <Card className="owner-attendance-panel">
          <section aria-labelledby="owner-attendance-overview">
            <h2 id="owner-attendance-overview" className="owner-panel-heading">Attendance overview</h2>
            <p className="owner-muted text-xs">Daily gym check-ins</p>
            <DashboardRead read={attendanceChartQuery} label="attendance history">
              {attendanceChart && <AttendanceChart data={attendanceChart} from={from} to={to} />}
            </DashboardRead>
          </section>
        </Card>
        <OwnerQuickActions />
        <Card className="owner-recent-activity">
          <section aria-labelledby="owner-recent-activity">
            <h2 id="owner-recent-activity" className="owner-panel-heading">Recent member activity</h2>
            <p className="owner-muted text-xs">Today’s front desk visits · UTC</p>
            <DashboardRead read={attendance} label="recent member activity">
              {attendance.data && <RecentActivity visits={attendance.data.recentActivity} />}
            </DashboardRead>
          </section>
        </Card>
        <Card className="owner-membership-panel">
          <section aria-labelledby="owner-membership-status">
            <h2 id="owner-membership-status" className="owner-panel-heading">Membership status</h2>
            <DashboardRead read={membershipQuery} label="membership status">
              {membership && (
                <>
                  <p className="owner-muted text-xs">{count.format(membershipTotal)} member records</p>
                  <div className="owner-membership-track" aria-hidden="true">
                    <span style={{ width: `${membershipTotal ? membership.statusDistribution.active / membershipTotal * 100 : 0}%` }} />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span>{count.format(membership.statusDistribution.active)} active</span>
                    <span>{count.format(membership.statusDistribution.inactive)} inactive</span>
                  </div>
                </>
              )}
            </DashboardRead>
          </section>
        </Card>
        <Card className="owner-fees-panel">
          <section aria-labelledby="owner-fee-overview">
            <h2 id="owner-fee-overview" className="owner-panel-heading">Pending payment overview</h2>
            <p className="owner-muted text-xs">Manually recorded member fees</p>
            <DashboardRead read={fees} label="payment overview">
              {fees.data && (
                <>
                  <div className="owner-fee-summary">
                    <strong className="text-xl tabular-nums">{feeAmount(fees.data.outstandingMinor)}</strong>
                    <Badge variant={fees.data.overdueMinor > 0 ? 'warning' : 'neutral'}>{feeAmount(fees.data.overdueMinor)} overdue</Badge>
                  </div>
                  {balances?.length ? <ul className="owner-fee-list" aria-label="Members with outstanding balances">
                    {balances.map(member => (
                      <li key={member.memberId}>
                        <Link to={`/owner/fees?member=${encodeURIComponent(member.memberId)}`} className="owner-fee-row">
                          <span className="min-w-0 break-words">
                            <span className="block font-semibold">{member.name}</span>
                            {member.overdueMinor > 0 && <span className="owner-muted text-xs">{feeAmount(member.overdueMinor)} overdue</span>}
                          </span>
                          <span className="text-right tabular-nums">{feeAmount(member.outstandingMinor)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul> : <p className="owner-empty-panel">{fees.data.outstandingMinor === 0
                    ? 'No outstanding member fees.' : 'No member balances on this page.'}</p>}
                </>
              )}
            </DashboardRead>
            <Link className="owner-action-link mt-3" to="/owner/fees">View fees</Link>
          </section>
        </Card>
      </div>

      {overview.data && (
        <div className="grid gap-4">
          {overview.data.attentionItems.length > 0 && <OwnerAttentionSection items={overview.data.attentionItems} />}
          <OwnerMetricsSection locations={overview.data.locations} staff={overview.data.staff} />
        </div>
      )}
    </main>
  );
}
