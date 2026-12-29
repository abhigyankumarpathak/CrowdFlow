import { useState } from 'react';
import { ARRIVAL_PATTERNS, evenCounts, intervalMinutes, resizeCounts } from '../sim/arrivals';
import { RANGES, capacityPerHour, settingsProblems } from '../sim/settings';
import { NumberField } from './NumberField';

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
          <StationName name={station.name} onChange={(name) => setStation(i, { name })} />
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
              label="Seconds per visitor"
              value={station.serviceSeconds}
              range={RANGES.serviceSeconds}
              onChange={(serviceSeconds) => setStation(i, { serviceSeconds })}
            />
          </div>
          <p className="text-sm text-neutral-600">
            Serves up to {Math.round(capacityPerHour(station)).toLocaleString()} people per hour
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

function StationName({ name, onChange }) {
  const [text, setText] = useState(name);
  const empty = !text.trim();
  return (
    <label className="block text-sm">
      Station name
      <input
        className="field mt-1"
        value={text}
        maxLength={40}
        aria-invalid={empty}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value.trim()) onChange(e.target.value.trim());
        }}
      />
      {empty && <span className="text-red-800">Enter a name for this station.</span>}
    </label>
  );
}
