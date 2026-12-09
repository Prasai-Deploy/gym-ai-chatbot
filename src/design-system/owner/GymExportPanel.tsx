import { useState, type FormEvent } from 'react';
import { analyticsApi, type GymExportDataset, type GymExportFormat } from '../../api/analyticsApi';
import { Button } from '../components/Button';

const datasets: Record<GymExportDataset, string> = {
  all: 'All available records',
  members: 'Member directory',
  attendance: 'Attendance',
  'trainer-assignments': 'Active trainer assignments',
  fees: 'Member fee history',
};
const field = 'mt-1 block min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3 text-staff-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text';

function indiaDate(daysAgo: number) {
  const local = new Date(Date.now() + 19_800_000 - daysAgo * 86_400_000);
  return local.toISOString().slice(0, 10);
}

export function GymExportPanel() {
  const [dataset, setDataset] = useState<GymExportDataset>('members');
  const [format, setFormat] = useState<GymExportFormat>('csv');
  const [from, setFrom] = useState(() => indiaDate(29));
  const [to, setTo] = useState(() => indiaDate(0));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dated = dataset === 'attendance' || dataset === 'fees' || dataset === 'all';
  const downloadFormat = dataset === 'all' ? 'xlsx' : format;

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const file = await analyticsApi.exportGymRecords(dataset, { format: downloadFormat, ...(dated ? { from, to } : {}) });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `striva-${dataset}.${downloadFormat}`;
      document.body.appendChild(link);
      try { link.click(); } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not download gym records.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="gym-exports" className="space-y-3 rounded-xl border border-staff-line bg-staff-subtle p-4">
      <h2 id="gym-exports" className="font-semibold text-staff-text">Export gym records</h2>
      <form onSubmit={download} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="min-w-0 flex-1 text-sm text-staff-muted">Records
          <select className={field} value={dataset} disabled={pending} onChange={event => setDataset(event.target.value as GymExportDataset)}>
            {Object.entries(datasets).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm text-staff-muted">File format
          <select className={field} value={downloadFormat} disabled={pending || dataset === 'all'} onChange={event => setFormat(event.target.value as GymExportFormat)}>
            <option value="csv">CSV</option>
            <option value="xlsx">Excel workbook (.xlsx)</option>
          </select>
        </label>
        {dated && (
          <>
            <label className="text-sm text-staff-muted">From
              <input className={field} type="date" required max={to} value={from} disabled={pending} onChange={event => setFrom(event.target.value)} />
            </label>
            <label className="text-sm text-staff-muted">To
              <input className={field} type="date" required min={from} value={to} disabled={pending} onChange={event => setTo(event.target.value)} />
            </label>
          </>
        )}
        <Button type="submit" className="min-h-11" disabled={pending}>{pending ? 'Preparing download…' : downloadFormat === 'xlsx' ? 'Download Excel' : 'Download CSV'}</Button>
      </form>
      {dated && <p className="text-xs text-staff-muted">
        {dataset === 'all' ? 'The workbook includes the member directory, active trainer assignments, and attendance and fee history for the selected dates. ' : ''}
        Select up to 90 days using India calendar dates.
      </p>}
      {error && <p role="alert" className="text-sm text-staff-danger">{error}</p>}
    </section>
  );
}
