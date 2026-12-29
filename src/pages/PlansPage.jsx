import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../convex/_generated/api';
import { Link } from '../components/Link';
import { exampleSettings, exampleVenue } from '../lib/defaults';
import { navigate } from '../lib/router';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function PlansPage({ workspaceId }) {
  const plans = useQuery(api.plans.list, { workspaceId });
  const createPlan = useMutation(api.plans.create);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function create() {
    setCreating(true);
    setError('');
    try {
      const id = await createPlan({
        workspaceId,
        name: 'Food distribution',
        settings: exampleSettings(),
        venue: exampleVenue(),
      });
      navigate(`/plan/${id}`);
    } catch (e) {
      setError(typeof e.data === 'string' ? e.data : 'The plan could not be created. Check your connection.');
      setCreating(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <p className="font-semibold text-blue-800">CrowdFlow</p>
      <h1 className="mt-1 text-4xl leading-tight font-semibold tracking-tight">Your event plans</h1>
      <p className="mt-2 max-w-prose text-neutral-700">
        See where lines will form, and how to share your staff between stations, before the doors open.
      </p>
      <button type="button" className="btn btn-primary mt-6" disabled={creating} onClick={create}>
        {creating ? 'Creating plan…' : 'New plan from food distribution example'}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-red-800">
          {error}
        </p>
      )}

      <section className="mt-8" aria-label="Saved plans">
        {plans === undefined && <p className="text-neutral-700">Loading your plans…</p>}
        {plans?.length === 0 && (
          <p className="panel text-neutral-700">No plans yet. The example gives you a working plan to change.</p>
        )}
        {plans?.length > 0 && (
          <ul className="grid gap-3">
            {plans.map((plan) => (
              <PlanRow key={plan._id} plan={plan} workspaceId={workspaceId} />
            ))}
          </ul>
        )}
      </section>
      <p className="mt-8 text-sm text-neutral-600">
        Plans are linked to this browser. Clearing its data removes your access to them. Please don’t enter personal
        information.
      </p>
    </main>
  );
}

function PlanRow({ plan, workspaceId }) {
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
          {dateFormat.format(plan.updatedAt)}
        </p>
        {failed && (
          <p role="alert" className="text-sm text-red-800">
            This plan could not be deleted. Try again.
          </p>
        )}
      </div>
      {confirming ? (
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
