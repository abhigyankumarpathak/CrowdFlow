import { useId, useRef, useState } from 'react';
import { THEMES, venueLook } from '../canvas/looks';
import { VENUE_SIZE } from './objects';

const [MIN, MAX] = VENUE_SIZE;
const valid = (text) => /^\d+$/.test(text.trim()) && Number(text) >= MIN && Number(text) <= MAX;

/**
 * The venue's width and length, whether it is indoors or outdoors, and its
 * colors. The new size applies only when asked, so typing 100 never squeezes
 * the plan into 10 meters on the way; indoors or out and colors apply at once
 * and can be undone.
 */
export function VenueSize({ venue, onResize, onLook }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef(null);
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
      <button ref={button} type="button" className="btn" aria-expanded={open} aria-controls={`${id}-form`} onClick={toggle}>
        {venue.width} × {venue.height} m · Size and look
      </button>
      {open && (
        <form
          id={`${id}-form`}
          className="mt-2 flex flex-wrap items-end gap-3 rounded-lg border border-neutral-200 p-3"
          onSubmit={apply}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            setOpen(false);
            button.current?.focus();
          }}
        >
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
          {onLook && <Look venue={venue} onLook={onLook} />}
        </form>
      )}
    </div>
  );
}

/** Indoors or outdoors, and a color theme for the whole venue. */
function Look({ venue, onLook }) {
  const theme = THEMES[venue.theme] ? venue.theme : 'classic';
  return (
    <div className="grid w-full gap-3 border-t border-neutral-200 pt-3">
      <fieldset>
        <legend className="mb-1">Setting</legend>
        <div className="flex flex-wrap gap-2">
          {[
            [false, 'Indoors', 'Walls and a floor'],
            [true, 'Outdoors', 'Grass inside a low fence'],
          ].map(([outdoor, label, about]) => (
            <button
              key={label}
              type="button"
              className={`btn ${Boolean(venue.outdoor) === outdoor ? 'btn-on' : ''}`}
              aria-pressed={Boolean(venue.outdoor) === outdoor}
              aria-description={about}
              onClick={() => onLook({ outdoor: outdoor || undefined })}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1">Colors</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(THEMES).map(([key, t]) => {
            const { room, outdoor } = venueLook({ theme: key });
            const floor = venue.outdoor ? outdoor.groundFromAbove : room.floorFromAbove;
            const edge = venue.outdoor ? outdoor.fence : room.wall;
            return (
              <button
                key={key}
                type="button"
                className={`btn ${theme === key ? 'btn-on' : ''}`}
                aria-pressed={theme === key}
                onClick={() => onLook({ theme: key === 'classic' ? undefined : key })}
              >
                <span aria-hidden="true" className="size-5 rounded-sm border-4" style={{ background: floor, borderColor: edge }} />
                {t.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-neutral-600">Changes the floor, walls and tables. Places, signs and people keep their own colors.</p>
      </fieldset>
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
