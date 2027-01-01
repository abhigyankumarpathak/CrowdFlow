import { PLACE_KINDS, categoryItem, defaultsFor, kindOf, placeColor } from '../sim/places';
import { RANGES, capacityPerHour, turnsPerHour } from '../sim/settings';
import { same } from '../lib/same';
import { CheckField } from './CheckField';
import { NumberField } from './NumberField';
import { TextField } from './TextField';

/**
 * The settings of one place. Which fields appear depends on the kind of place:
 * only places served by staff have staff.
 */
export function PlaceFields({ station, index, settings, onChange, onAddAnother }) {
  const kind = kindOf(station);
  const item = categoryItem(station.category);
  const fresh = item ? defaultsFor(station) : null;
  const changed = fresh && !same(fresh, { ...station, staff: fresh.staff });
  const showPercent = settings.stations.length > 1 && !settings.visitorGroups?.length;
  const set = (changes) => onChange({ ...station, ...changes });
  // Places people use instead of this one, because a visitor path lists them as one stop.
  const names = new Map(settings.stations.map((s) => [s.id, s.name]));
  const sameJob = new Set();
  for (const g of settings.visitorGroups ?? []) {
    for (const stop of g.stops) if (stop.places.includes(station.id)) for (const id of stop.places) sameJob.add(id);
  }
  sameJob.delete(station.id);

  return (
    <fieldset className="rounded-lg border border-neutral-200 p-3">
      <legend className="flex items-center gap-1.5 px-1 text-sm text-neutral-600">
        <span className="size-2.5 rounded-sm" style={{ background: placeColor(station) }} aria-hidden="true" />
        {settings.visitorGroups?.length ? '' : `Stop ${index + 1} · `}
        {item?.label ?? PLACE_KINDS[kind].label}
      </legend>
      <TextField
        label="Name"
        value={station.name}
        maxLength={40}
        onChange={(name) => set({ name })}
        emptyMessage="Enter a name for this place."
      />
      <div className="mt-2 grid grid-cols-2 gap-3">
        {kind === 'staffed' && (
          <>
            <NumberField
              compact
              label="Staff"
              value={station.staff}
              range={RANGES.staff}
              onChange={(staff) => set({ staff })}
              zeroMessage="A place served by staff needs at least 1 person. To leave it out, delete it from the floor plan."
            />
            <NumberField
              compact
              label={station.groupsTogether ? 'Seconds per group' : 'Seconds per visitor'}
              value={station.serviceSeconds}
              range={RANGES.serviceSeconds}
              onChange={(serviceSeconds) => set({ serviceSeconds })}
            />
          </>
        )}
        {kind === 'self' && (
          <>
            <NumberField compact label="Used at once" value={station.spots ?? 1} range={RANGES.spots} onChange={(spots) => set({ spots })} />
            <NumberField
              compact
              label="Seconds per use"
              value={station.serviceSeconds}
              range={RANGES.serviceSeconds}
              onChange={(serviceSeconds) => set({ serviceSeconds })}
            />
          </>
        )}
        {kind === 'stay' && (
          <>
            <NumberField compact label="People at once" value={station.spots ?? 1} range={RANGES.spots} onChange={(spots) => set({ spots })} />
            <NumberField
              compact
              label="Minutes people stay"
              value={Math.max(1, Math.round(station.serviceSeconds / 60))}
              range={[1, RANGES.staySeconds[1] / 60]}
              onChange={(minutes) => set({ serviceSeconds: minutes * 60 })}
            />
          </>
        )}
        {kind === 'scheduled' && (
          <>
            <NumberField
              compact
              label="Starts at minute"
              value={station.startMinute}
              range={[0, settings.durationMinutes - 1]}
              onChange={(startMinute) => set({ startMinute })}
            />
            <NumberField
              compact
              label="Ends at minute"
              value={station.endMinute}
              range={[1, settings.durationMinutes]}
              onChange={(endMinute) => set({ endMinute })}
            />
            <NumberField compact label="Room for" value={station.spots ?? 1} range={RANGES.spots} onChange={(spots) => set({ spots })} />
          </>
        )}
      </div>
      {showPercent && (
        <NumberField
          compact
          label="Visitors who stop here (%)"
          value={station.visitPercent ?? 100}
          range={RANGES.visitPercent}
          hint={(station.visitPercent ?? 100) < 100 ? 'Each group decides at random.' : 'Everyone stops here.'}
          onChange={(visitPercent) => set({ visitPercent })}
        />
      )}
      {kind === 'staffed' && (
        <CheckField
          label="Serve families and groups together"
          checked={Boolean(station.groupsTogether)}
          onChange={(groupsTogether) => set({ groupsTogether })}
        />
      )}
      <p className="mt-1 text-sm text-neutral-600">{capacityText(station, kind)}</p>
      {sameJob.size > 0 && (
        <p className="mt-1 text-sm text-neutral-700">
          People use this or {[...sameJob].map((id) => names.get(id)).join(' or ')}, whichever looks quicker.
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {onAddAnother && kind !== 'scheduled' && (
          <button type="button" className="btn min-h-9 px-3" disabled={settings.stations.length >= 12} onClick={() => onAddAnother(station.id)}>
            <span aria-hidden="true">+</span> Add another {station.name.replace(/ \d+$/, '')}
          </button>
        )}
        {changed && (
          <button type="button" className="btn min-h-9 px-3" onClick={() => onChange(fresh)}>
            Reset to default
          </button>
        )}
      </div>
    </fieldset>
  );
}

function capacityText(station, kind) {
  const people = (n) => Math.round(n).toLocaleString();
  if (kind === 'scheduled') {
    return `Runs from minute ${station.startMinute} to ${station.endMinute}. People leave together when it ends.`;
  }
  if (kind === 'staffed' && station.groupsTogether) {
    return `Serves up to ${people(turnsPerHour(station))} groups per hour, or about ${people(capacityPerHour(station))} people`;
  }
  const verb = kind === 'staffed' ? 'Serves' : 'Takes';
  return `${verb} up to ${people(capacityPerHour(station))} people per hour`;
}
