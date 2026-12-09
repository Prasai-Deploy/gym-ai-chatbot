import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { memberCommunicationsApi, type MemberEmailDraft, type MemberEmailStatus } from '../../api/memberCommunicationsApi';
import { Button } from '../components/Button';

const delivery: Record<MemberEmailStatus, string> = {
  pending: 'Awaiting confirmation', accepted: 'Accepted for delivery', delivered: 'Delivered', bounced: 'Bounced',
  delayed: 'Delivery delayed', failed: 'Failed', complained: 'Reported as spam', suppressed: 'Suppressed',
};
const field = 'mt-1 block w-full rounded-lg border border-staff-line bg-staff-surface px-3 py-2 text-staff-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text';

export function MemberEmailPanel({ memberId, recipient }: { memberId: string; recipient: string }) {
  const heading = useId();
  const key = ['owner', 'member', memberId, 'emails'] as const;
  const client = useQueryClient();
  const query = useQuery({ queryKey: key, queryFn: () => memberCommunicationsApi.emails(memberId), retry: false });
  const [composing, setComposing] = useState(false);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState<MemberEmailDraft | null>(null);
  const [notice, setNotice] = useState('');
  const send = useMutation({
    mutationFn: (draft: MemberEmailDraft) => memberCommunicationsApi.sendEmail(memberId, draft),
    onSuccess: result => {
      setAttempt(null);
      setNotice(delivery[result.status]);
      if (result.status !== 'failed') {
        setComposing(false);
        setSubject('');
        setMessage('');
      }
    },
    onError: (error: Error & { status?: number }) => {
      if (error.status && error.status < 500) setAttempt(null);
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  if (query.data?.available === false || (query.isPending && !query.data)) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (send.isPending || !recipient) return;
    const draft = attempt ?? { requestId: crypto.randomUUID(), expectedEmail: recipient, subject, text: message };
    setNotice('');
    setAttempt(draft);
    send.mutate(draft);
  }

  return (
    <section className="space-y-3 rounded-xl border border-staff-line bg-staff-subtle p-4 text-sm" aria-labelledby={heading}>
      <div className="flex flex-wrap justify-between gap-2">
        <h3 id={heading} className="font-semibold">Member email</h3>
        <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh history</Button>
      </div>
      {query.isError && <p role="alert" className="text-staff-danger">Unable to load email history.</p>}
      {query.data?.available && !composing && recipient &&
        <Button type="button" variant="outline" onClick={() => { setNotice(''); setComposing(true); }}>Compose email</Button>}
      {query.data?.available && !recipient && <p className="text-staff-muted">Add a valid email address to send this member a message.</p>}
      {composing && (
        <form onSubmit={submit} className="space-y-2">
          <p className="break-all text-staff-muted">To {recipient}</p>
          <label className="block">Subject
            <input name="subject" className={field} value={subject} onChange={event => setSubject(event.target.value)} maxLength={160} required readOnly={Boolean(attempt)} />
          </label>
          <label className="block">Message
            <textarea name="message" className={field} value={message} onChange={event => setMessage(event.target.value)} rows={5}
              maxLength={4000} required readOnly={Boolean(attempt)} />
          </label>
          {attempt && send.isError && <p className="text-staff-muted">Keep this draft to retry the same message safely.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={send.isPending}>{attempt && send.isError ? 'Retry same email' : 'Send email'}</Button>
            <Button type="button" variant="outline" disabled={send.isPending || Boolean(attempt)} onClick={() => { send.reset(); setComposing(false); }}>Close draft</Button>
          </div>
        </form>
      )}
      {send.isError && <p role="alert" className="text-staff-danger">{send.error.message}</p>}
      {notice && <p role="status" className={notice === 'Failed' ? 'text-staff-danger' : 'text-staff-positive'}>{notice}</p>}
      {query.data?.messages.length === 0 && <p className="text-staff-muted">No emails sent from STRIVA yet.</p>}
      {query.data?.messages.length ? (
        <ul className="divide-y divide-staff-line" aria-label="Recent emails">
          {query.data.messages.map(entry => (
            <li key={entry.id} className="min-w-0 break-words py-2">
              <p className="font-medium">{entry.subject}</p>
              <p className="text-staff-muted">{delivery[entry.status]} · <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time></p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
