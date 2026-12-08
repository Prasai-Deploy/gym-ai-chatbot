import { useId, useState, type FormEvent } from 'react';
import type { GymSetup, PlatformGym } from '../../api/platformApi';
import { Button } from '../components/Button';

const field = 'mt-1 block min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3 text-staff-text focus-visible:outline focus-visible:outline-staff-accent-text';

export type GymSetupMode = { kind: 'create' } | { kind: 'owner'; gym: PlatformGym };

export function GymSetupForm({ mode, save, onCancel }: {
  mode: GymSetupMode;
  save: (input: GymSetup) => Promise<void>;
  onCancel: () => void;
}) {
  const heading = useId();
  const ownerHint = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const creating = mode.kind === 'create';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const read = (field: string) => String(fields.get(field) ?? '').trim();
    setError(null);
    setPending(true);
    try {
      await save({
        name: read('name'), slug: read('slug'), locationName: read('locationName'), ownerId: read('ownerId'),
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to save gym setup. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} aria-labelledby={heading} className="space-y-4 rounded-xl border border-staff-line bg-staff-surface p-4 text-sm sm:p-6">
      <h2 id={heading} className="text-base font-semibold">{mode.kind === 'create' ? 'New gym' : 'Assign owner to ' + mode.gym.name}</h2>
      <fieldset disabled={pending} className="space-y-3">
        {creating && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">Gym name
              <input name="name" className={field} maxLength={100} required />
            </label>
            <label className="block">Gym slug
              <input name="slug" className={field} minLength={3} maxLength={80} required autoCapitalize="none"
                placeholder="example-gym" />
            </label>
            <label className="block sm:col-span-2">Primary location name
              <input name="locationName" className={field} maxLength={100} required />
            </label>
          </div>
        )}
        <label className="block">Owner’s Supabase Auth user ID
          <input name="ownerId" className={field} maxLength={36} required spellCheck={false}
            autoCapitalize="none" aria-describedby={ownerHint} />
        </label>
        <p id={ownerHint} className="text-staff-muted">Use the ID of an existing account with a confirmed email.</p>
      </fieldset>
      {error && <p role="alert" className="text-staff-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : creating ? 'Create gym' : 'Save owner'}</Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
