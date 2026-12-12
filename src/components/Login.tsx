import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../design-system/components/Button';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { authReturnFromLoginSearch, authReturnPath, memberAuthReturn } from '../lib/authReturn';

export function Login({ portal = 'owner' }: { portal?: 'owner' | 'member' }) {
  const { user, loading, rehydrate } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const recovery = params.get('recovery') === '1';
  const member = portal === 'member';
  const previous = (location.state as { from?: { pathname?: unknown; search?: unknown } } | null)?.from;
  const from = member ? memberAuthReturn(previous?.pathname ?? params.get('returnTo')) : previous || recovery
    ? authReturnPath(previous?.pathname, previous?.search)
    : authReturnFromLoginSearch(location.search);
  const [resetRequested, setResetRequested] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (loading) return <p role="status" className="p-6 text-staff-muted">Restoring session…</p>;
  if (user && !recovery) return <Navigate to={from} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    setNotice('');
    try {
      if (recovery) {
        const result = await supabase.auth.updateUser({ password });
        if (result.error) throw result.error;
        navigate(from, { replace: true });
      } else if (resetRequested) {
        const result = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + '/auth/callback?flow=' + (member ? 'member-recovery' : 'recovery'),
        });
        if (result.error) throw result.error;
        setNotice('If an account exists, check your email for a password reset link.');
      } else {
        const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error || !result.data.session || !await rehydrate()) throw new Error('Sign-in failed');
        navigate(from, { replace: true });
      }
    } catch {
      setError('Unable to complete this request. Check your details and try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="staff-auth grid place-items-center bg-staff-canvas px-4 py-8">
      <section aria-labelledby="staff-login" className="w-full max-w-md rounded-2xl border border-staff-line bg-staff-surface p-6 sm:p-8">
        <div className="owner-brand"><span aria-hidden="true">S</span>STRIVA</div>
        <h1 id="staff-login" className="staff-page-heading mt-5">{recovery ? 'Set a new password' : resetRequested ? 'Reset your password' : member ? 'Member sign-in' : 'Gym Owner sign-in'}</h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {!recovery && (
            <label className="block text-sm">Email
              <input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3" />
            </label>
          )}
          {!resetRequested && (
            <label className="block text-sm">Password
              <input required type="password" autoComplete={recovery ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3" />
            </label>
          )}
          {error && <p role="alert" className="text-sm text-staff-danger">{error}</p>}
          {notice && <p role="status" className="text-sm text-staff-text">{notice}</p>}
          <Button type="submit" disabled={pending} className="w-full">{recovery ? 'Update password' : resetRequested ? 'Send reset link' : 'Sign in'}</Button>
        </form>
        {!recovery && (
          <button type="button" className="mt-4 min-h-11 text-sm text-staff-muted underline" onClick={() => { setResetRequested(!resetRequested); setError(''); setNotice(''); }}>
            {resetRequested ? 'Back to sign-in' : 'Forgot password?'}
          </button>
        )}
        {!recovery && !resetRequested && (
          <div className="flex flex-wrap gap-x-4">
            <Link to={member ? '/member/activate' : '/gym-setup'} className="flex min-h-11 items-center text-sm text-staff-accent-text underline">
              {member ? 'Activate membership' : 'Set up a new gym'}
            </Link>
            <Link to={member ? '/login' : '/member/login'} className="flex min-h-11 items-center text-sm text-staff-accent-text underline">
              {member ? 'Gym Owner sign-in' : 'Member sign-in'}
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
