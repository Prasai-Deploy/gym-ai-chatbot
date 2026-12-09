import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { organizationApi, type MemberDetailView } from '../../api/organizationApi';
import { Button } from '../components/Button';

export function MemberAutomaticRenewal({ member }: { member: MemberDetailView }) {
  const queryClient = useQueryClient();
  const heading = useId();
  const key = ['owner', 'member', member.id, 'automatic-renewal'] as const;
  const query = useQuery({ queryKey: key, queryFn: async () => (await organizationApi.getMemberRenewalRule(member.id)).data, retry: false });
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const save = useMutation({
    mutationFn: (months: number | null) => organizationApi.setMemberRenewalRule(member.id, months),
    onSuccess: ({ data }) => {
      queryClient.setQueryData(key, data);
      setNotice(data.durationMonths === null ? 'Automatic renewal turned off.' : 'Automatic renewal saved.');
      setEditing(false);
    },
  });

  if (query.isSuccess && !query.data.available) return null;
  const rule = query.data;
  const canEnable = member.status === 'active' && Boolean(member.renewalDate);
  const duration = rule?.durationMonths ?? null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('renewalMonths');
    setNotice('');
    save.mutate(Number(value));
  }

  return (
    <section aria-labelledby={heading} className="space-y-2 rounded-xl border border-staff-line bg-staff-subtle p-4 text-sm">
      <h3 id={heading} className="font-semibold">Automatic renewal</h3>
      {query.isPending && <p role="status" className="text-staff-muted">Loading renewal settings…</p>}
      {query.isError && (
        <>
          <p role="alert" className="text-staff-danger">Unable to load renewal settings.</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>Retry</Button>
        </>
      )}
      {rule && (
        <>
          <p className="text-staff-muted">{duration === null ? 'Off' : `Extends by ${duration} ${duration === 1 ? 'month' : 'months'} when the term expires.`}</p>
          {duration !== null && !canEnable && <p className="text-staff-warning">Paused until the member is active and has a renewal date.</p>}
          {duration === null && !canEnable && <p className="text-staff-muted">Set an active membership and a current renewal date to enable this feature.</p>}
          {rule.lastRenewal && <p className="text-staff-muted">Last automatic extension moved the date from {rule.lastRenewal.previousDate} to {rule.lastRenewal.renewedThrough}.</p>}
          {editing ? (
            <form onSubmit={submit} className="space-y-2">
              <label className="block">Months per renewal
                <input type="number" name="renewalMonths" min={1} max={36} step={1} defaultValue={duration ?? 1}
                  required disabled={save.isPending}
                  className="mt-1 min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text" />
              </label>
              <p className="text-staff-muted">This extends the membership date without charging a fee.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" isLoading={save.isPending}>Save automatic renewal</Button>
                <Button type="button" variant="outline" disabled={save.isPending} onClick={() => { save.reset(); setEditing(false); }}>Cancel</Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {canEnable && <Button type="button" variant="outline" disabled={save.isPending} onClick={() => {
                setNotice('');
                save.reset();
                setEditing(true);
              }}>{duration === null ? 'Enable automatic renewal' : 'Change duration'}</Button>}
              {duration !== null && <Button type="button" variant="outline" isLoading={save.isPending} onClick={() => {
                setNotice('');
                save.mutate(null);
              }}>Turn off automatic renewal</Button>}
            </div>
          )}
          {save.isError && <p role="alert" className="text-staff-danger">{save.error.message}</p>}
          {notice && <p role="status" className="text-staff-positive">{notice}</p>}
        </>
      )}
    </section>
  );
}
