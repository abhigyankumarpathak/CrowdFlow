import { ARRIVAL_PATTERNS, evenCounts, intervalMinutes, resizeCounts } from '../sim/arrivals';
import { CROWDS } from '../sim/behavior';
import { isStaffed } from '../sim/places';
import { BehaviorFields } from './BehaviorFields';
import { RANGES, settingsProblems } from '../sim/settings';
import { CheckField } from './CheckField';
import { NumberField } from './NumberField';
import { PlaceFields } from './PlaceFields';
import { VisitorGroupsForm } from './VisitorGroupsForm';

const HINTS = {
  steady: 'People arrive evenly. Arrivals stop for the last 10% of the event.',
  early: 'Most people arrive near the start. Arrivals stop for the last 10% of the event.',
  waves: 'Three busy periods. Arrivals stop for the last 10% of the event.',
  custom: 'Enter how many people arrive in each period.',
};

const clock = (minutes) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

export function EventForm({ settings, onChange, onAddAnother }) {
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

  function setLifelike(on) {
    // Off removes only the switch, so the crowd and numbers chosen come back when it is turned on again.
    const next = { ...settings, lifelike: true };
    if (!on) delete next.lifelike;
    onChange(next);
  }

  function setPatience(on) {
    const next = { ...settings, patienceMinutes: 20 };
    if (!on) delete next.patienceMinutes;
    onChange(next);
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

      <NumberField
        label="Places open at minute"
        value={settings.opensAtMinute ?? 0}
        range={[0, settings.durationMinutes - 1]}
        hint={
          settings.opensAtMinute
            ? `People who arrive in the first ${settings.opensAtMinute} minutes wait in line until then.`
            : 'Everything is open from the start. Set a later time if people line up before the doors open.'
        }
        onChange={(opensAtMinute) => {
          const next = { ...settings, opensAtMinute };
          if (!opensAtMinute) delete next.opensAtMinute;
          onChange(next);
        }}
      />

      <h2 className="border-t border-neutral-200 pt-4 text-lg font-semibold">Visitors</h2>
      <CheckField label="Lifelike visitors" checked={Boolean(settings.lifelike)} onChange={setLifelike} />
      <p className="-mt-3 text-sm text-neutral-600">
        {settings.lifelike
          ? 'People judge lines by how long they look, give up or come back later, stop at booths, skip things and leave for real reasons.'
          : 'Off: everyone follows their path and waits their turn. Turn on for people who behave more like real visitors.'}
      </p>
      {settings.lifelike && (
        <>
          <div>
            <label htmlFor="crowd" className="block text-sm font-medium">
              Who comes
            </label>
            <select id="crowd" className="field mt-1" value={settings.crowd ?? 'mixed'} onChange={(e) => set({ crowd: e.target.value })}>
              {Object.entries(CROWDS).map(([key, c]) => (
                <option key={key} value={key}>
                  {c.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-sm text-neutral-600">{CROWDS[settings.crowd ?? 'mixed'].hint}</p>
          </div>
          <CheckField
            label="Restrooms, hunger, thirst and tiredness"
            checked={Boolean(settings.needs)}
            onChange={(needs) => set({ needs })}
          />
          <details className="group rounded-lg border border-neutral-200">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between px-3 text-sm font-medium select-none">
              Behavior numbers{settings.behavior ? ` (${Object.keys(settings.behavior).length} changed)` : ''}
              <span className="text-neutral-500 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">
                ›
              </span>
            </summary>
            <div className="border-t border-neutral-200 p-3">
              <BehaviorFields
                changes={settings.behavior}
                onChange={(behavior) => {
                  const next = { ...settings, behavior };
                  if (!behavior) delete next.behavior;
                  onChange(next);
                }}
              />
            </div>
          </details>
        </>
      )}
      {!settings.lifelike && (
        <CheckField
          label="Some people give up on long lines"
          checked={Boolean(settings.patienceMinutes)}
          onChange={setPatience}
        />
      )}
      {!settings.lifelike && settings.patienceMinutes && (
        <NumberField
          label="Average minutes before giving up"
          value={settings.patienceMinutes}
          range={RANGES.patienceMinutes}
          hint="Patience varies. People may also skip a station when its line looks too long."
          onChange={(patienceMinutes) => set({ patienceMinutes })}
        />
      )}

      <h2 className="border-t border-neutral-200 pt-4 text-lg font-semibold">Places and staff</h2>
      {settings.stations.some(isStaffed) ? (
        <NumberField
          label="Total staff"
          value={settings.totalStaff}
          range={RANGES.totalStaff}
          hint="Only places served by staff use the staff total."
          onChange={(totalStaff) => set({ totalStaff })}
        />
      ) : (
        <p className="text-sm text-neutral-700">None of these places needs staff.</p>
      )}
      {settings.stations.map((station, i) => (
        <PlaceFields
          key={station.id}
          station={station}
          index={i}
          settings={settings}
          onAddAnother={onAddAnother}
          onChange={(next) => set({ stations: settings.stations.map((s, j) => (j === i ? next : s)) })}
        />
      ))}
      <p className="text-sm text-neutral-600">
        Add or remove places on the floor plan. A second check-in, pickup or food stand works alongside the first: people
        use whichever looks quicker.
      </p>

      <details className="group rounded-lg border border-neutral-200" open={Boolean(settings.visitorGroups?.length)}>
        <summary className="flex min-h-11 cursor-pointer items-center justify-between px-3 text-sm font-medium select-none">
          Visitor paths
          <span className="text-neutral-500 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">
            ›
          </span>
        </summary>
        <div className="border-t border-neutral-200 p-3">
          <VisitorGroupsForm settings={settings} onChange={onChange} />
        </div>
      </details>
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
