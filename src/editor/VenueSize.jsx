import { useId, useState } from 'react';
import { VENUE_SIZE } from './objects';

const [MIN, MAX] = VENUE_SIZE;
const valid = (text) => /^\d+$/.test(text.trim()) && Number(text) >= MIN && Number(text) <= MAX;

/**
 * The venue's width and length. The new size applies only when asked, so
 * typing 100 never squeezes the plan into 10 meters on the way.
 */
export function VenueSize({ venue, onResize }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(String(venue.width));
  const [height, setHeight] = useState(String(venue.height));
  const ok = valid(width) && valid(height);
  const changed = ok && (Number(width) !== venue.width || Number(height) !== venue.height);

  function toggle() {
    if (!open) {
      setWidth(String(venue.width));
      setHeight(String(venue.height));
    }
    setOpen(!open);
  }

  function apply(event) {
    event.preventDefault();
    if (!changed) return;
    onResize(Number(width), Number(height));
    setOpen(false);
  }

  return (
    <div className="text-sm">
      <button type="button" className="btn" aria-expanded={open} aria-controls={`${id}-form`} onClick={toggle}>
        {venue.width} × {venue.height} m · Change size
      </button>
      {open && (
        <form id={`${id}-form`} className="mt-2 flex flex-wrap items-end gap-3 rounded-lg border border-neutral-200 p-3" onSubmit={apply}>
          <Size id={`${id}-w`} label="Width (m)" value={width} onChange={setWidth} />
          <Size id={`${id}-h`} label="Length (m)" value={height} onChange={setHeight} />
          <button type="submit" className="btn btn-primary" disabled={!changed}>
            Change size
          </button>
          <button type="button" className="btn" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <p className={`w-full ${ok ? 'text-neutral-600' : 'text-red-800'}`} aria-live="polite">
            {ok
              ? 'Each square is 1 meter. Doors stay on their walls; anything outside a smaller venue moves just inside.'
              : `Enter whole meters from ${MIN} to ${MAX}.`}
          </p>
        </form>
      )}
    </div>
  );
}

function Size({ id, label, value, onChange }) {
  return (
    <div>
      <label htmlFor={id} className="block">
        {label}
      </label>
      <input
        id={id}
        className="field mt-1 w-24 tabular-nums"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        aria-invalid={!valid(value)}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
