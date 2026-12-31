import { useState } from 'react';
import { placeColor, placeSummary } from '../sim/places';
import { PlaceFields } from './PlaceFields';

/**
 * Every place as one short row. Open a row to change that place; only one is
 * open at a time, so the list stays short however many places there are.
 */
export function PlaceList({ settings, onChange, onAddAnother }) {
  const [openId, setOpenId] = useState(null);

  return (
    <ul className="grid gap-1.5" aria-label="Places">
      {settings.stations.map((station, i) => {
        const open = station.id === openId;
        const panelId = `place-panel-${station.id}`;
        return (
          <li key={station.id} className={`rounded-lg border ${open ? 'border-neutral-300' : 'border-neutral-200'}`}>
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left active:bg-neutral-100"
              aria-expanded={open}
              aria-controls={panelId}
              onPointerDown={(e) => e.currentTarget.focus()}
              onClick={() => setOpenId(open ? null : station.id)}
            >
              <span className="size-3 shrink-0 rounded-sm" style={{ background: placeColor(station) }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{station.name || 'Unnamed place'}</span>
                <span className="block truncate text-xs text-neutral-600">{placeSummary(station)}</span>
              </span>
              <span
                className={`text-neutral-500 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
                aria-hidden="true"
              >
                ›
              </span>
            </button>
            {open && (
              <div id={panelId} className="px-2 pb-2">
                <PlaceFields
                  station={station}
                  index={i}
                  settings={settings}
                  onAddAnother={onAddAnother}
                  onChange={(next) => onChange({ ...settings, stations: settings.stations.map((s, j) => (j === i ? next : s)) })}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
