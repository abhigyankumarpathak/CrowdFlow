import { useId, useState } from 'react';

/** A whole-number field that only passes on valid values and explains the rest. */
export function NumberField({ label, value, range: [min, max], onChange, hint, zeroMessage, compact = false }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (Number(text) !== value) setText(String(value));
  }

  const parsed = text.trim() === '' ? NaN : Number(text);
  const valid = Number.isInteger(parsed) && parsed >= min && parsed <= max;

  function change(event) {
    const next = event.target.value;
    setText(next);
    const number = next.trim() === '' ? NaN : Number(next);
    if (Number.isInteger(number) && number >= min && number <= max && number !== value) onChange(number);
  }

  return (
    <div>
      <label htmlFor={id} className={compact ? 'block text-sm' : 'block text-sm font-medium'}>
        {label}
      </label>
      <input
        id={id}
        className="field mt-1 tabular-nums"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        aria-invalid={!valid}
        aria-describedby={`${id}-note`}
        onChange={change}
      />
      <p id={`${id}-note`} className={valid ? 'mt-1 text-sm text-neutral-600' : 'mt-1 text-sm text-red-800'}>
        {valid
          ? hint
          : parsed === 0 && zeroMessage
            ? `${zeroMessage} Still using ${value.toLocaleString()}.`
            : `Enter a whole number from ${min.toLocaleString()} to ${max.toLocaleString()}. Still using ${value.toLocaleString()}.`}
      </p>
    </div>
  );
}
