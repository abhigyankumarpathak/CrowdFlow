import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../convex/_generated/api';
import { AccountLink } from '../components/AccountLink';
import { Link } from '../components/Link';
import { AddToAccount } from '../components/SharePanel';
import { messageOf } from '../lib/errors';
import { SCENARIOS, blankEvent } from '../lib/scenarios';

const OWN = {
  key: 'own',
  title: 'Your own event',
  summary: 'An empty room with a door in, a door out and a check-in. Set the size and add your own places.',
  make: blankEvent,
};
import { navigate } from '../lib/router';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function PlansPage({ workspaceId }) {
  const plans = useQuery(api.plans.list, { workspaceId });
  const createPlan = useMutation(api.plans.create);
  const [creating, setCreating] = useState(null);
  const [error, setError] = useState('');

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

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <p className="font-semibold text-blue-800">CrowdFlow</p>
        <AccountLink />
      </div>
      <h1 className="mt-1 text-4xl leading-tight font-semibold tracking-tight">Your event plans</h1>
      <p className="mt-2 max-w-prose text-neutral-700">
        See where lines will form, and how to share your staff, before the doors open.
      </p>
      <section className="mt-6" aria-labelledby="examples-heading">
        <h2 id="examples-heading" className="text-lg font-semibold">
          Start a new plan
        </h2>
        <p className="text-sm text-neutral-600">
          Build your own, or start from an example and change anything, including the venue size. Examples are
          estimates, not real venues.
        </p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {[OWN, ...SCENARIOS].map((scenario) => (
            <li key={scenario.key}>
              <button
                type="button"
                className="scenario-card flex h-full w-full flex-col items-start gap-1 rounded-xl border border-neutral-200 bg-white p-4 text-left disabled:opacity-60"
                disabled={creating !== null}
                onClick={() => create(scenario)}
              >
                <span className="font-semibold text-blue-800">
                  {creating === scenario.key ? 'Creating plan…' : scenario.title}
                </span>
                <span className="text-sm text-neutral-700">{scenario.summary}</span>
              </button>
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
      {plans && !total && (
        <p className="panel mt-8 text-neutral-700">No plans yet. Each example gives you a working plan to change.</p>
      )}
      {plans && (
        <>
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
      )}
    </main>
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
        <Link to={`/plan/${plan._id}`} className="text-lg font-semibold break-words text-blue-800 underline">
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
