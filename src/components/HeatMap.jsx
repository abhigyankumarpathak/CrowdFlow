import { HEAT_BANDS, HEAT_MODES, HEAT_NOTE, densityText, nearestPlace } from '../lib/heatBands';
import { clockText } from '../lib/format';

/** Turns the crowd density map on and off, in both views. */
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
      Crowd density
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
    <section className="mt-2 rounded-lg border border-neutral-300 bg-white p-3" aria-label="Crowd density">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Crowd density shows" className="flex flex-wrap gap-1">
          {HEAT_MODES.map((m) => (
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
          ? 'Crowd density needs walking turned on.'
          : highest.density > 0
            ? `Busiest so far: ${densityText(highest.density)} over a minute${near ? ` near ${near}` : ''}, at ${clockText(highest.time)}.`
            : 'Busiest so far: nobody inside yet.'}
      </p>
      <p className="mt-1 text-sm text-neutral-600">
        Showing {(HEAT_MODES.find((m) => m.key === mode) ?? HEAT_MODES[0]).about}, measured every 10 seconds. {HEAT_NOTE}
      </p>
    </section>
  );
}
