import { useId, useState } from 'react';
import { BEHAVIOR, BEHAVIOR_GROUPS } from '../sim/behavior';

/**
 * Every behavior number, grouped, with where it comes from. Changed numbers are
 * kept in `settings.behavior`; Reset puts the default back.
 */
export function BehaviorFields({ changes = {}, onChange }) {
  const id = useId();
  // One topic at a time, so the list stays short.
  const [topic, setTopic] = useState('lines');
  const changed = Object.keys(changes).length;
  const changedIn = (group) => Object.keys(changes).filter((key) => BEHAVIOR[key]?.group === group).length;
  const set = (key, value) => {
    const next = { ...changes };
    if (value === null || value === BEHAVIOR[key].value) delete next[key];
    else next[key] = value;
    onChange(Object.keys(next).length ? next : undefined);
  };

  return (
    <div className="grid gap-4">
      <p className="text-sm text-neutral-700">
        These numbers shape how people behave. Most are our estimates, not measurements; each one says where it comes
        from. {changed ? `You have changed ${changed}.` : 'All are at their defaults.'}
      </p>
      {changed > 0 && (
        <button type="button" className="btn justify-self-start" onClick={() => onChange(undefined)}>
          Reset all to defaults
        </button>
      )}
      <div>
        <label htmlFor={`${id}-topic`} className="block text-sm font-medium">
          Topic
        </label>
        <select id={`${id}-topic`} className="field mt-1" value={topic} onChange={(e) => setTopic(e.target.value)}>
          {Object.entries(BEHAVIOR_GROUPS).map(([group, title]) => (
            <option key={group} value={group}>
              {title}
              {changedIn(group) ? ` (${changedIn(group)} changed)` : ''}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="grid gap-3">
        <legend className="sr-only">{BEHAVIOR_GROUPS[topic]}</legend>
        {Object.entries(BEHAVIOR)
          .filter(([, b]) => b.group === topic)
          .map(([key, b]) => (
            <DecimalField key={key} item={b} value={changes[key] ?? b.value} onChange={(v) => set(key, v)} />
          ))}
      </fieldset>
    </div>
  );
}

function DecimalField({ item, value, onChange }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (Number(text) !== value) setText(String(value));
  }
  const [min, max] = item.range;
  const parsed = text.trim() === '' ? NaN : Number(text);
  const valid = Number.isFinite(parsed) && parsed >= min && parsed <= max;
  const isDefault = value === item.value;

  return (
    <div className="rounded-md bg-neutral-50 p-2">
      <label htmlFor={id} className="block text-sm">
        {item.label}
        {item.unit && <span className="text-neutral-600"> ({item.unit})</span>}
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={id}
          className="field tabular-nums"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={!valid}
          aria-describedby={`${id}-note`}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n);
          }}
        />
        {!isDefault && (
          <button type="button" className="btn shrink-0 px-3" aria-label={`Reset ${item.label} to ${item.value}`} onClick={() => onChange(null)}>
            Reset
          </button>
        )}
      </div>
      <p id={`${id}-note`} className={valid ? 'mt-1 text-xs text-neutral-600' : 'mt-1 text-xs text-red-800'}>
        {valid ? `Default ${item.value}. ${item.source}` : `Enter a number from ${min} to ${max}. Still using ${value}.`}
      </p>
    </div>
  );
}
