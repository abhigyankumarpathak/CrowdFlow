import { useMutation, useQuery } from 'convex/react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { AppHeader } from '../components/AppHeader';
import { Link } from '../components/Link';
import { AddToAccount } from '../components/SharePanel';
import { ImportDialog } from '../components/ImportDialog';
import { VENUE_FILE } from '../lib/venueFile';
import { VenueThumb } from '../components/VenueThumb';
import { messageOf } from '../lib/errors';
import { SCENARIOS, blankEvent } from '../lib/scenarios';

const OWN = {
  key: 'own',
  title: 'Your own event',
  summary: 'An empty room with a door in, a door out and a check-in. Set the size and add your own places.',
  facts: 'Start from scratch',
  make: blankEvent,
};
import { navigate } from '../lib/router';

const lengthText = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function PlansPage({ workspaceId }) {
  const plans = useQuery(api.plans.list, { workspaceId });
  const createPlan = useMutation(api.plans.create);
  const [creating, setCreating] = useState(null);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [dropped, setDropped] = useState('');

  // Dropping a venue file anywhere on the page opens the import with it.
  useEffect(() => {
    const over = (e) => {
      if ([...e.dataTransfer.types].includes('Files')) e.preventDefault();
    };
    const drop = async (e) => {
      const file = e.dataTransfer.files[0];
      if (!file) return;
      e.preventDefault();
      // One byte past the limit is enough for the check to say the file is too large.
      setDropped(await file.slice(0, VENUE_FILE.maxBytes + 1).text());
      setImporting(true);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  async function createImported(plan) {
    const id = await createPlan({ workspaceId, ...plan });
    navigate(`/plan/${id}`);
  }

  const total = plans ? plans.account.length + plans.shared.length + plans.browser.length : 0;

  async function create(scenario) {
    setCreating(scenario.key);
    setError('');
    try {
      const id = await createPlan({ workspaceId, ...scenario.make() });
      navigate(`/plan/${id}`);
    } catch (e) {
      setError(messageOf(e, 'The plan could not be created. Check your connection.'));
      setCreating(null);
    }
  }

  const yours = plans && (
    <>
      {!total && (
        <p className="panel mt-8 text-neutral-700">No plans yet. Each example gives you a working plan to change.</p>
      )}
      <PlanList title="In your account" plans={plans.account} workspaceId={workspaceId} />
      <PlanList title="Shared with you" plans={plans.shared} workspaceId={workspaceId} shared />
      <PlanList
        title={plans.signedIn ? 'Only in this browser' : 'In this browser'}
        plans={plans.browser}
        workspaceId={workspaceId}
      >
        {plans.signedIn && <AddToAccount workspaceId={workspaceId} />}
      </PlanList>
      {!plans.signedIn && (
        <p className="mt-8 max-w-prose text-sm text-neutral-600">
          Without an account, plans stay in this browser, and clearing its data removes your access to them. Create an
          account to open them on other devices and share them.
        </p>
      )}
    </>
  );

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-5xl px-4 pt-10 pb-16">
        <section aria-labelledby="intro-heading" className="max-w-3xl">
          <h1 id="intro-heading" className="text-4xl font-semibold sm:text-5xl">
            See where lines will form before the doors open.
          </h1>
          <p className="mt-4 text-lg text-neutral-700">
            Describe your event, draw the venue and watch a simulated crowd move through it, from above or in 3D.
            CrowdFlow compares every way to share the staff you already have and shows what each one trades off.
          </p>
          <ol className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
            {[
              ['Describe your event', 'How many people, when they come and how many staff you have.'],
              ['Draw the venue', 'Doors, tables and the places people visit, at real size.'],
              ['Compare plans', 'Waits, lines and who doesn’t finish, for each way to share your staff.'],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-neutral-200 text-sm font-semibold"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <span>
                  <strong className="block font-semibold">{title}</strong>
                  <span className="text-neutral-600">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        {total > 0 && yours}
        <section className="mt-12" aria-labelledby="examples-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="examples-heading" className="text-2xl font-semibold">
                Start a new plan
              </h2>
              <p className="mt-1 text-neutral-600">
                Build your own, or open an example and change anything. Examples are estimated layouts, not real venues.
              </p>
            </div>
            <button type="button" className="btn" onClick={() => setImporting(true)}>
              <PictureIcon /> Import from a picture
            </button>
          </div>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[OWN, ...SCENARIOS].map((scenario) => (
              <li key={scenario.key}>
                <ScenarioCard scenario={scenario} creating={creating} onCreate={create} />
              </li>
            ))}
          </ul>
        </section>
        {error && (
          <p role="alert" className="mt-3 text-red-800">
            {error}
          </p>
        )}

        {plans === undefined && <p className="mt-8 text-neutral-700">Loading your plans…</p>}
        {total === 0 && yours}
      </main>
      <ImportDialog
        open={importing}
        initialText={dropped}
        onClose={() => {
          setImporting(false);
          setDropped('');
        }}
        onCreate={createImported}
      />
    </>
  );
}

function PictureIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="2.5" y="4" width="15" height="12" rx="2" />
      <circle cx="7" cy="8.5" r="1.5" />
      <path d="m3 14 4.5-4 3.5 3 2.5-2 3.5 3" strokeLinejoin="round" />
    </svg>
  );
}

/** One way to start: a drawing of its venue, what it is and its size. */
function ScenarioCard({ scenario, creating, onCreate }) {
  const sample = useMemo(() => scenario.make(), [scenario]);
  const { settings, venue } = sample;
  const busy = creating === scenario.key;
  return (
    <button
      type="button"
      className="scenario-card flex h-full w-full flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-3 text-left disabled:opacity-60"
      disabled={creating !== null}
      onClick={() => onCreate(scenario)}
    >
      <VenueThumb venue={venue} stations={settings.stations} />
      <span className="flex flex-1 flex-col gap-1 px-1 pb-1">
        <span className="font-semibold">{busy ? 'Creating plan…' : scenario.title}</span>
        <span className="text-sm text-neutral-700">{scenario.summary}</span>
        <span className="mt-auto pt-1 text-sm text-neutral-500">
          {scenario.facts ??
            `${settings.attendance.toLocaleString()} people · ${settings.totalStaff} staff · ${lengthText(settings.durationMinutes)}`}
        </span>
      </span>
    </button>
  );
}

function PlanList({ title, plans, workspaceId, shared = false, children }) {
  if (!plans.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <div className="mb-4">{children}</div>}
      <ul className="mt-2 grid gap-3">
        {plans.map((plan) => (
          <PlanRow key={plan._id} plan={plan} workspaceId={workspaceId} shared={shared} />
        ))}
      </ul>
    </section>
  );
}

function PlanRow({ plan, workspaceId, shared }) {
  const removePlan = useMutation(api.plans.remove);
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    try {
      await removePlan({ workspaceId, planId: plan._id });
    } catch {
      setFailed(true);
    }
  }

  return (
    <li className="panel flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <Link to={`/plan/${plan._id}`} className="inline-block text-lg font-semibold break-words text-blue-800 underline">
          {plan.name}
        </Link>
        <p className="text-sm text-neutral-600">
          {plan.attendance.toLocaleString()} people, {plan.totalStaff} staff. Changed{' '}
          {dateFormat.format(plan.updatedAt)}{shared && `. Owned by ${plan.owner}`}
        </p>
        {failed && (
          <p role="alert" className="text-sm text-red-800">
            That didn’t work. Try again.
          </p>
        )}
      </div>
      {shared ? (
        <button type="button" className="btn" aria-label={`Leave ${plan.name}`} onClick={remove}>
          Leave
        </button>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Delete ${plan.name}?`}>
          <span className="text-sm">Delete permanently?</span>
          <button type="button" className="btn text-red-800" onClick={remove}>
            Delete plan
          </button>
          <button type="button" className="btn" autoFocus onClick={() => setConfirming(false)}>
            Keep plan
          </button>
        </div>
      ) : (
        <button type="button" className="btn" aria-label={`Delete ${plan.name}`} onClick={() => setConfirming(true)}>
          Delete
        </button>
      )}
    </li>
  );
}
