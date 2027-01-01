import { useMutation, useQuery } from 'convex/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { EventForm } from '../components/EventForm';
import { ImportDialog } from '../components/ImportDialog';
import { Link } from '../components/Link';
import { LoadingScreen } from '../components/LoadingScreen';
import { PlanHeader } from '../components/PlanHeader';
import { ResultsPanel } from '../components/ResultsPanel';
import { SharePanel } from '../components/SharePanel';
import { StaffingPanel } from '../components/StaffingPanel';
import { LayoutPanel } from '../components/LayoutPanel';
import { VenueEditor } from '../editor/VenueEditor';
import { BeforeAfter } from '../components/BeforeAfter';
import { withStaff } from '../sim/compare';
import { isStaffed } from '../sim/places';
import { addAnother } from '../editor/objects';
import { SEED } from '../lib/defaults';
import { usePlanDraft } from '../lib/usePlanDraft';
import { currentComparison } from '../lib/runs';
import { createHistory, mergeKey } from '../lib/history';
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
  const { draft, change: save, status, retry } = usePlanDraft(workspaceId, plan);
  const { change, undo: undoStep, redo: redoStep, canUndo, canRedo } = useUndo(draft, save);
  const [sharing, setSharing] = useState(false);
  const [localRun, setLocalRun] = useState(null);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState(null); // a big change that can be undone from a floating bar
  const [watching, setWatching] = useState(null); // 'staffing' or 'layout', shown before and after, side by side
  const [layout, setLayout] = useState(null); // the last layout search: { settings, venue, result }
  const createPlan = useMutation(api.plans.create);
  const target = { workspaceId, planId: plan._id };
  const saved = useQuery(api.runs.latest, target);
  const saveRun = useMutation(api.runs.save);
  const { settings, venue } = draft;
  const network = useMemo(
    () => buildVenue(venue, settings.stations, { avoidLines: Boolean(settings.lifelike) }),
    [venue, settings.stations, settings.lifelike],
  );
  const comparison = currentComparison(localRun, saved, settings, venue);
  // The comparison object stays the same until a new comparison, so the side-by-side run isn't restarted.
  const suggested = useMemo(() => (comparison ? withStaff(settings, comparison.best.staff) : null), [settings, comparison]);

  function applyStaffing(chosen) {
    change({ settings: withStaff(settings, chosen.best.staff) });
    setWatching(null);
    setNotice(`Staffing changed: ${staffText(settings, chosen.best.staff)}.`);
  }

  // The suggested layout, ready to watch. It stays the same object until a new search.
  const layoutFound = layout?.settings === settings && layout?.venue === venue && layout.result.improved ? layout.result : null;
  const layoutAfter = useMemo(() => {
    if (!layoutFound) return null;
    const after = withStaff(settings, layoutFound.staff);
    return { settings: after, venue: layoutFound.venue, network: buildVenue(layoutFound.venue, after.stations, { avoidLines: Boolean(after.lifelike) }) };
  }, [settings, layoutFound]);

  function applyLayout() {
    change({ settings: layoutAfter.settings, venue: layoutAfter.venue });
    setWatching(null);
    setLayout(null);
    setNotice('The suggested changes are in your plan.');
  }

  return (
    <>
      <PlanHeader
        name={draft.name}
        status={status}
        onRename={(name) => change({ name })}
        onUndo={canUndo ? undoStep : null}
        onRedo={canRedo ? redoStep : null}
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
            onWatch={() => setWatching('staffing')}
            onApply={applyStaffing}
          />
          {watching === 'staffing' && comparison?.improved && (
            <BeforeAfter
              before={{ label: 'Your plan', detail: staffText(settings, comparison.current.staff), settings, venue, network }}
              after={{
                label: 'Suggested',
                detail: staffText(settings, comparison.best.staff),
                settings: suggested,
                venue,
                network,
              }}
              seed={SEED}
              averages={{ before: comparison.current, after: comparison.best, trials: comparison.trials }}
              applyLabel="Use the suggested staffing"
              onApply={() => applyStaffing(comparison)}
              onClose={() => setWatching(null)}
            />
          )}
          <LayoutPanel
            settings={settings}
            venue={venue}
            network={network}
            found={layout}
            onFound={setLayout}
            onWatch={() => setWatching('layout')}
            onApply={applyLayout}
          />
          {watching === 'layout' && layoutAfter && (
            <BeforeAfter
              before={{ label: 'Your plan', detail: 'As it is now', settings, venue, network }}
              after={{ label: 'Suggested', detail: 'With the changes above', ...layoutAfter }}
              seed={SEED}
              averages={{ before: layout.result.current, after: layout.result.best, trials: layout.result.trials }}
              applyLabel="Use these changes"
              onApply={applyLayout}
              onClose={() => setWatching(null)}
            />
          )}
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
            comparison={comparison}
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
          change({ settings: next, venue: imported.venue });
          setNotice('The venue was replaced with the one from your picture.');
          setImporting(false);
        }}
      />
      {notice && (
        <UndoBar
          message={notice}
          onUndo={() => {
            undoStep();
            setNotice(null);
          }}
          onDismiss={() => setNotice(null)}
        />
      )}
    </>
  );
}

/** "4 at Check-in, 2 at Pickup" for a way of sharing staff. */
function staffText(settings, staff) {
  return settings.stations
    .map((s, i) => (isStaffed(s) ? `${staff[i]} at ${s.name}` : null))
    .filter(Boolean)
    .join(', ');
}

/**
 * Undo and redo for every change to the plan: the name, the event settings
 * and the venue. Command-Z or Control-Z undoes outside text fields, which keep
 * their own undo while typing.
 */
function useUndo(draft, save) {
  const [history] = useState(createHistory);
  const [, setVersion] = useState(0);
  const current = useRef(draft);
  useEffect(() => {
    current.current = draft;
  });
  const change = useCallback(
    (changes) => {
      history.record(current.current, changes, Date.now(), mergeKey(current.current, changes));
      save(changes);
      setVersion((v) => v + 1);
    },
    [history, save],
  );
  const apply = useCallback(
    (step) => {
      if (!step) return;
      save(step);
      setVersion((v) => v + 1);
    },
    [save],
  );
  const undo = useCallback(() => apply(history.undo(current.current)), [apply, history]);
  const redo = useCallback(() => apply(history.redo(current.current)), [apply, history]);
  useEffect(() => {
    const onKey = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const target = event.target;
      if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) undo();
      else if ((key === 'z' && event.shiftKey) || key === 'y') redo();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
  return { change, undo, redo, canUndo: history.canUndo, canRedo: history.canRedo };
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
