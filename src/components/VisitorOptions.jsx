import { CROWDS } from '../sim/behavior';
import { RANGES } from '../sim/settings';
import { BehaviorFields } from './BehaviorFields';
import { CheckField } from './CheckField';
import { NumberField } from './NumberField';

/** How visitors behave: Lifelike visitors and its options, in a section of their own. */
export function VisitorOptions({ settings, onChange }) {
  const set = (changes) => onChange({ ...settings, ...changes });

  function setLifelike(on) {
    // Off is stored as false, so plans made before the setting existed (which have none) stay as they were.
    onChange({ ...settings, lifelike: on });
  }

  function setPatience(on) {
    const next = { ...settings, patienceMinutes: 20 };
    if (!on) delete next.patienceMinutes;
    onChange(next);
  }

  return (
    <section className="panel grid gap-4 self-start" aria-labelledby="visitors-heading">
      <h2 id="visitors-heading" className="text-lg font-semibold">
        Visitors
      </h2>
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

    </section>
  );
}
