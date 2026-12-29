import { useQuery } from 'convex/react';
import { useMemo } from 'react';
import { api } from '../../convex/_generated/api';
import { EventForm } from '../components/EventForm';
import { Link } from '../components/Link';
import { PlanHeader } from '../components/PlanHeader';
import { ResultsPanel } from '../components/ResultsPanel';
import { StaffingPanel } from '../components/StaffingPanel';
import { VenueEditor } from '../editor/VenueEditor';
import { usePlanDraft } from '../lib/usePlanDraft';
import { buildVenue } from '../sim/venue';

const SEED = 1;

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
  const { settings, venue } = draft;
  const network = useMemo(() => buildVenue(venue, settings.stations), [venue, settings.stations]);
  return (
    <>
      <PlanHeader name={draft.name} status={status} onRename={(name) => change({ name })} onRetry={retry} />
      <main className="mx-auto grid max-w-screen-2xl grid-cols-1 gap-4 p-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <EventForm settings={settings} onChange={(next) => change({ settings: next })} />
        <div className="grid grid-cols-1 content-start gap-4">
          <StaffingPanel
            workspaceId={workspaceId}
            planId={plan._id}
            settings={settings}
            venue={venue}
            network={network}
            seed={SEED}
          />
          <VenueEditor settings={settings} venue={venue} network={network} seed={SEED} onChange={change} />
          <ResultsPanel settings={settings} network={network} seed={SEED} />
        </div>
      </main>
    </>
  );
}
