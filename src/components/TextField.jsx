import { useId, useState } from 'react';

/** A required text field that follows outside changes and never passes on a blank value. */
export function TextField({ label, value, onChange, maxLength, emptyMessage, hideLabel = false, className = '' }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (text.trim() !== value) setText(value);
  }
  const empty = !text.trim();

  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block text-sm'}>
        {label}
      </label>
      <input
        id={id}
        className={`field ${hideLabel ? '' : 'mt-1'} ${className}`}
        value={text}
        maxLength={maxLength}
        aria-invalid={empty}
        aria-describedby={empty ? `${id}-note` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          const next = e.target.value.trim();
          if (next && next !== value) onChange(next);
        }}
      />
      {empty && (
        <p id={`${id}-note`} className="mt-1 text-sm text-red-800">
          {emptyMessage}
        </p>
      )}
    </div>
  );
}
