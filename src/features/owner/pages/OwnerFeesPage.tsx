import { useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Drawer } from '../../../design-system/components/Drawer';
import { Button } from '../../../design-system/components/Button';
import { FeeMetric, FeePagination, MemberFeeLedger, feeAmount } from '../../../design-system/owner/MemberFeeLedger';
import { MemberRenewal } from '../../../design-system/owner/MemberOnboarding';
import { useOwnerFeeOverview } from '../hooks/useOwnerFeeOverview';
import { feeMemberFromSearch } from '../../../lib/authReturn';

export function OwnerFeesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { search: locationSearch, state } = useLocation();
  const navigate = useNavigate();
  const selected = feeMemberFromSearch(locationSearch);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const ledgerTrigger = useRef<HTMLButtonElement>(null);
  const openedFromList = useRef<string | null>(null);
  const fees = useOwnerFeeOverview(page, search);
  const closeLedger = () => {
    if (openedFromList.current && openedFromList.current === selected && state?.feeLedgerFromList === true) navigate(-1);
    else setSearchParams({}, { replace: true });
  };
  return (
    <div className="min-w-0">
      <main className="staff-page space-y-6">
        <div>
          <h1 ref={heading} tabIndex={-1} className="staff-page-heading">Member fees</h1>
          <p className="mt-1 text-sm text-staff-muted">Track dues, payments received by your gym, and membership renewals.</p>
        </div>
        <label className="block max-w-sm text-sm text-staff-muted">Search members
          <input type="search" value={search} maxLength={100} onChange={event => { setSearch(event.target.value); setPage(1); }}
            className="mt-1 block min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3 text-staff-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text" />
        </label>
        {searchParams.has('member') && !selected && <p role="alert" className="text-sm text-staff-danger">Member fee ledger unavailable.</p>}
        {fees.isPending && <p role="status" className="text-staff-muted">Loading member fees…</p>}
        {fees.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-staff-danger">{fees.error.message}</p>
            <Button type="button" variant="outline" onClick={() => void fees.refetch()}>Retry</Button>
          </div>
        )}
        {fees.data && (
          <>
            {search.trim() && <p className="text-sm text-staff-muted">Totals for matching members</p>}
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FeeMetric label="Outstanding">{feeAmount(fees.data.outstandingMinor)}</FeeMetric>
              <FeeMetric label="Overdue">{feeAmount(fees.data.overdueMinor)}</FeeMetric>
              <FeeMetric label="Renewals in 30 days">{fees.data.renewalsSoon}</FeeMetric>
            </dl>
            <h2 className="text-lg font-semibold">Member balances</h2>
            {fees.data.members.length ? (
              <ul className="divide-y divide-staff-line rounded-xl border border-staff-line">
                {fees.data.members.map(row => (
                  <li key={row.memberId}>
                    <button type="button" onClick={event => {
                      ledgerTrigger.current = event.currentTarget;
                      openedFromList.current = row.memberId.toLowerCase();
                      setSearchParams({ member: row.memberId }, { state: { feeLedgerFromList: true } });
                    }}
                      className="flex min-h-14 w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-staff-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text">
                      <span className="min-w-0 break-words">
                        <span className="block font-medium">{row.name}</span>
                        <span className="text-xs text-staff-muted"><MemberRenewal date={row.renewalOn} />{!row.renewalOn && 'No renewal date set'}</span>
                      </span>
                      <span className={row.overdueMinor ? 'text-staff-warning' : 'text-staff-muted'}>{feeAmount(row.outstandingMinor)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-staff-muted">{search.trim() ? 'No members match your search.' : 'There are no member balances yet.'}</p>}
            <FeePagination page={page} total={fees.data.total} onPage={setPage} label="Member balance pages" />
          </>
        )}
      </main>
      <Drawer isOpen={Boolean(selected)} title="Member fee ledger"
        returnFocusRef={ledgerTrigger.current?.isConnected ? ledgerTrigger : heading}
        onClose={closeLedger}>
        {selected && <MemberFeeLedger key={selected} memberId={selected} />}
      </Drawer>
    </div>
  );
}
