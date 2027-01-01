import { useState } from 'react';
import { ARRIVAL_PATTERNS, evenCounts, intervalMinutes, resizeCounts } from '../sim/arrivals';
import { isStaffed } from '../sim/places';
import { RANGES, settingsProblems } from '../sim/settings';
import { VisitorOptions } from './VisitorOptions';
import { NumberField } from './NumberField';
import { PlaceList } from './PlaceList';
import { Tabs } from './Tabs';
import { VisitorGroupsForm } from './VisitorGroupsForm';

const HINTS = {
  steady: 'People arrive evenly. Arrivals stop for the last 10% of the event.',
  early: 'Most people arrive near the start. Arrivals stop for the last 10% of the event.',
  waves: 'Three busy periods. Arrivals stop for the last 10% of the event.',
  custom: 'Enter how many people arrive in each period.',
};

/** Which tab a problem belongs to, so that tab can show a red dot. */
function tabOf(problem) {
  if (/arrival|open before/i.test(problem)) return 'event';
  if (/Visitor group|Give “/.test(problem)) return 'paths';
  return 'places';
}

const clock = (minutes) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

export function EventForm({ settings, onChange, onAddAnother }) {
  const [tab, setTab] = useState('event');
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

  const alerts = new Set(problems.map(tabOf));
  const tabs = [
    { id: 'event', label: 'Event', alert: alerts.has('event') },
    { id: 'visitors', label: 'Visitors' },
    { id: 'places', label: 'Places', alert: alerts.has('places') },
    { id: 'paths', label: 'Paths', alert: alerts.has('paths') },
  ];

  // One part at a time, in a column that stays in view beside the venue on wide screens.
  return (
    <section
      className="panel flex flex-col gap-3 self-start lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)]"
      aria-label="Plan settings"
    >
      {problems.length > 0 && (
        <ul role="alert" className="grid gap-1 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <Tabs
        label="Plan settings"
        tabs={tabs}
        value={tab}
        onChange={setTab}
        className="flex min-h-0 flex-1 flex-col"
        panelClassName="-mx-1 min-h-0 overflow-y-auto px-1 pb-1"
      >
        {tab === 'event' && (
          <div className="grid gap-4">
            <h2 className="sr-only">Event</h2>
            {custom ? (
              <p className="text-sm">
                <span className="font-medium">Expected attendance:</span> {settings.attendance.toLocaleString()}, from
                your counts below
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
          </div>
        )}

        {tab === 'visitors' && <VisitorOptions settings={settings} onChange={onChange} />}

        {tab === 'places' && (
          <div className="grid gap-4">
            <h2 className="sr-only">Places and staff</h2>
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
            <PlaceList settings={settings} onChange={onChange} onAddAnother={onAddAnother} />
            <p className="text-sm text-neutral-600">
              Open a place to change it, or click it on the floor plan. Add or remove places on the floor plan. A second
              check-in, pickup or food stand works alongside the first: people use whichever looks quicker.
            </p>
          </div>
        )}

        {tab === 'paths' && (
          <div className="grid gap-4">
            <h2 className="sr-only">Visitor paths</h2>
            <VisitorGroupsForm settings={settings} onChange={onChange} />
          </div>
        )}
      </Tabs>
    </section>
  );
}
