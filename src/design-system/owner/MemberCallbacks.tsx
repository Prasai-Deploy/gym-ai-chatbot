import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { memberCommunicationsApi } from '../../api/memberCommunicationsApi';
import { Button } from '../components/Button';

const key = ['owner', 'callbacks'] as const;

function useCallbackQueue() {
  return useQuery({
    queryKey: key, queryFn: memberCommunicationsApi.callbacks, retry: false, staleTime: 30_000,
  });
}

export function MemberCallbackLink({ memberId }: { memberId: string }) {
  const queue = useCallbackQueue();
  const [link, setLink] = useState<{ url: string; expiry: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  if (queue.data?.available !== true) return null;

  async function createLink() {
    setPending(true);
    setError('');
    setNotice('');
    try {
      const { token, expiresAt } = await memberCommunicationsApi.callbackLink(memberId);
      const url = new URL('/member-callback', window.location.origin);
      url.hash = token;
      setLink({ url: url.href, expiry: expiresAt });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to create a callback link.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2 text-sm">
      {!link && <Button type="button" variant="outline" isLoading={pending} onClick={() => void createLink()}>Create callback link</Button>}
      {link && (
        <>
          <label className="block text-staff-muted">Private callback link
            <input readOnly value={link.url} onFocus={event => event.currentTarget.select()}
              className="mt-1 min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3 text-staff-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text" />
          </label>
          <p className="text-staff-muted">Share privately with this member before {new Date(link.expiry).toLocaleDateString()}.</p>
          <Button type="button" variant="outline" onClick={async () => {
            try { await navigator.clipboard.writeText(link.url); setNotice('Callback link copied.'); }
            catch { setNotice('Select and copy the callback link from the field.'); }
          }}>Copy callback link</Button>
        </>
      )}
      {error && <p role="alert" className="text-staff-danger">{error}</p>}
      {notice && <p role="status" className="text-staff-positive">{notice}</p>}
    </div>
  );
}

export function MemberCallbackQueue({ onOpenMember }: { onOpenMember: (id: string, trigger: HTMLElement) => void }) {
  const heading = useId();
  const query = useCallbackQueue();
  const client = useQueryClient();
  const resolve = useMutation({
    mutationFn: memberCommunicationsApi.resolveCallback,
    onSuccess: async () => { await client.invalidateQueries({ queryKey: key }); },
  });
  if (query.data?.available === false) return null;
  return (
    <section aria-labelledby={heading} className="space-y-2 rounded-xl border border-staff-line bg-staff-subtle p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className="font-semibold">Callback requests</h2>
        <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh requests</Button>
      </div>
      {query.isPending && <p role="status" className="text-staff-muted">Loading callback requests…</p>}
      {query.isError && <p role="alert" className="text-staff-danger">Unable to load callback requests.</p>}
      {query.data?.requests.length === 0 && <p className="text-staff-muted">No open callback requests.</p>}
      {query.data?.requests.length ? <ul className="divide-y divide-staff-line">
        {query.data.requests.map(item => (
          <li key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 break-words">
              <button type="button" className="min-h-11 text-left font-medium text-staff-accent-text underline focus-visible:outline focus-visible:outline-2"
                onClick={event => onOpenMember(item.memberId, event.currentTarget)}>{item.memberName}</button>
              <p className="text-staff-muted"><time dateTime={item.requestedAt}>{new Date(item.requestedAt).toLocaleString()}</time></p>
            </div>
            <Button type="button" variant="outline" disabled={resolve.isPending} onClick={() => resolve.mutate(item.id)}>Mark handled</Button>
          </li>
        ))}
      </ul> : null}
      {query.data?.requests.length === 25 && <p className="text-staff-muted">Showing the oldest 25 open requests.</p>}
      {resolve.isError && <p role="alert" className="text-staff-danger">{resolve.error.message}</p>}
    </section>
  );
}
