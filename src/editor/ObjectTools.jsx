import { useId, useState } from 'react';
import { MIN_SIDE, rotateObject, setSize } from './objects';

/**
 * Tools for the selected object: a quarter turn, its size in meters and
 * delete. The same things work on the plan: drag a corner to resize, press R
 * to turn, arrow keys to move.
 */
export function ObjectTools({ object, name, venue, onChange, onDelete, canDelete }) {
  return (
    <div className="flex flex-wrap items-end gap-2" role="group" aria-label={`${name}: size and position`}>
      <SizeField label="Width (m)" value={object.w} max={venue.width} onChange={(w) => onChange(setSize(object, w, object.h, venue))} />
      <SizeField label="Length (m)" value={object.h} max={venue.height} onChange={(h) => onChange(setSize(object, object.w, h, venue))} />
      <button type="button" className="btn" onClick={() => onChange(rotateObject(object, venue))} aria-keyshortcuts="R">
        <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15.5 8.5A6 6 0 1 0 16 12" />
          <path d="M16 4v4.5h-4.5" />
        </svg>
        Turn
      </button>
      <button type="button" className="btn text-red-800" disabled={!canDelete} onClick={onDelete}>
        Delete {name}
      </button>
    </div>
  );
}

const valid = (text, max) => /^\d+(\.\d+)?$/.test(text.trim()) && Number(text) >= MIN_SIDE && Number(text) <= max;

/** Meters, applied as soon as they make sense and rounded to the half meter on the plan's grid. */
function SizeField({ label, value, max, onChange }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (Number(text) !== value) setText(String(value));
  }
  const ok = valid(text, max);
  return (
    <div className="w-24">
      <label htmlFor={id} className="block text-sm">
        {label}
      </label>
      <input
        id={id}
        className="field mt-1 tabular-nums"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-invalid={!ok}
        aria-describedby={ok ? undefined : `${id}-note`}
        onChange={(e) => {
          setText(e.target.value);
          if (valid(e.target.value, max) && Number(e.target.value) !== value) onChange(Number(e.target.value));
        }}
        onBlur={() => setText(String(value))}
      />
      {!ok && (
        <p id={`${id}-note`} className="mt-1 text-sm text-red-800">
          {MIN_SIDE} to {max}
        </p>
      )}
    </div>
  );
}
