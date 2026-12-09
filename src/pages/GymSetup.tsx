import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { httpClient } from '../api/httpClient';
import { useAuth } from '../context/AuthContext';
import { Button } from '../design-system/components/Button';
import { switchGym } from '../lib/gymWorkspace';
import { supabase } from '../lib/supabase';

const field = 'mt-1 block min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3 text-staff-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-staff-accent-text';
const signIn = '/login?returnTo=%2Fgym-setup';

export function GymSetup() {
  const { user, loading, rehydrate } = useAuth();
  const availability = useQuery({
    queryKey: ['identity', 'gym-setup'],
    queryFn: async () => (await httpClient.get<unknown, { data: { available: boolean } }>('/identity/gym-setup')).data,
    retry: false,
  });
  const [pending, setPending] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [error, setError] = useState('');
  const currentTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !availability.data?.available) return;
    const form = new FormData(event.currentTarget);
    const fieldValue = (name: string) => String(form.get(name) ?? '').trim();
    setPending(true);
    setError('');
    try {
      if (!user) {
        const { data, error } = await supabase.auth.signUp({
          email: fieldValue('email'),
          password: String(form.get('password') ?? ''),
          options: { emailRedirectTo: window.location.origin + '/auth/callback?flow=owner-setup' },
        });
        if (error) throw new Error('Could not start signup. Check your details or sign in to your existing account.');
        if (data.session) await rehydrate();
        else setConfirmationSent(true);
      } else {
        const { data: gym } = await httpClient.post<unknown, { data: { id: string } }>('/identity/gym-setup', {
          name: fieldValue('name'), slug: fieldValue('slug'), locationName: fieldValue('locationName'), timezone: fieldValue('timezone'),
        });
        switchGym(gym.id);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to finish gym setup.');
    } finally {
      setPending(false);
    }
  }

  const busy = loading || availability.isPending;
  return (
    <main className="staff-auth grid place-items-center bg-staff-canvas px-4 py-8">
      <section className="w-full max-w-md space-y-4 rounded-2xl border border-staff-line bg-staff-surface p-5 sm:p-8" aria-labelledby="gym-setup">
        <div className="owner-brand"><span aria-hidden="true">S</span>STRIVA</div>
        <h1 id="gym-setup" className="staff-page-heading">Set up your gym</h1>
        {busy ? <p role="status" className="text-sm text-staff-muted">Checking availability…</p>
          : availability.isError ? (
            <>
              <p role="alert" className="text-sm text-staff-danger">Unable to check whether online setup is available.</p>
              <Button type="button" variant="outline" onClick={() => void availability.refetch()}>Retry</Button>
            </>
          ) : !availability.data?.available ? <p className="text-sm text-staff-muted">Online gym setup is currently unavailable.</p>
            : confirmationSent && !user ? <p role="status" className="text-sm text-staff-muted">Check your email for a link to confirm your account and continue gym setup.</p>
              : (
                <form key={user?.id ?? 'signup'} className="space-y-4" onSubmit={submit}>
                  <fieldset disabled={pending} className="space-y-4 text-sm">
                    {user ? (
                      <>
                        <p className="break-all text-staff-muted">Signed in as {user.email}</p>
                        <label className="block">Gym name <input name="name" className={field} maxLength={100} required /></label>
                        <label className="block">Gym slug <input name="slug" className={field} minLength={3} maxLength={80}
                          pattern="[a-z0-9]+(?:-[a-z0-9]+)*" title="Use lowercase letters and numbers separated by hyphens"
                          placeholder="example-gym" autoCapitalize="none" spellCheck={false} required /></label>
                        <label className="block">Primary location <input name="locationName" className={field} maxLength={100} required /></label>
                        <label className="block">Gym timezone <input name="timezone" className={field} maxLength={100}
                          defaultValue={currentTimezone} list="owner-gym-timezones" required /></label>
                        <datalist id="owner-gym-timezones">
                          {Intl.supportedValuesOf('timeZone').map(timezone => <option key={timezone} value={timezone} />)}
                          <option value="UTC" />
                        </datalist>
                      </>
                    ) : (
                      <>
                        <p className="text-staff-muted">Create an owner account and verify your email address.</p>
                        <label className="block">Email <input name="email" type="email" autoComplete="email" className={field} required /></label>
                        <label className="block">Password <input name="password" type="password" minLength={12} maxLength={72}
                          autoComplete="new-password" className={field} required /></label>
                        <p className="text-staff-muted">Use at least 12 characters.</p>
                      </>
                    )}
                  </fieldset>
                  {error && <p role="alert" className="text-sm text-staff-danger">{error}</p>}
                  <Button type="submit" isLoading={pending} className="w-full">{user ? 'Create gym workspace' : 'Create owner account'}</Button>
                </form>
              )}
        <Link to={user ? '/owner' : signIn} className="inline-flex min-h-11 items-center text-sm text-staff-accent-text underline">
          {user ? 'Open existing workspace' : 'Sign in with an existing account'}
        </Link>
      </section>
    </main>
  );
}
