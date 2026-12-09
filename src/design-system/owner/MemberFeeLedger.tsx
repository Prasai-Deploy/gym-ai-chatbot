import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { memberFeesApi, type FeeDue, type FeeEntry, type FeeMethod, type MemberFeeAction } from '../../api/memberFeesApi';
import { useOwnerMemberDetail } from '../../features/owner/hooks/useOwnerMembers';
import { Button } from '../components/Button';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const feeAmount = (minor: number) => money.format(minor / 100);
const methods: Record<FeeMethod, string> = { cash: 'Cash', upi: 'UPI', bank_transfer: 'Bank transfer' };
const events: Record<FeeEntry['kind'], string> = { due: 'Due added', payment: 'Payment recorded', correction: 'Payment corrected', void: 'Entry voided' };
const field = 'mt-1 block w-full rounded-lg border border-staff-line bg-staff-surface px-3 py-2.5 text-staff-text focus-visible:outline focus-visible:outline-staff-accent-text';

type FeeForm = { kind: 'due' } | { kind: 'payment'; due: FeeDue }
  | { kind: 'correction'; entry: FeeEntry } | { kind: 'void'; targetId: string };

function todayInIndia() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

function parseRupees(text: string) {
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(text)) throw new Error('Enter an amount in rupees with up to two decimal places.');
  const [rupees, paise = ''] = text.split('.');
  const amount = Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
  if (amount < 1) throw new Error('Enter an amount greater than zero.');
  return amount;
}

function buildAction(form: FeeForm, data: FormData): MemberFeeAction {
  const value = (key: string) => String(data.get(key) ?? '').trim();
  if (form.kind === 'void') return { kind: 'void', targetId: form.targetId, reason: value('reason') };
  const amountMinor = parseRupees(value('amount'));
  if (form.kind === 'due') return { kind: 'due', amountMinor, dueOn: value('dueOn'), label: value('label') };
  const payment = {
    amountMinor, method: value('method') as FeeMethod, receivedOn: value('receivedOn'),
    reference: value('reference') || undefined,
  };
  if (form.kind === 'payment') return { kind: 'payment', dueId: form.due.id, ...payment };
  return { kind: 'correction', targetId: form.entry.id, reason: value('reason'), ...payment };
}

function FeeEntryForm({ form, memberId, onClose }: { form: FeeForm; memberId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const formElement = useRef<HTMLFormElement>(null);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = todayInIndia();
  const received = form.kind === 'payment' || form.kind === 'correction';
  const previous = form.kind === 'correction' ? form.entry : null;
  const defaultAmount = form.kind === 'payment' ? form.due.openMinor : previous?.amountMinor;
  const heading = form.kind === 'due' ? 'Add due' : form.kind === 'payment' ? 'Record payment'
    : form.kind === 'correction' ? 'Correct payment' : 'Void entry';
  useEffect(() => {
    const form = formElement.current;
    form?.scrollIntoView({ block: 'nearest' });
    form?.querySelector<HTMLElement>('input, textarea')?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const action = buildAction(form, new FormData(event.currentTarget));
      const payload = JSON.stringify(action);
      if (attempt.current?.payload !== payload) attempt.current = { payload, key: crypto.randomUUID() };
      await memberFeesApi.record(memberId, action, attempt.current.key);
      await queryClient.invalidateQueries({ queryKey: ['owner', 'fees'] });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form ref={formElement} aria-label={heading} onSubmit={submit} className="space-y-3 rounded-xl border border-staff-line bg-staff-surface p-4 text-sm">
      <h3 className="font-semibold text-staff-text">{heading}</h3>
      {form.kind === 'due' && <label className="block">Due description
        <input name="label" required maxLength={120} className={field} placeholder="December membership" />
      </label>}
      {form.kind !== 'void' && <label className="block">Amount in rupees
        <input name="amount" required inputMode="decimal" className={field} defaultValue={defaultAmount == null ? '' : (defaultAmount / 100).toFixed(2)} maxLength={9} />
      </label>}
      {form.kind === 'due' && <label className="block">Due date
        <input type="date" name="dueOn" required defaultValue={today} className={field} />
      </label>}
      {received && (
        <>
          <label className="block">Date received
            <input type="date" name="receivedOn" max={today} defaultValue={previous?.date ?? today} required className={field} />
          </label>
          <label className="block">Payment method
            <select name="method" defaultValue={previous?.method ?? 'cash'} className={field}>
              {Object.entries(methods).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label className="block">Reference (optional)
            <input name="reference" maxLength={80} defaultValue={previous?.reference ?? ''} className={field} />
          </label>
        </>
      )}
      {(form.kind === 'correction' || form.kind === 'void') && <label className="block">Reason
        <textarea name="reason" required maxLength={250} rows={2} className={field} />
      </label>}
      {error && <p role="alert" className="text-staff-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : heading}</Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}

export function FeePagination({ page, total, onPage, label, disabled = false }: {
  page: number; total: number; onPage: (page: number) => void; label: string; disabled?: boolean;
}) {
  if (total <= 20 && page === 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <Button variant="outline" type="button" onClick={() => onPage(page - 1)} disabled={disabled || page === 1}>Previous</Button>
      <span className="text-sm text-staff-muted">Page {page} of {Math.max(1, Math.ceil(total / 20))}</span>
      <Button variant="outline" type="button" onClick={() => onPage(page + 1)} disabled={disabled || page * 20 >= total}>Next</Button>
    </nav>
  );
}

export function FeeMetric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-staff-line bg-staff-surface px-4 py-3">
      <dt className="text-sm text-staff-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-lg font-semibold text-staff-text">{children}</dd>
    </div>
  );
}

export function MemberFeeLedger({ memberId }: { memberId: string }) {
  const [duePage, setDuePage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [form, setForm] = useState<FeeForm | null>(null);
  const ledger = useQuery({
    queryKey: ['owner', 'fees', 'ledger', memberId, duePage, historyPage],
    queryFn: async () => (await memberFeesApi.ledger(memberId, duePage, historyPage)).data,
    refetchOnMount: 'always',
    retry: (attempt, error) => ![401, 403, 404].includes((error as { status?: number }).status ?? 0) && attempt < 2,
  });
  const verifiedLedger = ledger.isSuccess && ledger.isFetchedAfterMount;
  const member = useOwnerMemberDetail(verifiedLedger ? memberId : null);
  const ledgerStatus = (ledger.error as { status?: number } | null)?.status;
  const memberStatus = (member.error as { status?: number } | null)?.status;
  if ([ledgerStatus, memberStatus].some(status => status === 401 || status === 403 || status === 404)) {
    return <p role="alert" className="text-staff-danger">Member fee ledger unavailable.</p>;
  }
  if (ledger.isError || member.isError) return <div className="space-y-3">
    <p role="alert" className="text-staff-danger">Unable to load the member fee ledger.</p>
    <Button variant="outline" type="button" onClick={() => void (ledger.isError ? ledger.refetch() : member.refetch())}>
      Retry
    </Button>
  </div>;
  if (!verifiedLedger || member.isPending) return <p role="status" className="text-staff-muted">Loading fee ledger…</p>;
  if (member.data?.role !== 'Member') return <p role="alert" className="text-staff-danger">Member fee ledger unavailable.</p>;
  const data = ledger.data;
  const closeForm = () => setForm(null);
  return (
    <div className="space-y-5 text-staff-text">
      <h3 className="break-words font-semibold">{member.data.name}</h3>
      <dl className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        <FeeMetric label="Outstanding">{feeAmount(data.outstandingMinor)}</FeeMetric>
        <FeeMetric label="Received">{feeAmount(data.paidMinor)}</FeeMetric>
      </dl>
      {!form && <Button type="button" onClick={() => setForm({ kind: 'due' })}>Add due</Button>}
      {form && <FeeEntryForm form={form} memberId={memberId} onClose={closeForm} />}
      <section aria-labelledby="member-fee-dues" className="space-y-2">
        <h3 id="member-fee-dues" className="font-semibold text-staff-text">Dues</h3>
        {!data.dues.length && <p className="text-sm text-staff-muted">No dues recorded.</p>}
        <ul className="space-y-2">
          {data.dues.map(due => (
            <li key={due.id} className="space-y-2 rounded-lg border border-staff-line p-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2"><strong className="break-words">{due.label}</strong><span>{feeAmount(due.amountMinor)}</span></div>
              <p className="text-staff-muted">Due {due.dueOn} · {due.voided ? 'Voided' : due.openMinor ? feeAmount(due.openMinor) + ' outstanding' : 'Paid'}</p>
              {!form && due.openMinor > 0 && (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => setForm({ kind: 'payment', due })}>Record payment</Button>
                  {due.paidMinor === 0 && <Button type="button" variant="outline" onClick={() => setForm({ kind: 'void', targetId: due.id })}>Void due</Button>}
                </div>
              )}
            </li>
          ))}
        </ul>
        <FeePagination page={duePage} onPage={setDuePage} total={data.dueCount} label="Dues pages" disabled={form !== null} />
      </section>
      <section aria-labelledby="member-fee-history" className="space-y-2">
        <h3 id="member-fee-history" className="font-semibold text-staff-text">Fee history</h3>
        {!data.history.length && <p className="text-sm text-staff-muted">No fee entries recorded.</p>}
        <ul className="space-y-2">
          {data.history.map(entry => {
            const isPayment = entry.kind === 'payment' || entry.kind === 'correction';
            return (
              <li key={entry.id} className="space-y-1 rounded-lg border border-staff-line p-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>{events[entry.kind]}{entry.replaced ? ' · Superseded' : ''}</strong>
                  {entry.amountMinor !== null && <span>{feeAmount(entry.amountMinor)}</span>}
                </div>
                <p className="break-words text-staff-muted">{entry.label}{entry.method && ' · ' + methods[entry.method]}{entry.date && ' · ' + entry.date}</p>
                <p className="break-words text-staff-muted">By {entry.actorName || entry.actorId} · {new Date(entry.recordedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
                {entry.reference && <p className="break-words">Reference {entry.reference}</p>}
                {entry.reason && <p className="break-words">Reason {entry.reason}</p>}
                {!form && !entry.replaced && isPayment && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button type="button" variant="outline" onClick={() => setForm({ kind: 'correction', entry })}>Correct</Button>
                    <Button type="button" variant="outline" onClick={() => setForm({ kind: 'void', targetId: entry.id })}>Void payment</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <FeePagination page={historyPage} onPage={setHistoryPage} total={data.historyCount} label="Fee history pages" disabled={form !== null} />
      </section>
    </div>
  );
}
