import { useId, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { memberPlansApi, type MemberPlan, type MemberPlanDraft, type MemberPlanKind } from '../../api/memberPlansApi';
import { Button } from '../components/Button';

const kinds = ['workout', 'diet'] as const;
const labels = { workout: 'Workout plan', diet: 'Diet plan' };
const prompts = {
  workout: 'Include training days, exercises, sets, reps and rest.',
  diet: 'Include meals, portions and any food preferences discussed with the member.',
};
const field = 'mt-1 w-full rounded-lg border border-staff-line bg-staff-surface px-3 py-2.5 text-staff-text focus-visible:outline focus-visible:outline-staff-accent-text';

function isPlanAccessDenied(error: unknown) {
  return [401, 403, 404].includes((error as { status?: number } | null)?.status ?? 0);
}

function isPlanConflict(error: unknown) {
  return (error as { status?: number } | null)?.status === 409;
}

function PlanEditor({ kind, plan, refreshFailed, save }: {
  kind: MemberPlanKind;
  plan?: MemberPlan;
  refreshFailed: boolean;
  save: (draft: MemberPlanDraft) => Promise<void>;
}) {
  const heading = useId();
  const hint = useId();
  const [draft, setDraft] = useState<MemberPlanDraft | null>(null);
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const stale = draft !== null && (conflict || draft.expectedRevision !== (plan?.revision ?? 0));
  const canSave = !pending && !stale && !refreshFailed;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !canSave) return;
    const title = draft.title.trim();
    const instructions = draft.instructions.trim();
    if (!title || !instructions) {
      setError('Enter a plan title and instructions.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await save({ ...draft, title, instructions });
      setDraft(null);
      setSaved(true);
    } catch (failure) {
      if (isPlanConflict(failure)) setConflict(true);
      setError(failure instanceof Error ? failure.message : 'Could not save the plan. Try again.');
    } finally {
      setPending(false);
    }
  }

  function edit() {
    setDraft({ title: plan?.title ?? '', instructions: plan?.instructions ?? '', expectedRevision: plan?.revision ?? 0 });
    setConflict(false);
    setError(null);
    setSaved(false);
  }

  return (
    <section aria-labelledby={heading} className="min-w-0 space-y-3 rounded-lg border border-staff-line p-3 sm:p-4">
      <h3 id={heading} className="font-semibold text-staff-text">{labels[kind]}</h3>
      {saved && !refreshFailed && <p role="status" className="text-sm text-staff-positive">Plan saved.</p>}
      {draft ? (
        <form onSubmit={submit} aria-labelledby={heading} className="space-y-3 text-sm">
          <label className="block">
            Plan title
            <input className={field} value={draft.title} required maxLength={100} disabled={pending}
              onChange={event => setDraft({ ...draft, title: event.target.value })} />
          </label>
          <label className="block">
            Instructions
            <textarea className={field} value={draft.instructions} required maxLength={6000} rows={7}
              aria-describedby={hint} disabled={pending}
              onChange={event => setDraft({ ...draft, instructions: event.target.value })} />
          </label>
          <p id={hint} className="text-staff-muted">{prompts[kind]}</p>
          {stale && <p role="alert" className="text-staff-warning">
            {refreshFailed ? 'A newer version has been saved. Your draft is still here. Retry to load the saved plan.'
              : 'A newer version has been saved. Copy your draft if needed, then close it to review the saved plan.'}
          </p>}
          {error && !stale && <p role="alert" className="text-staff-danger">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!canSave}>{pending ? 'Saving…' : 'Save plan'}</Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setDraft(null)}>
              {stale && !refreshFailed ? 'Close draft and review saved plan' : 'Cancel'}
            </Button>
          </div>
        </form>
      ) : !refreshFailed && (
        <>
          {plan ? (
            <>
              <p className="break-words text-sm font-semibold">{plan.title}</p>
              <p className="whitespace-pre-wrap break-words text-sm text-staff-text">{plan.instructions}</p>
              <p className="text-xs text-staff-muted">Revision {plan.revision} · Updated <time dateTime={plan.updatedAt}>
                {new Date(plan.updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </time></p>
            </>
          ) : <p className="text-sm text-staff-muted">No {labels[kind].toLowerCase()} saved.</p>}
          <Button type="button" variant="outline" onClick={edit}>{plan ? 'Edit ' : 'Add '}{labels[kind].toLowerCase()}</Button>
        </>
      )}
    </section>
  );
}

export function MemberPlans({ memberId, actorId, organizationId }: {
  memberId: string;
  actorId: string;
  organizationId: string | null;
}) {
  const queryClient = useQueryClient();
  const key = ['staff', 'member-plans', actorId, organizationId, memberId] as const;
  const plans = useQuery({
    queryKey: key,
    queryFn: async () => {
      try {
        return (await memberPlansApi.list(memberId)).data;
      } catch (error) {
        if (isPlanAccessDenied(error)) return null;
        throw error;
      }
    },
    retry: false,
  });
  const savedPlans = plans.data;
  if (plans.isPending) return <p role="status" className="text-sm text-staff-muted">Loading plans…</p>;
  const readError = (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-staff-danger">
        {savedPlans === null ? 'Member plans are unavailable.' : 'Unable to load member plans.'}
      </p>
      <Button type="button" variant="outline" onClick={() => void plans.refetch()}>Retry</Button>
    </div>
  );
  if (savedPlans == null) return readError;

  return (
    <div className="space-y-3">
      {plans.isError && readError}
      {kinds.map(kind => (
        <PlanEditor key={kind} kind={kind} plan={savedPlans.find(plan => plan.kind === kind)}
          refreshFailed={plans.isError}
          save={async draft => {
            try {
              const { data } = await memberPlansApi.save(memberId, kind, draft);
              await queryClient.cancelQueries({ queryKey: key, exact: true });
              queryClient.setQueryData<MemberPlan[] | null>(key, previous => previous && [
                ...previous.filter(plan => plan.kind !== kind), data,
              ]);
            } catch (error) {
              if (isPlanAccessDenied(error)) {
                await queryClient.cancelQueries({ queryKey: key, exact: true });
                queryClient.setQueryData<MemberPlan[] | null>(key, null);
              } else if (isPlanConflict(error)) {
                await plans.refetch();
              }
              throw error;
            }
          }} />
      ))}
    </div>
  );
}
