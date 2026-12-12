import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../design-system/components/Button';
import { Input } from '../../design-system/components/Input';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { memberPortalApi } from '../../api/memberPortalApi';
import { PageLoader } from '../../components/PageLoader';

export function MemberActivation() {
  const { user, loading, rehydrate } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      if (user) {
        const { data } = await memberPortalApi.activate(String(fields.get('memberId')).trim(), String(fields.get('code')));
        await queryClient.invalidateQueries({ queryKey: ['member-portal', user.id, 'gyms'] });
        navigate('/member?gym=' + encodeURIComponent(data.gymId), { replace: true });
      } else {
        const { data, error: signupError } = await supabase.auth.signUp({
          email: String(fields.get('email')).trim(),
          password: String(fields.get('password')),
          options: { emailRedirectTo: window.location.origin + '/auth/callback?flow=member-setup' },
        });
        if (signupError) throw new Error('Could not create the account. Check your details or sign in with your existing email.');
        if (data.session) await rehydrate();
        else setConfirmationSent(true);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to activate the membership.');
    } finally {
      setPending(false);
    }
  }

  if (loading) return <PageLoader />;
  return (
    <main className="staff-auth grid place-items-center bg-staff-canvas px-4 py-8">
      <section aria-labelledby="member-activation" className="w-full max-w-md space-y-4 rounded-2xl border border-staff-line bg-staff-surface p-5 sm:p-8">
        <div className="owner-brand"><span aria-hidden="true">S</span>STRIVA</div>
        <h1 id="member-activation" className="staff-page-heading">Activate membership</h1>
        {confirmationSent && !user ? (
          <p role="status">Check your email for the verification link. Then enter the member ID and code from your gym.</p>
        ) : (
          <form key={user?.id ?? 'signup'} onSubmit={submit} className="space-y-4">
            <fieldset disabled={pending} className="space-y-4">
              {user ? (
                <>
                  <p className="break-words text-sm text-staff-muted">Signed in as {user.email}</p>
                  <Input label="Member ID" name="memberId" autoCapitalize="none" spellCheck={false} required maxLength={36} />
                  <Input label="Activation code" name="code" spellCheck={false} autoComplete="off" required maxLength={30} />
                </>
              ) : (
                <>
                  <p className="text-sm text-staff-muted">Create an account with the email on your gym record.</p>
                  <Input label="Email" name="email" type="email" autoComplete="email" required maxLength={254} />
                  <Input label="Password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
                  <p className="text-sm text-staff-muted">Use at least 12 characters.</p>
                </>
              )}
            </fieldset>
            {error && <p role="alert" className="text-sm text-staff-danger">{error}</p>}
            <Button type="submit" isLoading={pending}>{user ? 'Activate membership' : 'Create member account'}</Button>
          </form>
        )}
        <Link className="inline-flex min-h-11 items-center text-sm underline" to={user ? '/member' : '/member/login?returnTo=%2Fmember%2Factivate'}>
          {user ? 'My gym' : 'Sign in with an existing account'}
        </Link>
      </section>
    </main>
  );
}
