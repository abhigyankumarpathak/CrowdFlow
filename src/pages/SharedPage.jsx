import { useMutation, useQuery } from 'convex/react';
import { useMemo, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { AccountLink } from '../components/AccountLink';
import { EventSummary } from '../components/EventSummary';
import { Link } from '../components/Link';
import { ResultsPanel } from '../components/ResultsPanel';
import { StaffingPanel } from '../components/StaffingPanel';
import { VenueEditor } from '../editor/VenueEditor';
import { SEED } from '../lib/defaults';
import { navigate } from '../lib/router';
import { currentComparison } from '../lib/runs';
import { useAction } from '../lib/useAction';
import { useStable } from '../lib/useStable';
import { buildVenue } from '../sim/venue';

const VALID_LINK = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** A plan opened from its view link. Nothing here can change the original. */
export function SharedPage({ token, workspaceId }) {
  const valid = VALID_LINK.test(token);
  const shared = useQuery(api.sharing.view, valid ? { token } : 'skip');
  if (valid && shared === undefined) return <p className="p-6 text-neutral-700">Loading plan…</p>;
  if (!shared) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="text-2xl font-semibold tracking-tight">This link doesn’t work</h1>
        <p className="mt-2">The owner may have turned it off, or part of the link is missing.</p>
        <Link to="/" className="btn mt-4">
          Go to CrowdFlow
        </Link>
      </main>
    );
  }
  return <SharedPlan shared={shared} token={token} workspaceId={workspaceId} />;
}

function SharedPlan({ shared, token, workspaceId }) {
  const copyPlan = useMutation(api.sharing.copy);
  const { busy, error, run } = useAction();
  const [localRun, setLocalRun] = useState(null);
  const settings = useStable(shared.settings);
  const venue = useStable(shared.venue);
  const network = useMemo(
    () => buildVenue(venue, settings.stations, { avoidLines: Boolean(settings.lifelike) }),
    [venue, settings.stations, settings.lifelike],
  );

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-200 bg-white px-4 py-3">
        <Link to="/" className="font-semibold text-blue-800">
          CrowdFlow
        </Link>
        <div className="min-w-48 flex-1">
          <h1 className="text-lg font-semibold break-words">{shared.name}</h1>
          <p className="text-sm text-neutral-600">Shared plan. View only.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => run(async () => navigate(`/plan/${await copyPlan({ workspaceId, token })}`))}
        >
          Save my own copy
        </button>
        <AccountLink />
        <p role="alert" className="w-full text-sm text-red-800 empty:hidden">
          {error}
        </p>
      </header>
      <main className="mx-auto grid max-w-screen-2xl grid-cols-1 gap-4 p-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <EventSummary settings={settings} />
        <div className="grid grid-cols-1 content-start gap-4">
          <StaffingPanel
            settings={settings}
            venue={venue}
            network={network}
            saved={shared.run}
            local={localRun}
            onLocal={setLocalRun}
          />
          <VenueEditor settings={settings} venue={venue} network={network} seed={SEED} />
          <ResultsPanel
            name={shared.name}
            settings={settings}
            venue={venue}
            network={network}
            seed={SEED}
            comparison={currentComparison(localRun, shared.run, settings, venue)}
          />
        </div>
      </main>
    </>
  );
}
