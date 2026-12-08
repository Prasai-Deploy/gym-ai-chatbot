import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { Button } from '../design-system/components/Button';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { authReturnPath } from '../lib/authReturn';

export function Login() {
  const { user, loading, rehydrate } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const recovery = new URLSearchParams(location.search).get('recovery') === '1';
  const from = authReturnPath((location.state as { from?: { pathname?: string } } | null)?.from?.pathname);
  const [resetRequested, setResetRequested] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (loading) return <p role="status" className="p-6 text-slate-400">Restoring session…</p>;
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
          redirectTo: window.location.origin + '/auth/callback?flow=recovery',
        });
        if (result.error) throw result.error;
        setNotice('If an account exists, check your email for a password reset link.');
      } else {
        const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error || !result.data.session || !await rehydrate()) throw new Error('Staff sign-in failed');
        navigate(from, { replace: true });
      }
    } catch {
      setError('Unable to complete this request. Check your details and try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-12 text-slate-100 grid place-items-center">
      <section aria-labelledby="staff-login" className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
        <div className="flex items-center gap-3 text-orange-400"><Building2 aria-hidden="true" /><span className="font-bold">STRIVA</span></div>
        <h1 id="staff-login" className="mt-6 text-2xl font-bold">{recovery ? 'Set a new password' : resetRequested ? 'Reset your password' : 'Staff sign-in'}</h1>
        {!recovery && !resetRequested && <p className="mt-2 text-sm text-slate-400">Access your gym workspace with your staff account.</p>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          {!recovery && (
            <label className="block text-sm">Email
              <input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3" />
            </label>
          )}
          {!resetRequested && (
            <label className="block text-sm">Password
              <input required type="password" autoComplete={recovery ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3" />
            </label>
          )}
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          {notice && <p role="status" className="text-sm text-slate-200">{notice}</p>}
          <Button type="submit" disabled={pending} className="w-full">{recovery ? 'Update password' : resetRequested ? 'Send reset link' : 'Sign in'}</Button>
        </form>
        {!recovery && (
          <button type="button" className="mt-4 min-h-11 text-sm text-slate-300 underline" onClick={() => { setResetRequested(!resetRequested); setError(''); setNotice(''); }}>
            {resetRequested ? 'Back to sign-in' : 'Forgot password?'}
          </button>
        )}
      </section>
    </main>
  );
}
