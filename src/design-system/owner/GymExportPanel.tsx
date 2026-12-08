import { useState, type FormEvent } from 'react';
import { analyticsApi, type GymExportDataset } from '../../api/analyticsApi';
import { Button } from '../components/Button';

const datasets: Record<GymExportDataset, string> = {
  members: 'Member directory',
  attendance: 'Attendance',
  'trainer-assignments': 'Active trainer assignments',
  fees: 'Member fee history',
};
const field = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400';

function indiaDate(daysAgo: number) {
  const local = new Date(Date.now() + 19_800_000 - daysAgo * 86_400_000);
  return local.toISOString().slice(0, 10);
}

export function GymExportPanel() {
  const [dataset, setDataset] = useState<GymExportDataset>('members');
  const [from, setFrom] = useState(() => indiaDate(29));
  const [to, setTo] = useState(() => indiaDate(0));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dated = dataset === 'attendance' || dataset === 'fees';

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const file = await analyticsApi.exportGymRecords(dataset, dated ? { from, to } : undefined);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `striva-${dataset}.csv`;
      document.body.appendChild(link);
      try { link.click(); } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not download the CSV.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="gym-exports" className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <h2 id="gym-exports" className="font-semibold text-white">Export gym records</h2>
      <form onSubmit={download} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="min-w-0 flex-1 text-sm text-slate-300">Records
          <select className={field} value={dataset} disabled={pending} onChange={event => setDataset(event.target.value as GymExportDataset)}>
            {Object.entries(datasets).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {dated && (
          <>
            <label className="text-sm text-slate-300">From
              <input className={field} type="date" required max={to} value={from} disabled={pending} onChange={event => setFrom(event.target.value)} />
            </label>
            <label className="text-sm text-slate-300">To
              <input className={field} type="date" required min={from} value={to} disabled={pending} onChange={event => setTo(event.target.value)} />
            </label>
          </>
        )}
        <Button type="submit" className="min-h-11" disabled={pending}>{pending ? 'Preparing CSV…' : 'Download CSV'}</Button>
      </form>
      {dated && <p className="text-xs text-slate-400">Select up to 90 days using India calendar dates.</p>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </section>
  );
}
