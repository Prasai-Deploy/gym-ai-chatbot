import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { platformApi, type GymSetup } from '../../api/platformApi';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../design-system/components/Button';
import { GymSetupForm, type GymSetupMode } from '../../design-system/platform/GymSetupForm';
import { StaffSignOut } from '../owner/components/StaffSignOut';
import { switchGym } from '../../lib/gymWorkspace';

const pageSize = 20;

export function PlatformAdminPage() {
  const { user } = useAuth();
  return user ? <PlatformGymDirectory key={user.id} userId={user.id} /> : null;
}

function PlatformGymDirectory({ userId }: { userId: string }) {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ search: '', page: 1 });
  const [setup, setSetup] = useState<GymSetupMode | null>(null);
  const [notice, setNotice] = useState<{ message: string; gymId: string } | null>(null);
  const scope = ['platform', 'gyms', userId] as const;
  const gyms = useQuery({
    queryKey: [...scope, filters],
    queryFn: async () => (await platformApi.listGyms(filters.page, filters.search)).data,
    retry: false,
  });

  function searchGyms(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters({ search: search.trim(), page: 1 });
  }

  async function save(input: GymSetup) {
    if (!setup) return;
    if (setup.kind === 'create') {
      const { data } = await platformApi.createGym(input);
      setNotice({ gymId: data.id, message: data.created ? 'Gym created.' : 'Gym was already set up.' });
      setSearch(input.slug.trim().toLowerCase());
      setFilters({ page: 1, search: input.slug.trim().toLowerCase() });
    } else {
      const { data } = await platformApi.assignOwner(setup.gym.id, input.ownerId);
      setNotice({ gymId: data.id, message: 'Owner assigned.' });
    }
    setSetup(null);
    await client.invalidateQueries({ queryKey: scope });
  }

  const status = (gyms.error as { status?: number } | null)?.status;
  const directory = gyms.data;
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-6 text-slate-100 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Platform administration</h1>
          <StaffSignOut />
        </header>
        {gyms.isPending && <p role="status" className="text-slate-400">Loading gyms…</p>}
        {gyms.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-rose-300">{status === 403 ? 'Platform administrator access is required.' : 'Unable to load the gym directory.'}</p>
            {status !== 403 && <Button type="button" variant="outline" onClick={() => void gyms.refetch()}>Retry</Button>}
          </div>
        )}
        {!gyms.isError && directory && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <form aria-label="Find gyms" onSubmit={searchGyms} className="flex min-w-0 flex-wrap gap-2 sm:flex-1">
                <label className="min-w-0 flex-1 text-sm">Gym name or slug
                  <input type="search" maxLength={100} value={search}
                    onChange={event => setSearch(event.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900 px-3" />
                </label>
                <Button type="submit" variant="outline" className="self-end">Search</Button>
              </form>
              <Button type="button" onClick={() => { setNotice(null); setSetup({ kind: 'create' }); }}>New gym</Button>
            </div>
            {setup && <GymSetupForm key={setup.kind === 'create' ? 'create' : setup.gym.id}
              mode={setup} save={save} onCancel={() => setSetup(null)} />}
            {notice && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-900 p-3">
                <p role="status" className="text-sm text-emerald-300">{notice.message}</p>
                <Button type="button" variant="outline" onClick={() => switchGym(notice.gymId)}>Open updated gym</Button>
              </div>
            )}
            <section aria-label="Gym directory" className="space-y-2">
              <p className="text-sm text-slate-400">{directory.total} {directory.total === 1 ? 'gym' : 'gyms'}</p>
              {directory.items.length === 0 ? <p className="text-slate-300">No gyms on this page.</p> : (
                <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900">
                  {directory.items.map(gym => (
                    <li key={gym.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-center">
                      <div className="min-w-0">
                        <h2 className="break-words font-semibold">{gym.name}</h2>
                        <p className="break-words text-xs text-slate-400">{gym.slug}</p>
                      </div>
                      <div className="text-sm">
                        <p className="capitalize">{gym.status}</p>
                        <p className="text-xs text-slate-400">{gym.ownerId ? 'Owner assigned' : 'No owner assigned'}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {!gym.ownerId && <Button type="button" variant="outline" aria-label={'Assign owner to ' + gym.name}
                          onClick={() => { setNotice(null); setSetup({ kind: 'owner', gym }); }}>Assign owner</Button>}
                        <Button type="button" variant="outline" aria-label={'Open gym ' + gym.name} onClick={() => switchGym(gym.id)}>Open gym</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {(directory.total > pageSize || filters.page > 1) && (
                <nav aria-label="Gym directory pages" className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="outline" disabled={filters.page === 1}
                    onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</Button>
                  <span className="text-sm text-slate-400">Page {filters.page}</span>
                  <Button type="button" variant="outline" disabled={filters.page * pageSize >= directory.total || filters.page === 10000}
                    onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</Button>
                </nav>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
