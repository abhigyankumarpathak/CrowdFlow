import { MAX_STOPS, MAX_VISITOR_GROUPS, RANGES } from '../sim/settings';
import { NumberField } from './NumberField';
import { TextField } from './TextField';

/** Start from the plan as it is: one group, stopping where the shares say. */
function groupsFromStations(stations) {
  return [
    {
      id: crypto.randomUUID(),
      name: 'Everyone',
      share: 100,
      stops: stations.map((s) => ({ places: [s.id], percent: s.visitPercent ?? 100 })),
    },
  ];
}

/**
 * Different kinds of visitors, each with its own path. A stop can list several
 * places that do the same job, such as two food stands; people pick one.
 */
export function VisitorGroupsForm({ settings, onChange }) {
  const groups = settings.visitorGroups;
  const { stations } = settings;
  const nameOf = new Map(stations.map((s) => [s.id, s.name]));
  const setGroups = (visitorGroups) => onChange({ ...settings, visitorGroups });
  const setGroup = (gi, changes) => setGroups(groups.map((g, i) => (i === gi ? { ...g, ...changes } : g)));
  const setStops = (gi, stops) => setGroup(gi, { stops });

  if (!groups?.length) {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-neutral-700">
          Everyone visits the places in the order listed above. Give different visitors their own paths, such as
          families who skip the stage, or students who visit booths.
        </p>
        <button type="button" className="btn justify-self-start" onClick={() => setGroups(groupsFromStations(stations))}>
          Give visitors their own paths
        </button>
      </div>
    );
  }

  function addGroup() {
    const share = Math.floor(100 / (groups.length + 1));
    const others = groups.map((g) => ({ ...g, share: Math.max(0, Math.round((g.share * (100 - share)) / 100)) }));
    // Keep the total at 100 by putting any rounding left over on the first group.
    const leftOver = 100 - share - others.reduce((sum, g) => sum + g.share, 0);
    others[0] = { ...others[0], share: others[0].share + leftOver };
    setGroups([...others, { id: crypto.randomUUID(), name: `Visitors ${groups.length + 1}`, share, stops: [] }]);
  }

  function removeGroup(gi) {
    const rest = groups.filter((_, i) => i !== gi);
    rest[0] = { ...rest[0], share: rest[0].share + groups[gi].share };
    setGroups(rest);
  }

  function move(gi, si, by) {
    const stops = [...groups[gi].stops];
    [stops[si], stops[si + by]] = [stops[si + by], stops[si]];
    setStops(gi, stops);
  }

  return (
    <div className="grid gap-3">
      {groups.map((group, gi) => (
        <fieldset key={group.id} className="grid gap-2 rounded-lg border border-neutral-200 p-3">
          <legend className="px-1 text-sm text-neutral-600">Visitor group {gi + 1}</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <TextField
              label="Name"
              value={group.name}
              maxLength={40}
              onChange={(name) => setGroup(gi, { name })}
              emptyMessage="Enter a name for this group."
            />
            <NumberField compact label="Share (%)" value={group.share} range={RANGES.share} onChange={(share) => setGroup(gi, { share })} />
          </div>
          <ol className="grid gap-2">
            {group.stops.map((stop, si) => (
              <li key={si} className="grid gap-1 rounded-md bg-neutral-50 p-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium">Stop {si + 1}</span>
                  <span className="flex gap-1">
                    <button type="button" className="btn min-h-9 px-2" aria-label={`Move stop ${si + 1} earlier`} disabled={si === 0} onClick={() => move(gi, si, -1)}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn min-h-9 px-2"
                      aria-label={`Move stop ${si + 1} later`}
                      disabled={si === group.stops.length - 1}
                      onClick={() => move(gi, si, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn min-h-9 px-2"
                      aria-label={`Remove stop ${si + 1}`}
                      onClick={() => setStops(gi, group.stops.filter((_, i) => i !== si))}
                    >
                      Remove
                    </button>
                  </span>
                </div>
                <fieldset>
                  <legend className="text-sm text-neutral-700">
                    {stop.places.length > 1 ? 'One of these, whichever looks quicker' : 'Place'}
                  </legend>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {stations.map((s) => {
                      const on = stop.places.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={on}
                          className={`btn min-h-9 px-3 ${on ? 'btn-on' : ''}`}
                          disabled={on && stop.places.length === 1}
                          onClick={() => {
                            const places = on ? stop.places.filter((id) => id !== s.id) : [...stop.places, s.id];
                            setStops(gi, group.stops.map((x, i) => (i === si ? { ...x, places } : x)));
                          }}
                        >
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <NumberField
                  compact
                  label="Of this group, who make this stop (%)"
                  value={stop.percent}
                  range={RANGES.visitPercent}
                  hint={stop.percent < 100 ? 'Optional: each group decides at random.' : 'Everyone in this group stops here.'}
                  onChange={(percent) => setStops(gi, group.stops.map((x, i) => (i === si ? { ...x, percent } : x)))}
                />
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn"
              disabled={group.stops.length >= MAX_STOPS}
              onClick={() => setStops(gi, [...group.stops, { places: [stations[0].id], percent: 100 }])}
            >
              Add a stop
            </button>
            {groups.length > 1 && (
              <button type="button" className="btn text-red-800" onClick={() => removeGroup(gi)}>
                Remove {group.name}
              </button>
            )}
          </div>
          {group.stops.length > 0 && (
            <p className="text-sm text-neutral-600">
              Path: {group.stops.map((s) => s.places.map((id) => nameOf.get(id)).join(' or ')).join(', then ')}
            </p>
          )}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={groups.length >= MAX_VISITOR_GROUPS} onClick={addGroup}>
          Add a visitor group
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const next = { ...settings };
            delete next.visitorGroups;
            onChange(next);
          }}
        >
          Use one path for everyone
        </button>
      </div>
    </div>
  );
}
