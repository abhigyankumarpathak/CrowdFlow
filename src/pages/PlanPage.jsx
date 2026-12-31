import { useMutation, useQuery } from 'convex/react';
import { useMemo, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { EventForm } from '../components/EventForm';
import { ImportDialog } from '../components/ImportDialog';
import { Link } from '../components/Link';
import { LoadingScreen } from '../components/LoadingScreen';
import { PlanHeader } from '../components/PlanHeader';
import { ResultsPanel } from '../components/ResultsPanel';
import { SharePanel } from '../components/SharePanel';
import { StaffingPanel } from '../components/StaffingPanel';
import { VenueEditor } from '../editor/VenueEditor';
import { addAnother } from '../editor/objects';
import { SEED } from '../lib/defaults';
import { usePlanDraft } from '../lib/usePlanDraft';
import { currentComparison } from '../lib/runs';
import { navigate } from '../lib/router';
import { buildVenue } from '../sim/venue';

export function PlanPage({ workspaceId, planId }) {
  const plan = useQuery(api.plans.get, { workspaceId, planId });

  if (plan === undefined) return <LoadingScreen label="Loading plan…" />;
  if (plan === null) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="text-2xl font-semibold tracking-tight">You can’t open this plan</h1>
        <p className="mt-2">
          It may have been deleted, or you may need to sign in with the account that owns it or was invited to it.
        </p>
        <div className="mt-4 flex gap-2">
          <Link to={`/sign-in?next=${encodeURIComponent(`/plan/${planId}`)}`} className="btn btn-primary">
            Sign in
          </Link>
          <Link to="/" className="btn">
            All plans
          </Link>
        </div>
      </main>
    );
  }
  return <PlanWorkspace key={plan._id} plan={plan} workspaceId={workspaceId} />;
}

function PlanWorkspace({ plan, workspaceId }) {
  const { draft, change, status, retry } = usePlanDraft(workspaceId, plan);
  const [sharing, setSharing] = useState(false);
  const [localRun, setLocalRun] = useState(null);
  const [importing, setImporting] = useState(false);
  const [undo, setUndo] = useState(null); // the plan before its venue was replaced
  const createPlan = useMutation(api.plans.create);
  const target = { workspaceId, planId: plan._id };
  const saved = useQuery(api.runs.latest, target);
  const saveRun = useMutation(api.runs.save);
  const { settings, venue } = draft;
  const network = useMemo(
    () => buildVenue(venue, settings.stations, { avoidLines: Boolean(settings.lifelike) }),
    [venue, settings.stations, settings.lifelike],
  );

  return (
    <>
      <PlanHeader
        name={draft.name}
        status={status}
        onRename={(name) => change({ name })}
        onRetry={retry}
        sharing={sharing}
        onToggleSharing={() => setSharing((open) => !open)}
      />
      <main className="mx-auto grid max-w-screen-2xl grid-cols-1 gap-4 p-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        {sharing && (
          <div className="lg:col-span-2">
            <SharePanel plan={plan} workspaceId={workspaceId} />
          </div>
        )}
        <EventForm
          settings={settings}
          onChange={(next) => change({ settings: next })}
          onAddAnother={(stationId) => {
            const next = addAnother({ settings, venue }, stationId);
            if (next) change({ settings: next.settings, venue: next.venue });
          }}
        />
        <div className="grid grid-cols-1 content-start gap-4">
          <StaffingPanel
            settings={settings}
            venue={venue}
            network={network}
            saved={saved}
            local={localRun}
            onLocal={setLocalRun}
            onSave={(run) => saveRun({ ...target, seed: SEED, ...run })}
          />
          <VenueEditor
            settings={settings}
            venue={venue}
            network={network}
            seed={SEED}
            onChange={change}
            onImport={() => setImporting(true)}
          />
          <ResultsPanel
            name={draft.name}
            settings={settings}
            venue={venue}
            network={network}
            seed={SEED}
            comparison={currentComparison(localRun, saved, settings, venue)}
          />
        </div>
      </main>
      <ImportDialog
        open={importing}
        base={settings}
        onClose={() => setImporting(false)}
        onCreate={async (imported) => {
          const id = await createPlan({ workspaceId, ...imported });
          setImporting(false);
          navigate(`/plan/${id}`);
        }}
        onReplace={(imported) => {
          // Keep this plan's event settings; take the places, staff and paths from the picture.
          const next = { ...settings, ...imported.settings };
          if (!imported.settings.visitorGroups) delete next.visitorGroups;
          setUndo({ settings, venue });
          change({ settings: next, venue: imported.venue });
          setImporting(false);
        }}
      />
      {undo && (
        <UndoBar
          message="The venue was replaced with the one from your picture."
          onUndo={() => {
            change(undo);
            setUndo(null);
          }}
          onDismiss={() => setUndo(null)}
        />
      )}
    </>
  );
}

/** A floating bar offering to take back a big change, instead of asking first. */
function UndoBar({ message, onUndo, onDismiss }) {
  return (
    <div role="status" className="chrome fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[calc(100vw-2rem)] flex-wrap items-center gap-3 rounded-xl px-4 py-2.5">
      <span className="text-sm">{message}</span>
      <button type="button" className="btn btn-primary" onClick={onUndo}>
        Undo
      </button>
      <button type="button" className="btn" onClick={onDismiss}>
        Keep it
      </button>
    </div>
  );
}
