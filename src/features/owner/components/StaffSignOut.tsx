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
      <button type="button" disabled={pending} onClick={signOut} className="min-h-11 whitespace-nowrap rounded-lg border border-slate-700 px-3 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50">
        {pending ? 'Signing out…' : 'Sign out'}
      </button>
      {failed && <p role="alert" className="text-sm text-red-300">Unable to sign out. Please try again.</p>}
    </div>
  );
}
