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
  const [dateMode, setDateMode] = useState('unchanged');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    const name = value('name');
    const email = value('email') || null;
    const phone = value('phone') || null;
    const status = value('status');
    const changes: MemberChanges = {};
    if (!member || name !== member.name) changes.name = name;
    if (!member || email !== (member.email || null)) changes.email = email;
    if (!member || phone !== (member.phone ?? null)) changes.phone = phone;
    if ((status === 'active' || status === 'inactive') && status !== member?.status) changes.status = status;
    if (dateMode === 'duration') {
      changes.membershipStartDate = value('membershipStartDate');
      changes.membershipDurationMonths = Number(value('membershipDurationMonths'));
    } else if (dateMode === 'exact') {
      changes.renewalDate = value('renewalDate') || null;
    }
    if (member && Object.keys(changes).length === 0) {
      onSaved();
      return;
    }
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
        <select name="status" className={field} defaultValue={member?.status ?? 'active'}>
          <option value="active">Active</option>
          {member?.status === 'trial' && <option value="trial">Trial</option>}
          <option value="inactive">Inactive</option>
        </select>
      </label>
      <label className="block">Membership dates
        <select className={field} value={dateMode} onChange={event => setDateMode(event.target.value)}>
          <option value="unchanged">{member ? 'Keep current renewal date' : 'Leave unknown'}</option>
          <option value="duration">Enter a start date and duration</option>
          <option value="exact">Enter an exact renewal date</option>
        </select>
      </label>
      {dateMode === 'duration' && (
        <fieldset className="space-y-3">
          <legend className="font-medium">Membership term</legend>
          <label className="block">Start date <input name="membershipStartDate" type="date" min="0001-01-01" max="9999-12-31" className={field} required /></label>
          <label className="block">Duration in months <input name="membershipDurationMonths" type="number" min="1" max="36" step="1" className={field} required /></label>
          <p className="text-staff-muted">The term ends the day before the same day of the target month, or on that month’s last day if the day does not exist.</p>
        </fieldset>
      )}
      {dateMode === 'exact' && (
        <label className="block">Renewal date
          <input type="date" name="renewalDate" className={field} defaultValue={member?.renewalDate ?? ''} />
          {member?.renewalDate && <span className="text-staff-muted">Clear this field if the date is unknown.</span>}
        </label>
      )}
      {error && <p role="alert" className="text-staff-danger">{error}</p>}
      <Button type="submit" className="min-h-11 w-full" disabled={pending}>{pending ? 'Saving…' : member ? 'Save changes' : 'Add member'}</Button>
    </form>
  );
}

const maxImportBytes = 1_048_576;

export function MemberSpreadsheetImport() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [result, setResult] = useState<MemberImportResult | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function downloadWorkbookTemplate() {
    setError(null);
    try {
      const { createMemberWorkbookTemplate } = await import('./memberWorkbook');
      const buffer = await createMemberWorkbookTemplate();
      const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'striva-members.xlsx';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setError(messageFor(failure));
    }
  }

  async function process(confirm: boolean) {
    if (!file || pending) return;
    setError(null);
    setPending(true);
    try {
      if (file.size > maxImportBytes) throw new Error('Choose a file that is 1 MiB or smaller.');
      let csv = source;
      if (!confirm) {
        if (/\.xlsx$/i.test(file.name)) {
          const { memberWorkbookToCsv } = await import('./memberWorkbook');
          csv = await memberWorkbookToCsv(await file.arrayBuffer());
        } else if (/\.csv$/i.test(file.name)) {
          csv = await file.text();
        } else {
          throw new Error('Choose an Excel .xlsx or CSV file.');
        }
      }
      if (!csv) throw new Error('Choose a spreadsheet with member rows.');
      if (new TextEncoder().encode(csv).byteLength > maxImportBytes) {
        throw new Error('The member rows exceed the import limit. Split them across smaller files.');
      }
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
      <div className="flex flex-wrap items-center gap-x-4">
        <Button type="button" variant="outline" className="min-h-11" onClick={() => void downloadWorkbookTemplate()}>Download Excel template</Button>
        <a className="inline-flex min-h-11 items-center text-staff-accent-text underline" href={csvTemplate} download="striva-members.csv">Download CSV template</a>
      </div>
      <label className="block">Member spreadsheet
        <input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className={field} disabled={pending} onChange={event => {
          setFile(event.target.files?.[0] ?? null);
          setSource(null);
          setResult(null);
          setError(null);
          setConfirmed(false);
        }} />
      </label>
      <p className="text-staff-muted">Up to 2,000 rows and 1 MiB. Use the first worksheet in Excel. Keep phone numbers as text and use YYYY-MM-DD for renewal dates.</p>
      {error && <p role="alert" className="text-staff-danger">{error}</p>}
      {!result && <Button type="button" className="min-h-11" disabled={!file || pending} onClick={() => void process(false)}>Preview import</Button>}
      {pending && <p role="status">Processing spreadsheet…</p>}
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
