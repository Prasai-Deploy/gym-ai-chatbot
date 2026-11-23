import React, { useState } from 'react';
import { useQuery, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { httpClient } from '../../api/httpClient';
import { Button } from '../components/Button';
import { Card } from '../components/Card';

interface PlanExercise {
  exercise_id: string;
  name?: string;
  target_sets: number;
  target_reps: number;
}
interface Plan {
  id: string;
  title: string;
  schedule?: { exercises?: PlanExercise[] };
}
interface SavedSet {
  id: string;
  exercise_id: string | null;
  set_number: number;
  weight_kg: number;
  reps: number;
  status: string;
}
interface Session {
  id: string;
  title: string;
  state: string;
  started_at: string;
  completed_at?: string;
  exercise_snapshot?: PlanExercise[];
  sets?: SavedSet[];
}
const load = async <T,>(path: string): Promise<T> => {
  const response: any = await httpClient.get(path);
  return response.data;
};
const inputClass = 'w-full rounded-lg border border-slate-700 bg-[#181C28] px-3 py-2 text-white min-h-[44px]';

export const WorkoutLayout: React.FC<{
  onOpenCoach?: () => void;
  routineTitle?: string;
  category?: string;
  onFinishWorkoutComplete?: () => void;
}> = ({ onOpenCoach }) => {
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const sessionId = params.get('session');
  const plans = useQuery({ queryKey: ['workout', 'plans'], queryFn: () => load<Plan[]>('/workouts/plans') });
  const library = useQuery({
    queryKey: ['workout', 'exercises'],
    queryFn: () => load<Array<{ id: string; name: string }>>('/workouts/exercises'),
  });
  const today = useQuery({
    queryKey: ['workout', 'today'],
    queryFn: () => load<{ activeSession: Session | null }>('/workouts/today'),
  });
  const history = useInfiniteQuery({
    queryKey: ['workout', 'history', 'pages'],
    queryFn: ({ pageParam }) => load<Session[]>('/workouts/history?limit=20&offset=' + pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => (lastPage.length === 20 ? pages.length * 20 : undefined),
  });
  const historyRows = history.data?.pages.flat() || [];
  const detail = useQuery({
    queryKey: ['workout', 'session', sessionId],
    queryFn: () => load<Session>('/workouts/sessions/' + sessionId),
    enabled: !!sessionId,
  });
  const [planId, setPlanId] = useState('');
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<PlanExercise[]>([]);
  const [values, setValues] = useState<Record<string, { reps: string; weight: string }>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const session = sessionId ? detail.data : today.data?.activeSession;
  const selected = plans.data?.find((plan) => plan.id === planId) || plans.data?.[0];
  const invalidate = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['workout'] }),
      cache.invalidateQueries({ queryKey: ['progress'] }),
    ]);
  };
  const act = async (operation: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (err: any) {
      setError(err.message || 'Unable to save workout. Please retry.');
    } finally {
      setBusy(false);
    }
  };
  const snapshots = session?.exercise_snapshot || [];
  const sets = session?.sets || [];
  const closed = session && ['completed', 'abandoned', 'cancelled'].includes(session.state);
  const allComplete =
    snapshots.length === 0
      ? sets.some((set) => set.status === 'completed')
      : snapshots.every((exercise) =>
          Array.from({ length: exercise.target_sets }, (_, i) => i + 1).every((number) =>
            sets.some(
              (set) =>
                set.exercise_id === exercise.exercise_id &&
                set.set_number === number &&
                set.status === 'completed',
            ),
          ),
        );
  const queryError = plans.error || library.error || today.error || history.error || detail.error;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-6 space-y-6 text-slate-200">
      <div className="flex flex-wrap justify-between gap-3">
        <h1 className="text-3xl font-bold text-white">Workout</h1>
        <Button variant="outline" onClick={onOpenCoach}>
          Ask TRINETRA
        </Button>
      </div>
      {(error || queryError) && (
        <div role="alert" className="rounded-xl border border-red-500/30 p-4 text-red-300">
          {error || queryError?.message}
          <button className="ml-3 underline" onClick={() => void invalidate()}>
            Reload
          </button>
        </div>
      )}
      {(plans.isLoading || today.isLoading || (sessionId && detail.isLoading)) && (
        <p role="status">Loading your workouts...</p>
      )}
      {session ? (
        <Card className="p-5 space-y-5">
          <div>
            <h2 className="text-xl font-bold text-white">{session.title}</h2>
            <p data-testid="workout-state">{session.state}</p>
          </div>
          {closed && (
            <p>
              Saved workout -{' '}
              {session.completed_at ? new Date(session.completed_at).toLocaleString() : 'Closed'} -{' '}
              {sets.reduce((sum, set) => sum + Number(set.weight_kg) * set.reps, 0).toLocaleString()} kg
              volume
            </p>
          )}
          {snapshots.length === 0 && (
            <p>This older session has no saved exercise plan. Its recorded sets remain in history.</p>
          )}
          {snapshots.map((exercise) => (
            <section key={exercise.exercise_id} className="space-y-3 border-t border-slate-800 pt-4">
              <h3 className="font-bold text-white">
                {exercise.name}{' '}
                <span className="text-xs text-slate-400">
                  {exercise.target_sets} sets - target {exercise.target_reps} reps
                </span>
              </h3>
              {Array.from({ length: exercise.target_sets }, (_, i) => i + 1).map((number) => {
                const key = exercise.exercise_id + ':' + number;
                const saved = sets.find(
                  (set) =>
                    set.exercise_id === exercise.exercise_id &&
                    set.set_number === number &&
                    set.status === 'completed',
                );
                const value = values[key] || { reps: String(exercise.target_reps), weight: '' };
                return (
                  <div key={key} className="flex flex-wrap items-end gap-3" data-testid="workout-set">
                    <span className="min-w-12 py-3">Set {number}</span>
                    {saved ? (
                      <p className="py-3 text-lime-400">
                        Saved: {saved.reps} reps x {saved.weight_kg} kg
                      </p>
                    ) : closed ? (
                      <p>Not completed</p>
                    ) : (
                      <>
                        <label className="text-xs flex-1 min-w-24">
                          Reps
                          <input
                            aria-label={exercise.name + ' set ' + number + ' reps'}
                            type="number"
                            min="0"
                            max="1000"
                            value={value.reps}
                            className={inputClass}
                            onChange={(event) =>
                              setValues((previous) => ({
                                ...previous,
                                [key]: { ...value, reps: event.target.value },
                              }))
                            }
                          />
                        </label>
                        <label className="text-xs flex-1 min-w-24">
                          Weight (kg)
                          <input
                            aria-label={exercise.name + ' set ' + number + ' weight'}
                            type="number"
                            min="0"
                            max="1000"
                            step="0.5"
                            value={value.weight}
                            className={inputClass}
                            onChange={(event) =>
                              setValues((previous) => ({
                                ...previous,
                                [key]: { ...value, weight: event.target.value },
                              }))
                            }
                          />
                        </label>
                        <Button
                          disabled={
                            busy || value.weight === '' || value.reps === '' || session.state !== 'started'
                          }
                          onClick={() =>
                            void act(async () => {
                              await httpClient.post('/workouts/sets', {
                                sessionId: session.id,
                                exercise_id: exercise.exercise_id,
                                set_number: number,
                                reps: Number(value.reps),
                                weight_kg: Number(value.weight),
                              });
                              await invalidate();
                            })
                          }
                        >
                          Save set {number}
                        </Button>
                      </>
                    )}
                  </div>
                );
              })}
            </section>
          ))}
          {snapshots.length === 0 &&
            sets.map((set) => (
              <p key={set.id}>
                {set.reps} reps ? {set.weight_kg} kg
              </p>
            ))}
          {!closed && (
            <div className="flex flex-wrap gap-3">
              <Button
                disabled={busy || !allComplete}
                onClick={() =>
                  void act(async () => {
                    await httpClient.post('/workouts/sessions/' + session.id + '/complete', {});
                    await invalidate();
                  })
                }
              >
                Complete workout
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await httpClient.post('/workouts/sessions/' + session.id + '/transition', {
                      state: session.state === 'paused' ? 'started' : 'paused',
                    });
                    await invalidate();
                  })
                }
              >
                {session.state === 'paused' ? 'Resume workout' : 'Pause workout'}
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await httpClient.post('/workouts/sessions/' + session.id + '/transition', {
                      state: 'abandoned',
                    });
                    await invalidate();
                  })
                }
              >
                End unfinished workout
              </Button>
            </div>
          )}
          {closed && (
            <Button
              onClick={() => {
                setParams({});
                void invalidate();
              }}
            >
              Back to plans
            </Button>
          )}
        </Card>
      ) : (
        <Card className="p-5 space-y-4">
          <h2 className="text-xl font-bold text-white">Your plans</h2>
          {plans.data?.length ? (
            <>
              <label className="block">
                Select a plan
                <select
                  aria-label="Select workout plan"
                  value={selected?.id || ''}
                  className={inputClass}
                  onChange={(event) => setPlanId(event.target.value)}
                >
                  {plans.data.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.title}
                    </option>
                  ))}
                </select>
              </label>
              <ul className="space-y-2">
                {selected?.schedule?.exercises?.map((exercise) => (
                  <li key={exercise.exercise_id}>
                    {library.data?.find((item) => item.id === exercise.exercise_id)?.name ||
                      'Exercise unavailable'}{' '}
                    - {exercise.target_sets} x {exercise.target_reps}
                  </li>
                ))}
              </ul>
              {!selected?.schedule?.exercises?.length && (
                <p>This older plan has no executable exercises. Create a plan below.</p>
              )}
              <Button
                disabled={busy || !selected?.schedule?.exercises?.length}
                onClick={() =>
                  void act(async () => {
                    const response: any = await httpClient.post('/workouts/sessions/start', {
                      planId: selected!.id,
                    });
                    setParams({ session: response.data.id });
                    await invalidate();
                  })
                }
              >
                Start workout
              </Button>
            </>
          ) : (
            <p>No workout plans yet. Build one using your exercise library.</p>
          )}
        </Card>
      )}
      {!session && (
        <Card className="p-5 space-y-4">
          <h2 className="text-xl font-bold text-white">Create a workout plan</h2>
          <label className="block">
            Plan title
            <input
              aria-label="Plan title"
              value={title}
              maxLength={255}
              onChange={(event) => setTitle(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            Add an exercise
            <select
              aria-label="Add exercise"
              className={inputClass}
              value=""
              onChange={(event) => {
                if (event.target.value)
                  setDraft((previous) => [
                    ...previous,
                    { exercise_id: event.target.value, target_sets: 3, target_reps: 10 },
                  ]);
              }}
            >
              <option value="">Choose from library</option>
              {library.data
                ?.filter((item) => !draft.some((exercise) => exercise.exercise_id === item.id))
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
          {library.data?.length === 0 && (
            <p>
              Your exercise library is empty. An administrator must add exercises before a plan can be
              started.
            </p>
          )}
          {draft.map((exercise, index) => (
            <div className="flex flex-wrap items-end gap-3" key={exercise.exercise_id}>
              <span>{library.data?.find((item) => item.id === exercise.exercise_id)?.name}</span>
              <label className="text-xs w-24">
                Sets
                <input
                  aria-label="Target sets"
                  type="number"
                  min="1"
                  max="20"
                  value={exercise.target_sets}
                  className={inputClass}
                  onChange={(event) =>
                    setDraft((previous) =>
                      previous.map((item, i) =>
                        i === index ? { ...item, target_sets: Number(event.target.value) } : item,
                      ),
                    )
                  }
                />
              </label>
              <label className="text-xs w-24">
                Reps
                <input
                  aria-label="Target reps"
                  type="number"
                  min="1"
                  max="100"
                  value={exercise.target_reps}
                  className={inputClass}
                  onChange={(event) =>
                    setDraft((previous) =>
                      previous.map((item, i) =>
                        i === index ? { ...item, target_reps: Number(event.target.value) } : item,
                      ),
                    )
                  }
                />
              </label>
              <button
                className="min-h-[44px] underline"
                onClick={() => setDraft((previous) => previous.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            </div>
          ))}
          <Button
            disabled={busy || !title.trim() || !draft.length}
            onClick={() =>
              void act(async () => {
                const response: any = await httpClient.post('/workouts/plans', {
                  title: title.trim(),
                  schedule: { exercises: draft },
                });
                setPlanId(response.data.id);
                setTitle('');
                setDraft([]);
                await invalidate();
              })
            }
          >
            Save plan
          </Button>
        </Card>
      )}
      <Card className="p-5 space-y-3">
        <h2 className="text-xl font-bold text-white">Workout history</h2>
        {history.isLoading ? (
          <p role="status">Loading workout history...</p>
        ) : history.error ? (
          <p role="alert">Unable to load workout history.</p>
        ) : historyRows.length ? (
          historyRows.map((item) => (
            <button
              className="block text-left min-h-[44px] underline"
              key={item.id}
              onClick={() => setParams({ session: item.id })}
            >
              {item.title} - {item.state} -{' '}
              {new Date(item.completed_at || item.started_at).toLocaleDateString()}
            </button>
          ))
        ) : (
          <p>No recorded workouts yet.</p>
        )}
        {history.hasNextPage && (
          <Button disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
            Load older workouts
          </Button>
        )}
      </Card>
    </div>
  );
};
WorkoutLayout.displayName = 'WorkoutLayout';
