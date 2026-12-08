import { useId, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';

interface GymOption {
  id: string;
  name: string;
  role: string;
}

export function GymSwitcher({ gyms, currentGym, onSwitch, compact = false }: {
  gyms: readonly GymOption[];
  currentGym: string;
  onSwitch: (id: string) => void;
  compact?: boolean;
}) {
  const selectId = useId();
  const [choice, setChoice] = useState(currentGym);
  if (gyms.length < 2) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (choice !== currentGym && gyms.some(gym => gym.id === choice)) onSwitch(choice);
  }

  return (
    <form onSubmit={submit} aria-label="Gym switcher"
      className={compact ? 'owner-gym-switcher grid gap-2' : 'flex flex-wrap items-end gap-2 border-b border-staff-line bg-staff-surface px-4 py-3 text-staff-text sm:px-6'}>
      <div className="min-w-0 flex-1 sm:max-w-xs">
        <label htmlFor={selectId} className={compact ? 'sr-only' : 'block text-xs font-medium text-staff-muted'}>Gym workspace</label>
        <select id={selectId} value={choice} onChange={event => setChoice(event.target.value)}
          className={compact ? 'owner-gym-select min-h-11 w-full' : 'mt-1 min-h-11 w-full rounded-lg border border-staff-line bg-staff-surface px-3 text-sm focus-visible:outline focus-visible:outline-staff-accent-text'}>
          {gyms.map(gym => <option key={gym.id} value={gym.id}>{gym.name}{compact ? '' : ` · ${gym.role}`}</option>)}
        </select>
      </div>
      {(!compact || choice !== currentGym) && (
        <Button type="submit" variant="outline" disabled={choice === currentGym || !gyms.some(gym => gym.id === choice)}>Switch gym</Button>
      )}
    </form>
  );
}
