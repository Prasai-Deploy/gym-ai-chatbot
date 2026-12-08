import { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';

export function StaffSignOut() {
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      await logout();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" disabled={pending} onClick={signOut} className="owner-sign-out min-h-11 whitespace-nowrap rounded-lg border border-staff-line px-3 text-sm text-staff-text hover:bg-staff-subtle disabled:opacity-50">
        {pending ? 'Signing out…' : 'Sign out'}
      </button>
      {failed && <p role="alert" className="owner-sign-out-error text-sm text-staff-danger">Unable to sign out. Please try again.</p>}
    </div>
  );
}
