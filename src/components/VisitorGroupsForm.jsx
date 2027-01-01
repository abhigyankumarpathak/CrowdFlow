import { useState } from 'react';
import { groupsFromStations } from '../editor/objects';
import { MAX_STOPS, MAX_VISITOR_GROUPS, RANGES } from '../sim/settings';
import { NumberField } from './NumberField';
import { TextField } from './TextField';

/**
 * Different kinds of visitors, each with its own path. A stop can list several
 * places that do the same job, such as two food stands; people pick one.
 */
export function VisitorGroupsForm({ settings, onChange }) {
  // One group open at a time; the others fold into a line each.
  const [open, setOpen] = useState(0);
  // In the open group, one stop open for editing at a time; the rest read as one line each.
  const [openStop, setOpenStop] = useState(null);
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
          Everyone visits the places in the order listed under Places. Give different visitors their own paths, such as
          families who skip the stage, or students who visit booths.
        </p>
        <button
          type="button"
          className="btn justify-self-start"
          onClick={() => setGroups(groupsFromStations(stations))}
        >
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
    // Start from the first group's stops, so the plan keeps working; change what differs.
    const stops = (groups[0]?.stops ?? []).map((stop) => ({ ...stop, places: [...stop.places] }));
    setGroups([...others, { id: crypto.randomUUID(), name: `Visitors ${groups.length + 1}`, share, stops }]);
    setOpen(groups.length);
  }

  function removeGroup(gi) {
    const rest = groups.filter((_, i) => i !== gi);
    rest[0] = { ...rest[0], share: rest[0].share + groups[gi].share };
    setGroups(rest);
    setOpen(0);
  }

  function move(gi, si, by) {
    const stops = [...groups[gi].stops];
    [stops[si], stops[si + by]] = [stops[si + by], stops[si]];
    setStops(gi, stops);
  }

  return (
    <div className="grid gap-3">
      {groups.map((group, gi) => (
        <div key={group.id} className="rounded-lg border border-neutral-200">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm"
            aria-expanded={gi === open}
            onClick={() => {
              setOpen(gi === open ? -1 : gi);
              setOpenStop(null);
            }}
          >
            <span className="min-w-0">
              <span className="font-medium">{group.name || `Visitor group ${gi + 1}`}</span>
              <span className="text-neutral-600">
                {' '}
                · {group.share}% · {group.stops.length} {group.stops.length === 1 ? 'stop' : 'stops'}
              </span>
            </span>
            <span
              className={`text-neutral-500 transition-transform motion-reduce:transition-none ${gi === open ? 'rotate-90' : ''}`}
              aria-hidden="true"
            >
              ›
            </span>
          </button>
          {gi === open && (
            <fieldset className="grid gap-2 border-t border-neutral-200 p-3">
              <legend className="sr-only">Visitor group {gi + 1}</legend>
              <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
                <TextField
                  label="Name"
                  value={group.name}
                  maxLength={40}
                  onChange={(name) => setGroup(gi, { name })}
                  emptyMessage="Enter a name for this group."
                />
                <NumberField
                  compact
                  label="Share (%)"
                  value={group.share}
                  range={RANGES.share}
                  onChange={(share) => setGroup(gi, { share })}
                />
              </div>
              <ol className="grid gap-1.5">
                {group.stops.map((stop, si) => {
                  const editing = openStop === si;
                  const where = stop.places.map((id) => nameOf.get(id)).join(' or ');
                  return (
                    <li key={si} className="rounded-md bg-neutral-50">
                      <div className="flex items-center gap-1 p-1">
                        <button
                          type="button"
                          className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-sm"
                          aria-expanded={editing}
                          onClick={() => setOpenStop(editing ? null : si)}
                        >
                          <span className="w-5 shrink-0 text-neutral-600 tabular-nums">{si + 1}.</span>
                          <span className="min-w-0 flex-1">
                            <span className="font-medium">{where}</span>
                            <span className="text-neutral-600">
                              {' '}
                              · {stop.percent < 100 ? `${stop.percent}% stop here` : 'everyone'}
                            </span>
                          </span>
                          <span
                            className={`text-neutral-500 transition-transform motion-reduce:transition-none ${editing ? 'rotate-90' : ''}`}
                            aria-hidden="true"
                          >
                            ›
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn min-h-9 px-2"
                          aria-label={`Move stop ${si + 1} earlier`}
                          disabled={si === 0}
                          onClick={() => {
                            move(gi, si, -1);
                            if (editing) setOpenStop(si - 1);
                          }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn min-h-9 px-2"
                          aria-label={`Move stop ${si + 1} later`}
                          disabled={si === group.stops.length - 1}
                          onClick={() => {
                            move(gi, si, 1);
                            if (editing) setOpenStop(si + 1);
                          }}
                        >
                          ↓
                        </button>
                      </div>
                      {editing && (
                        <div className="grid gap-2 border-t border-neutral-200 p-2">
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
                                      const places = on
                                        ? stop.places.filter((id) => id !== s.id)
                                        : [...stop.places, s.id];
                                      setStops(
                                        gi,
                                        group.stops.map((x, i) => (i === si ? { ...x, places } : x)),
                                      );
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
                            hint={
                              stop.percent < 100
                                ? 'Optional: each group decides at random.'
                                : 'Everyone in this group stops here.'
                            }
                            onChange={(percent) =>
                              setStops(
                                gi,
                                group.stops.map((x, i) => (i === si ? { ...x, percent } : x)),
                              )
                            }
                          />
                          <button
                            type="button"
                            className="btn justify-self-start text-red-800"
                            onClick={() => {
                              setStops(
                                gi,
                                group.stops.filter((_, i) => i !== si),
                              );
                              setOpenStop(null);
                            }}
                          >
                            Remove stop {si + 1}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn"
                  disabled={group.stops.length >= MAX_STOPS}
                  onClick={() => {
                    setStops(gi, [...group.stops, { places: [stations[0].id], percent: 100 }]);
                    setOpenStop(group.stops.length);
                  }}
                >
                  Add a stop
                </button>
                {groups.length > 1 && (
                  <button type="button" className="btn text-red-800" onClick={() => removeGroup(gi)}>
                    Remove {group.name}
                  </button>
                )}
              </div>
            </fieldset>
          )}
        </div>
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
