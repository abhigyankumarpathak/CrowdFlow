import { ARRIVAL_PATTERNS, evenCounts, intervalMinutes, resizeCounts } from '../sim/arrivals';
import { RANGES, capacityPerHour, settingsProblems, turnsPerHour } from '../sim/settings';
import { NumberField } from './NumberField';
import { CheckField } from './CheckField';
import { TextField } from './TextField';

const HINTS = {
  steady: 'People arrive evenly. Arrivals stop for the last 10% of the event.',
  early: 'Most people arrive near the start. Arrivals stop for the last 10% of the event.',
  waves: 'Three busy periods. Arrivals stop for the last 10% of the event.',
  custom: 'Enter how many people arrive in each period.',
};

const clock = (minutes) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

export function EventForm({ settings, onChange }) {
  const custom = settings.arrivalPattern === 'custom';
  const problems = settingsProblems(settings);
  const step = intervalMinutes(settings.durationMinutes);
  const set = (changes) => onChange({ ...settings, ...changes });

  function setCounts(customArrivals, extra = {}) {
    const total = customArrivals.reduce((sum, n) => sum + n, 0);
    const attendance = Math.min(RANGES.attendance[1], Math.max(RANGES.attendance[0], total));
    set({ ...extra, customArrivals, attendance });
  }

  function setDuration(durationMinutes) {
    if (custom) setCounts(resizeCounts(settings.customArrivals, durationMinutes), { durationMinutes });
    else set({ durationMinutes });
  }

  function setPattern(arrivalPattern) {
    if (arrivalPattern === 'custom') {
      setCounts(evenCounts(settings.attendance, settings.durationMinutes), { arrivalPattern });
    } else set({ arrivalPattern, customArrivals: [] });
  }

  function setPatience(on) {
    const next = { ...settings, patienceMinutes: 20 };
    if (!on) delete next.patienceMinutes;
    onChange(next);
  }

  function setStation(index, changes) {
    set({ stations: settings.stations.map((s, i) => (i === index ? { ...s, ...changes } : s)) });
  }

  return (
    <section className="panel grid gap-4 self-start" aria-labelledby="event-heading">
      <h2 id="event-heading" className="text-lg font-semibold">
        Event
      </h2>
      {custom ? (
        <p className="text-sm">
          <span className="font-medium">Expected attendance:</span> {settings.attendance.toLocaleString()}, from your
          counts below
        </p>
      ) : (
        <NumberField
          label="Expected attendance"
          value={settings.attendance}
          range={RANGES.attendance}
          onChange={(attendance) => set({ attendance })}
        />
      )}
      <NumberField
        label="Event length in minutes"
        value={settings.durationMinutes}
        range={RANGES.durationMinutes}
        onChange={setDuration}
      />
      <div>
        <label htmlFor="pattern" className="block text-sm font-medium">
          How people arrive
        </label>
        <select
          id="pattern"
          className="field mt-1"
          value={settings.arrivalPattern}
          onChange={(e) => setPattern(e.target.value)}
        >
          {Object.entries(ARRIVAL_PATTERNS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-sm text-neutral-600">{HINTS[settings.arrivalPattern]}</p>
      </div>
      {custom && (
        <fieldset>
          <legend className="text-sm font-medium">Arrivals every {step} minutes</legend>
          <div className="mt-1 grid grid-cols-2 gap-x-3">
            {settings.customArrivals.map((count, i) => (
              <NumberField
                key={i}
                compact
                label={`${clock(i * step)} to ${clock(Math.min(settings.durationMinutes, (i + 1) * step))}`}
                value={count}
                range={RANGES.arrivals}
                onChange={(n) => setCounts(settings.customArrivals.map((c, j) => (j === i ? n : c)))}
              />
            ))}
          </div>
        </fieldset>
      )}

      <CheckField
        label="Some people give up on long lines"
        checked={Boolean(settings.patienceMinutes)}
        onChange={setPatience}
      />
      {settings.patienceMinutes && (
        <NumberField
          label="Average minutes before giving up"
          value={settings.patienceMinutes}
          range={RANGES.patienceMinutes}
          hint="Patience varies. People may also skip a station when its line looks too long."
          onChange={(patienceMinutes) => set({ patienceMinutes })}
        />
      )}

      <h2 className="border-t border-neutral-200 pt-4 text-lg font-semibold">Staff</h2>
      <NumberField
        label="Total staff"
        value={settings.totalStaff}
        range={RANGES.totalStaff}
        onChange={(totalStaff) => set({ totalStaff })}
      />
      {settings.stations.map((station, i) => (
        <fieldset key={station.id} className="rounded-lg border border-neutral-200 p-3">
          <legend className="px-1 text-sm text-neutral-600">Stop {i + 1}</legend>
          <TextField
            label="Station name"
            value={station.name}
            maxLength={40}
            onChange={(name) => setStation(i, { name })}
            emptyMessage="Enter a name for this station."
          />
          <div className="mt-2 grid grid-cols-2 gap-3">
            <NumberField
              compact
              label="Staff"
              value={station.staff}
              range={RANGES.staff}
              onChange={(staff) => setStation(i, { staff })}
            />
            <NumberField
              compact
              label={station.groupsTogether ? 'Seconds per group' : 'Seconds per visitor'}
              value={station.serviceSeconds}
              range={RANGES.serviceSeconds}
              onChange={(serviceSeconds) => setStation(i, { serviceSeconds })}
            />
          </div>
          {settings.stations.length > 1 && (
            <NumberField
              compact
              label="Visitors who stop here (%)"
              value={station.visitPercent ?? 100}
              range={RANGES.visitPercent}
              hint={(station.visitPercent ?? 100) < 100 ? 'Each group decides at random.' : 'Everyone stops here.'}
              onChange={(visitPercent) => setStation(i, { visitPercent })}
            />
          )}
          <CheckField
            label="Serve families and groups together"
            checked={Boolean(station.groupsTogether)}
            onChange={(groupsTogether) => setStation(i, { groupsTogether })}
          />
          <p className="mt-1 text-sm text-neutral-600">
            {station.groupsTogether
              ? `Serves up to ${Math.round(turnsPerHour(station)).toLocaleString()} groups per hour, or about ${Math.round(capacityPerHour(station)).toLocaleString()} people`
              : `Serves up to ${Math.round(capacityPerHour(station)).toLocaleString()} people per hour`}
          </p>
        </fieldset>
      ))}
      {problems.length > 0 && (
        <ul role="alert" className="grid gap-1 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
