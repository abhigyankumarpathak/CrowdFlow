import { categoryItem } from '../sim/places';

const KINDS = { adult: 'Adult', child: 'Child', older: 'Older adult' };
const NEEDS = { restroom: 'Find a restroom', food: 'Get something to eat', drink: 'Get a drink', rest: 'Sit down and rest' };

const minutes = (seconds) => `${Math.max(0, Math.round(seconds / 60))} min`;

const clockText = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};

/** What a person is doing right now, in plain words. */
function statusText(person, simulation, names) {
  const group = person.group;
  const home = person.homeGroup ?? group;
  const at = names[group.stop] ?? 'the next place';
  switch (person.state) {
    case 'coming':
      return `Not here yet. Arrives at ${clockText(group.arrival)}.`;
    case 'waiting':
      return `In line at ${at}`;
    case 'served':
      return simulation.stations[group.stop]?.kind === 'staffed' ? `Being served at ${at}` : `At ${at}`;
    case 'gathering':
      return `Done at ${at}, getting ready to move on`;
    case 'leaving':
      return home.life?.reason ? `Heading out: ${home.life.reason}` : 'Heading out';
    case 'gone':
      if (person.finishedAt !== null) return `Finished at ${clockText(person.finishedAt)}`;
      return `Left early${home.life?.reason ? `: ${home.life.reason}` : home.gaveUp ? ': gave up on a line' : ''}`;
    default:
      if (home.life?.goal?.idle) return 'Waiting nearby to try again';
      return `Walking to ${at}`;
  }
}

function goalText(life, names, stop) {
  const goal = life.goal;
  if (!goal) return life.reason ? 'Go home' : 'Nothing planned';
  if (goal.need) return NEEDS[goal.need] ?? 'Meet a need';
  if (goal.idle) return 'Wait for a line to get shorter';
  if (goal.browse) return 'Look around the booths';
  const where = names[stop];
  if (!where) return 'Go to the next stop';
  return `${goal.booth ? 'Visit' : 'Go to'} ${where}`;
}

/** The person being followed: who they are, what they are doing and why. */
export function PersonPanel({ person, simulation, settings, onClose }) {
  const names = settings.stations.map((s) => s.name);
  const home = person.homeGroup ?? person.group;
  const life = home.life;
  const visitorGroup = settings.visitorGroups?.[home.visitorGroup]?.name;
  const size = home.members.length;
  const now = simulation.time;

  const traits = [];
  if (life) {
    const interests = Object.entries(life.interest)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([c]) => categoryItem(c)?.label ?? c);
    traits.push(['Patience', `About ${minutes(life.patience)}, more for places they need`]);
    traits.push(['Style', life.wanders ? 'Wanders and browses' : 'Plans ahead']);
    traits.push(['Most wants', interests.join(', ')]);
    traits.push(['Time they have', minutes(life.timeBudget)]);
    if (settings.needs) {
      traits.push(['Energy', `${Math.round(life.energy * 100)}%`]);
      const due = Math.min(...home.members.map((p) => p.restroomDue ?? Infinity));
      if (Number.isFinite(due)) traits.push(['Restroom', due <= now ? 'Needs to go now' : `In about ${minutes(due - now)}`]);
    }
    traits.push(['Booth stops', String(life.stops)]);
    traits.push(['Bad waits', String(Math.round(life.frustration))]);
  }

  return (
    <section className="mt-3 rounded-lg border border-neutral-300 bg-white p-3" aria-labelledby="person-heading" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="person-heading" className="text-base font-semibold">
          Following person {person.id + 1}
        </h3>
        <button type="button" className="btn" onClick={onClose}>
          Stop following
        </button>
      </div>
      <p className="mt-1 text-sm text-neutral-700">
        {KINDS[person.kind] ?? 'Person'}, {size === 1 ? 'alone' : `in a group of ${size}`}
        {visitorGroup ? ` · ${visitorGroup}` : ''}
      </p>
      <p className="mt-2 text-sm font-medium">{statusText(person, simulation, names)}</p>

      {life ? (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="text-sm font-semibold">About them</h4>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
              <dt className="text-neutral-600">Trying to</dt>
              <dd>{person.state === 'gone' ? 'Nothing, they have left' : goalText(life, names, person.group.stop)}</dd>
              {traits.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-neutral-600">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h4 className="text-sm font-semibold">Last decisions</h4>
            {life.log.length ? (
              <ol className="mt-1 grid gap-1 text-sm">
                {[...life.log].reverse().map((entry, i) => (
                  <li key={`${entry.at}-${i}`} className="flex gap-2">
                    <span className="tabular-nums text-neutral-600">{clockText(entry.at)}</span>
                    <span>{entry.text}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-sm text-neutral-600">No decisions yet.</p>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-neutral-600">
          Turn on Lifelike visitors in Visitors to see this person’s traits, needs and reasons for each choice.
        </p>
      )}
    </section>
  );
}
