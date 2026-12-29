import { useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { EventForm } from '../components/EventForm';
import { Link } from '../components/Link';
import { PlanHeader } from '../components/PlanHeader';
import { usePlanDraft } from '../lib/usePlanDraft';

export function PlanPage({ workspaceId, planId }) {
  const plan = useQuery(api.plans.get, { workspaceId, planId });

  if (plan === undefined) return <p className="p-6 text-neutral-700">Loading plan…</p>;
  if (plan === null) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Plan not found</h1>
        <p className="mt-2">It may have been deleted, or it was made in a different browser.</p>
        <Link to="/" className="btn mt-4">
          All plans
        </Link>
      </main>
    );
  }
  return <PlanWorkspace key={plan._id} plan={plan} workspaceId={workspaceId} />;
}

function PlanWorkspace({ plan, workspaceId }) {
  const { draft, change, status, retry } = usePlanDraft(workspaceId, plan);
  return (
    <>
      <PlanHeader name={draft.name} status={status} onRename={(name) => change({ name })} onRetry={retry} />
      <main className="mx-auto grid max-w-screen-2xl gap-4 p-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <EventForm settings={draft.settings} onChange={(settings) => change({ settings })} />
      </main>
    </>
  );
}
