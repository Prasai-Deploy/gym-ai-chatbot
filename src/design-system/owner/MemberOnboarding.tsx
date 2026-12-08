import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { organizationApi, type MemberChanges, type MemberDetailView, type MemberImportResult } from '../../api/organizationApi';
import { Button } from '../components/Button';

const field = 'mt-1 block w-full rounded-lg border border-staff-line bg-staff-surface px-3 py-2.5 text-sm text-staff-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text';
const csvTemplate = 'data:text/csv;charset=utf-8,name%2Cemail%2Cphone%2Cstatus%2Crenewal_date%0D%0A';
const messageFor = (error: unknown) => error instanceof Error ? error.message : 'The request failed. Try again.';

export function MemberOnboardingForm({ member, onSaved }: { member?: MemberDetailView; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    const changes: MemberChanges = {
      name: value('name'), email: value('email') || null, phone: value('phone') || null,
      status: value('status') === 'inactive' ? 'inactive' : 'active', renewalDate: value('renewalDate') || null,
    };
    setError(null);
    setPending(true);
    try {
      await organizationApi.saveMember(changes, member?.id);
      await queryClient.invalidateQueries({ queryKey: ['owner'] });
      onSaved();
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 text-sm text-staff-text">
      <label className="block">Name <input name="name" className={field} required maxLength={120} defaultValue={member?.name} /></label>
      <label className="block">Email <input type="email" name="email" className={field} maxLength={254} defaultValue={member?.email} /></label>
      <label className="block">Phone <input type="tel" name="phone" className={field} maxLength={24} defaultValue={member?.phone ?? ''} /></label>
      <label className="block">Membership status
        <select name="status" className={field} defaultValue={member?.status === 'inactive' ? 'inactive' : 'active'}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </label>
      <label className="block">Renewal date <input type="date" name="renewalDate" className={field} defaultValue={member?.renewalDate ?? ''} /></label>
      {error && <p role="alert" className="text-staff-danger">{error}</p>}
      <Button type="submit" className="min-h-11 w-full" disabled={pending}>{pending ? 'Saving…' : member ? 'Save changes' : 'Add member'}</Button>
    </form>
  );
}

export function MemberCsvImport() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [result, setResult] = useState<MemberImportResult | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function process(confirm: boolean) {
    if (!file) return;
    setError(null);
    setPending(true);
    try {
      if (file.size > 1_048_576) throw new Error('CSV must be 1 MiB or smaller.');
      const csv = confirm ? source : await file.text();
      if (!csv) throw new Error('Choose a CSV with member rows.');
      const result = await organizationApi.importMembers(csv, confirm);
      setSource(csv);
      setResult(result.data);
      setConfirmed(confirm);
      if (confirm) await queryClient.invalidateQueries({ queryKey: ['owner'] });
    } catch (failure) {
      setError(messageFor(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4 text-sm text-staff-text">
      <a className="text-staff-accent-text underline" href={csvTemplate} download="striva-members.csv">Download CSV template</a>
      <label className="block">Member CSV
        <input type="file" accept=".csv,text/csv" className={field} disabled={pending} onChange={event => {
          setFile(event.target.files?.[0] ?? null);
          setSource(null);
          setResult(null);
          setError(null);
          setConfirmed(false);
        }} />
      </label>
      <p className="text-staff-muted">Up to 2,000 rows and 1 MiB. Use YYYY-MM-DD for renewal dates.</p>
      {error && <p role="alert" className="text-staff-danger">{error}</p>}
      {!result && <Button type="button" className="min-h-11" disabled={!file || pending} onClick={() => void process(false)}>Preview import</Button>}
      {pending && <p role="status">Processing CSV…</p>}
      {result && (
        <>
          <p role="status">{confirmed ? result.created + ' added' : result.ready + ' ready'} · {result.duplicates} duplicates · {result.invalid} invalid</p>
          <ul aria-label="Import results by row" className="max-h-64 divide-y divide-staff-line overflow-auto rounded-lg border border-staff-line">
            {result.rows.map(row => (
              <li key={row.rowNumber} className="break-words px-3 py-2">
                Row {row.rowNumber} · {row.name ? row.name + ' · ' : ''}{row.status}{row.reason ? ' · ' + row.reason : ''}
              </li>
            ))}
          </ul>
          {!confirmed && result.ready > 0 && (
            <Button type="button" className="min-h-11" disabled={pending} onClick={() => void process(true)}>
              Import {result.ready} {result.ready === 1 ? 'member' : 'members'}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

export function MemberRenewal({ date }: { date?: string | null }) {
  if (!date) return null;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  const today = ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
  const overdue = date < today;
  return <span className={overdue ? 'text-staff-warning' : 'text-staff-muted'}>{overdue ? 'Overdue · ' : 'Renews · '}<time dateTime={date}>{date}</time></span>;
}
