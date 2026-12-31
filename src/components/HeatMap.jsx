import { HEAT_BANDS, HEAT_NOTE, densityText } from '../lib/heatBands';
import { clockText } from '../lib/format';

const MODES = [
  { key: 'now', label: 'Right now' },
  { key: 'peak', label: 'Busiest so far' },
];

/** Turns the heat map on and off, in both views. */
export function HeatToggle({ on, onChange, disabled = false }) {
  return (
    <button
      type="button"
      className={`btn ${on ? 'btn-on' : ''}`}
      aria-pressed={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
        <rect x="2.5" y="2.5" width="7" height="7" rx="1.5" fill={`rgb(${HEAT_BANDS[0].rgb})`} />
        <rect x="10.5" y="2.5" width="7" height="7" rx="1.5" fill={`rgb(${HEAT_BANDS[1].rgb})`} />
        <rect x="2.5" y="10.5" width="7" height="7" rx="1.5" fill={`rgb(${HEAT_BANDS[2].rgb})`} />
        <rect x="10.5" y="10.5" width="7" height="7" rx="1.5" fill={`rgb(${HEAT_BANDS[3].rgb})`} />
      </svg>
      Heat map
    </button>
  );
}

/**
 * The legend under the venue, with numbers beside every color so color is
 * never the only signal, and the busiest spot so far in words.
 */
export function HeatLegend({ mode, onMode, simulation, venue, names }) {
  const highest = simulation?.heat?.highest;
  const near = highest?.density > 0 ? nearestPlace(venue, names, highest) : null;
  return (
    <section className="mt-2 rounded-lg border border-neutral-300 bg-white p-3" aria-label="Heat map">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Heat map shows" className="flex gap-1">
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              className={`btn ${mode === m.key ? 'btn-on' : ''}`}
              aria-pressed={mode === m.key}
              onClick={() => onMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="People per square meter">
          {HEAT_BANDS.map((band) => (
            <li key={band.key} className="flex items-center gap-1.5">
              <span className="size-3.5 rounded-sm" style={{ background: `rgb(${band.rgb})` }} aria-hidden="true" />
              <span>
                <span className="sr-only">{band.name}: </span>
                {band.label}
              </span>
            </li>
          ))}
          <li className="text-neutral-600">people per m²</li>
        </ul>
      </div>
      <p className="mt-2 text-sm" aria-live="polite">
        {!simulation?.heat
          ? 'The heat map needs walking turned on.'
          : highest.density > 0
            ? `Busiest so far: ${densityText(highest.density)} over a minute${near ? ` near ${near}` : ''}, at ${clockText(highest.time)}.`
            : 'Busiest so far: nobody inside yet.'}
      </p>
      <p className="mt-1 text-sm text-neutral-600">
        {HEAT_NOTE} “Busiest so far” is the highest one-minute average at each spot, measured every 10 seconds.
      </p>
    </section>
  );
}

/** The name of the object nearest a point, for saying where the busiest spot is. */
function nearestPlace(venue, names, { x, y }) {
  let best = null;
  let bestDistance = 6; // meters; farther than this and "near" would mislead
  for (const o of venue.objects) {
    if (o.type === 'wall') continue;
    const dx = Math.max(o.x - x, 0, x - (o.x + o.w));
    const dy = Math.max(o.y - y, 0, y - (o.y + o.h));
    const distance = Math.hypot(dx, dy);
    if (distance < bestDistance && names.get(o.id)) [best, bestDistance] = [names.get(o.id), distance];
  }
  return best;
}
