import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { memberFeesApi } from '../../../api/memberFeesApi';
import { Drawer } from '../../../design-system/components/Drawer';
import { Button } from '../../../design-system/components/Button';
import { FeeMetric, FeePagination, MemberFeeLedger, feeAmount } from '../../../design-system/owner/MemberFeeLedger';
import { MemberRenewal } from '../../../design-system/owner/MemberOnboarding';
import { OwnerHeader } from '../components/OwnerHeader';
import { OwnerNav } from '../components/OwnerNav';
import { useOwnerMemberDetail } from '../hooks/useOwnerMembers';
import { useOwnerOverview } from '../hooks/useOwnerOverview';

export function OwnerFeesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selected = searchParams.get('member');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data: overview } = useOwnerOverview();
  const { data: member } = useOwnerMemberDetail(selected);
  const fees = useQuery({
    queryKey: ['owner', 'fees', 'overview', page, search],
    queryFn: async () => (await memberFeesApi.overview(page, search.trim())).data,
  });
  return (
    <div className="min-h-screen bg-[#050608] text-white">
      <OwnerHeader organizationName={overview?.organization?.name ?? ''} totalLocations={overview?.locations?.length} />
      <OwnerNav />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold">Member fees</h1>
          <p className="mt-1 text-sm text-slate-400">Track dues, payments received by your gym, and membership renewals.</p>
        </div>
        <label className="block max-w-sm text-sm text-slate-300">Search members
          <input type="search" value={search} maxLength={100} onChange={event => { setSearch(event.target.value); setPage(1); }}
            className="mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400" />
        </label>
        {fees.isPending && <p role="status" className="text-slate-300">Loading member fees…</p>}
        {fees.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-rose-300">{fees.error.message}</p>
            <Button type="button" variant="outline" onClick={() => void fees.refetch()}>Retry</Button>
          </div>
        )}
        {fees.data && (
          <>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FeeMetric label="Outstanding">{feeAmount(fees.data.outstandingMinor)}</FeeMetric>
              <FeeMetric label="Overdue">{feeAmount(fees.data.overdueMinor)}</FeeMetric>
              <FeeMetric label="Renewals in 30 days">{fees.data.renewalsSoon}</FeeMetric>
            </dl>
            <h2 className="text-lg font-semibold">Member balances</h2>
            {fees.data.members.length ? (
              <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800">
                {fees.data.members.map(row => (
                  <li key={row.memberId}>
                    <button type="button" onClick={() => setSearchParams({ member: row.memberId })}
                      className="flex min-h-14 w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400">
                      <span className="min-w-0 break-words">
                        <span className="block font-medium">{row.name}</span>
                        <span className="text-xs text-slate-400"><MemberRenewal date={row.renewalOn} />{!row.renewalOn && 'No renewal date set'}</span>
                      </span>
                      <span className={row.overdueMinor ? 'text-amber-300' : 'text-slate-300'}>{feeAmount(row.outstandingMinor)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-slate-400">No members found.</p>}
            <FeePagination page={page} total={fees.data.total} onPage={setPage} label="Member balance pages" />
          </>
        )}
      </main>
      <Drawer isOpen={Boolean(selected)} title={member ? member.name + ' · Fees' : 'Member fee ledger'}
        onClose={() => setSearchParams({})}>
        {selected && <MemberFeeLedger key={selected} memberId={selected} />}
      </Drawer>
    </div>
  );
}
