import { useId, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';

interface GymOption {
  id: string;
  name: string;
  role: string;
}

export function GymSwitcher({ gyms, currentGym, onSwitch }: {
  gyms: readonly GymOption[];
  currentGym: string;
  onSwitch: (id: string) => void;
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
      className="flex flex-wrap items-end gap-2 border-b border-slate-800 bg-slate-950 px-4 py-3 text-slate-100 sm:px-6">
      <div className="min-w-0 flex-1 sm:max-w-xs">
        <label htmlFor={selectId} className="block text-xs font-medium text-slate-300">Gym workspace</label>
        <select id={selectId} value={choice} onChange={event => setChoice(event.target.value)}
          className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm focus-visible:outline focus-visible:outline-orange-400">
          {gyms.map(gym => <option key={gym.id} value={gym.id}>{gym.name} · {gym.role}</option>)}
        </select>
      </div>
      <Button type="submit" variant="outline" disabled={choice === currentGym || !gyms.some(gym => gym.id === choice)}>Switch gym</Button>
    </form>
  );
}
