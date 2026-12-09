import { useState } from 'react';
import { Button } from '../design-system/components/Button';

export function MemberCallback() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [unavailable, setUnavailable] = useState(() => !/^[A-Za-z0-9_-]{43}$/.test(token));
  const [error, setError] = useState(false);

  async function requestCallback() {
    if (pending || sent || unavailable) return;
    setPending(true);
    setError(false);
    try {
      const response = await fetch('/api/v1/member-callbacks/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (response.status === 404) setUnavailable(true);
      else if (response.status === 204) {
        setSent(true);
        window.history.replaceState(window.history.state, '', '/member-callback');
      } else setError(true);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="staff-auth grid place-items-center bg-staff-canvas px-4 py-8">
      <section aria-labelledby="callback-title" className="w-full max-w-md space-y-4 rounded-2xl border border-staff-line bg-staff-surface p-5 sm:p-8">
        <h1 id="callback-title" className="staff-page-heading">Request a callback</h1>
        {sent ? <p role="status">Your gym received your request.</p> : unavailable
          ? <p role="status">This link is unavailable. Ask your gym for a new link.</p>
          : <>
            <p className="text-staff-muted">Your gym will receive your request and can reach you using the contact information already on your profile.</p>
            {error && <p role="alert" className="text-staff-danger">Unable to send your request. Try again.</p>}
            <Button type="button" isLoading={pending} onClick={() => void requestCallback()}>{error ? 'Retry request' : 'Request callback'}</Button>
          </>}
      </section>
    </main>
  );
}
