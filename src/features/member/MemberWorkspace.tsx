import { useState, type ReactNode } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { memberPortalApi } from '../../api/memberPortalApi';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../design-system/components/Button';
import { Card } from '../../design-system/components/Card';
import { PageLoader } from '../../components/PageLoader';

const tabs = ['Membership', 'Fees', 'Attendance', 'Plans'] as const;
type Tab = typeof tabs[number];
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (minor: number) => currency.format(minor / 100);
const date = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

function LoadError({ retry }: { retry: () => void }) {
  return <div className="space-y-2">
    <p role="alert" className="text-sm text-staff-danger">Could not load these records. Check with your gym if the problem continues.</p>
    <Button type="button" variant="outline" onClick={retry}>Retry</Button>
  </div>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <Card><section aria-label={title} className="space-y-3">
    <h2 className="owner-panel-heading">{title}</h2>
    {children}
  </section></Card>;
}

function PageControls({ page, onChange, hasMore, label }: { page: number; onChange: (page: number) => void; hasMore: boolean; label: string }) {
  if (page === 1 && !hasMore) return null;
  return <nav className="flex flex-wrap items-center gap-2 pt-2" aria-label={label}>
    <Button type="button" variant="outline" disabled={page === 1} onClick={() => onChange(page - 1)}>Previous</Button>
    <span className="text-sm">Page {page}</span>
    <Button type="button" variant="outline" disabled={!hasMore} onClick={() => onChange(page + 1)}>Next</Button>
  </nav>;
}

type GymProps = { gym: string; scope: readonly string[] };

function Fees({ gym, scope }: GymProps) {
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const fees = useQuery({ queryKey: [...scope, 'fees', page, historyPage], retry: false,
    queryFn: async ({ signal }) => (await memberPortalApi.fees(gym, page, historyPage, signal)).data });
  if (fees.isPending) return <p role="status">Loading fees…</p>;
  if (fees.isError) return <LoadError retry={() => void fees.refetch()} />;
  return <div className="grid gap-4 lg:grid-cols-2">
    <Panel title="Dues">
      <p className="text-lg font-semibold">{money(fees.data.outstandingMinor)} outstanding</p>
      <p className="text-sm text-staff-muted">{money(fees.data.paidMinor)} paid</p>
      {fees.data.dues.length ? <ul className="divide-y divide-staff-line">
        {fees.data.dues.map(due => <li key={due.id} className="flex flex-wrap justify-between gap-2 py-3">
          <div className="min-w-0 break-words"><p className="font-medium">{due.label}</p><p className="text-sm text-staff-muted">Due {date(due.dueOn)}</p></div>
          <p>{due.voided ? 'Voided' : money(due.openMinor) + ' remaining'}</p>
        </li>)}
      </ul> : <p className="text-sm text-staff-muted">No dues recorded.</p>}
      <PageControls label="Dues pages" page={page} onChange={setPage} hasMore={fees.data.dueCount > page * 20} />
    </Panel>
    <Panel title="Payment history">
      {fees.data.history.length ? <ul className="divide-y divide-staff-line">
        {fees.data.history.map(entry => <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-3">
          <div className="min-w-0 break-words">
            <p className="font-medium capitalize">{entry.label || entry.kind}</p>
            <p className="text-sm text-staff-muted">
              {date(entry.date)} · {entry.kind.replaceAll('_', ' ')}{entry.method && ' · ' + entry.method.replaceAll('_', ' ')}
              {entry.replaced && ' · updated'}
            </p>
          </div>
          <p>{money(entry.amountMinor)}</p>
        </li>)}
      </ul> : <p className="text-sm text-staff-muted">No fee activity recorded.</p>}
      <PageControls label="Payment history pages" page={historyPage} onChange={setHistoryPage} hasMore={fees.data.historyCount > historyPage * 20} />
    </Panel>
  </div>;
}

function Attendance({ gym, scope, timezone }: GymProps & { timezone: string }) {
  const [page, setPage] = useState(1);
  const visits = useQuery({ queryKey: [...scope, 'attendance', page], retry: false,
    queryFn: async ({ signal }) => (await memberPortalApi.attendance(gym, page, signal)).data });
  const formatVisit = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
  return <Panel title="Attendance">
    {visits.isPending && <p role="status">Loading attendance…</p>}
    {visits.isError && <LoadError retry={() => void visits.refetch()} />}
    {!visits.isError && visits.data && (
      <>
        {visits.data.visits.length ? <ul className="divide-y divide-staff-line">
          {visits.data.visits.map(visit => <li key={visit.id} className="grid gap-1 py-3 sm:grid-cols-2">
            <p>Check-in <time dateTime={visit.checkInAt}>{formatVisit(visit.checkInAt)}</time></p>
            <p className="text-staff-muted">{visit.checkOutAt
              ? <>Check-out <time dateTime={visit.checkOutAt}>{formatVisit(visit.checkOutAt)}</time></>
              : 'Checked in'}</p>
          </li>)}
        </ul> : <p className="text-sm text-staff-muted">No visits recorded.</p>}
        <PageControls label="Attendance pages" page={page} onChange={setPage} hasMore={visits.data.hasMore} />
      </>
    )}
  </Panel>;
}

function Plans({ gym, scope }: GymProps) {
  const plans = useQuery({ queryKey: [...scope, 'plans'], retry: false,
    queryFn: async ({ signal }) => (await memberPortalApi.plans(gym, signal)).data });
  if (plans.isPending) return <p role="status">Loading plans…</p>;
  if (plans.isError) return <LoadError retry={() => void plans.refetch()} />;
  return <div className="grid gap-4 lg:grid-cols-2">
    {(['workout', 'diet'] as const).map(kind => {
      const plan = plans.data.find(item => item.kind === kind);
      return <Panel key={kind} title={kind === 'workout' ? 'Workout plan' : 'Diet plan'}>
        {plan ? <><h3 className="font-semibold break-words">{plan.title}</h3>
          <p className="whitespace-pre-wrap break-words">{plan.instructions}</p></> : <p className="text-sm text-staff-muted">No plan assigned.</p>}
      </Panel>;
    })}
  </div>;
}

function GymRecords({ gym, scope }: GymProps) {
  const [tab, setTab] = useState<Tab>('Membership');
  const summary = useQuery({ queryKey: [...scope, 'summary'], retry: false,
    queryFn: async ({ signal }) => (await memberPortalApi.summary(gym, signal)).data });
  if (summary.isPending) return <p role="status">Loading membership…</p>;
  if (summary.isError) return <LoadError retry={() => void summary.refetch()} />;

  return <>
    <nav aria-label="Member records" className="flex flex-wrap gap-2">
      {tabs.map(item => <Button type="button" key={item} variant={tab === item ? 'primary' : 'outline'}
        aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</Button>)}
    </nav>
    {tab === 'Membership' && <Panel title="Membership">
      <dl className="grid gap-4 sm:grid-cols-3">
        <div><dt className="text-sm text-staff-muted">Name</dt><dd className="font-semibold break-words">{summary.data.memberName}</dd></div>
        <div><dt className="text-sm text-staff-muted">Status</dt><dd className="font-semibold capitalize">{summary.data.status}</dd></div>
        <div><dt className="text-sm text-staff-muted">Valid through</dt><dd className="font-semibold">{summary.data.expiresOn ? date(summary.data.expiresOn) : 'No date on file'}</dd></div>
      </dl>
    </Panel>}
    {tab === 'Fees' && <Fees gym={gym} scope={scope} />}
    {tab === 'Attendance' && <Attendance gym={gym} scope={scope} timezone={summary.data.timezone} />}
    {tab === 'Plans' && <Plans gym={gym} scope={scope} />}
  </>;
}

export function MemberWorkspace() {
  const { user, loading, logout } = useAuth();
  const [params, setParams] = useSearchParams();
  const [signOutError, setSignOutError] = useState(false);
  const gyms = useQuery({ queryKey: ['member-portal', user?.id, 'gyms'], enabled: !!user, retry: false,
    queryFn: async ({ signal }) => (await memberPortalApi.gyms(signal)).data });
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/member/login" replace />;
  const gym = gyms.data?.find(item => item.id === params.get('gym')) ?? gyms.data?.[0];

  return <main className="mx-auto min-h-screen max-w-5xl space-y-5 px-4 py-6 text-staff-text sm:px-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="owner-brand"><span aria-hidden="true">S</span> STRIVA</p>
        <h1 className="staff-page-heading mt-4">{gym?.name ?? 'My gym'}</h1></div>
      <Button type="button" variant="outline" onClick={() => void logout('/member/login').catch(() => setSignOutError(true))}>Sign out</Button>
    </header>
    {signOutError && <p role="alert" className="text-staff-danger">Unable to sign out. Try again.</p>}
    {gyms.isPending && <p role="status">Loading your gyms…</p>}
    {gyms.isError && <LoadError retry={() => void gyms.refetch()} />}
    {!gyms.isError && (gyms.data?.length ?? 0) > 1 && (
      <label className="flex flex-wrap items-center gap-3 text-sm">
        Choose gym
        <select value={gym?.id} className="min-h-11 max-w-full rounded-lg border border-staff-line bg-staff-surface px-3"
          onChange={event => setParams({ gym: event.target.value })}>
          {gyms.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
    )}
    {!gyms.isError && gym && <GymRecords key={user.id + gym.id} gym={gym.id} scope={['member-portal', user.id, gym.id]} />}
    {gyms.isSuccess && !gym && <p>Enter the member ID and code from your gym to see your records.</p>}
    <Link to="/member/activate" className="inline-flex min-h-11 items-center text-sm text-staff-accent-text underline">Activate a membership</Link>
  </main>;
}
