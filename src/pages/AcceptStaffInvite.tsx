import { useLayoutEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { organizationStaffApi } from '../api/organizationStaffApi';
import { Button } from '../design-system/components/Button';
import { useAuth } from '../context/AuthContext';
import { switchGym } from '../lib/gymWorkspace';
import { StaffSignOut } from '../features/owner/components/StaffSignOut';

const inviteStorage = 'striva:staff-invite';

export function AcceptStaffInvite() {
  const { user, loading } = useAuth();
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  useLayoutEffect(() => {
    const incoming = hash.slice(1);
    if (incoming) {
      if (/^[a-f0-9]{64}$/.test(incoming)) {
        setToken(incoming);
        sessionStorage.setItem(inviteStorage, incoming);
      } else {
        setToken('');
        sessionStorage.removeItem(inviteStorage);
      }
      navigate(pathname, { replace: true });
    } else setToken(sessionStorage.getItem(inviteStorage) || '');
  }, [hash, navigate, pathname]);

  async function accept() {
    setPending(true);
    setError('');
    try {
      const { data } = await organizationStaffApi.accept(token);
      sessionStorage.removeItem(inviteStorage);
      switchGym(data.organizationId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to accept the invitation.');
    } finally { setPending(false); }
  }

  return (
    <main className="staff-auth grid place-items-center bg-staff-canvas p-4">
      <section aria-labelledby="accept-invite-heading" className="grid w-full max-w-md gap-4 rounded-xl border border-staff-line bg-staff-surface p-6">
        <h1 id="accept-invite-heading" className="staff-page-heading">Trainer invitation</h1>
        {loading ? <p role="status">Checking sign-in…</p> : !token ? <p role="alert">Open the invitation link from your gym owner.</p>
          : !user ? <Link className="owner-action-link" to="/login" state={{ from: { pathname } }}>Sign in to accept</Link>
          : <>
            <p className="break-words text-sm text-staff-muted">Signed in as {user.email}.</p>
            <Button type="button" isLoading={pending} onClick={() => void accept()}>Accept invitation</Button>
            {error && <p role="alert" className="text-sm text-staff-danger">{error}</p>}
            {!pending && <StaffSignOut />}
          </>}
      </section>
    </main>
  );
}
