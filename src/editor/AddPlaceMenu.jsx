import { useEffect, useId, useRef, useState } from 'react';
import { CATALOG, PLACE_KINDS, placeColor } from '../sim/places';
import { PLACE_ITEMS } from './objects';

/** The catalog of places, in a popover that grows from its button. */
export function AddPlaceMenu({ disabled, onAdd }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => {
      if (!box.current?.contains(event.target)) setOpen(false);
    };
    const key = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        className="btn btn-primary"
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">+</span> Add a place
      </button>
      {disabled && <span className="sr-only">A plan can have up to 12 places.</span>}
      {open && (
        <div
          id={id}
          role="group"
          aria-label="Places to add"
          className="popover absolute top-full left-0 z-20 mt-2 grid w-[min(36rem,calc(100vw-3rem))] gap-3 rounded-xl border border-neutral-200 bg-white p-3 shadow-xl sm:grid-cols-2"
        >
          {CATALOG.map((group) => (
            <div key={group.group}>
              <h3 className="px-2 text-xs font-semibold tracking-wide text-neutral-500 uppercase">{group.group}</h3>
              <ul className="mt-1 grid">
                {group.items.map((item) => (
                  <li key={item.category}>
                    <button
                      type="button"
                      className="menu-item flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm"
                      onClick={() => {
                        setOpen(false);
                        onAdd(PLACE_ITEMS.find((p) => p.category === item.category));
                      }}
                    >
                      <span className="size-3.5 shrink-0 rounded" style={{ background: placeColor(item) }} aria-hidden="true" />
                      <span className="grid">
                        <span className="font-medium">{item.label}</span>
                        <span className="text-xs text-neutral-600">{PLACE_KINDS[item.kind].label}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
