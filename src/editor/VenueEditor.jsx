import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PERSON_COLORS } from '../canvas/draw';
import { MAX_STATIONS, settingsProblems } from '../sim/settings';
import { TIME_STEP, createSimulation } from '../sim/simulation';
import { FloorPlan } from './FloorPlan';
import { PALETTE, addObject, objectName, removeObject } from './objects';

const SPEEDS = [1, 2, 5, 10, 60];
const VIEWS = [
  { key: '2d', label: 'Top view' },
  { key: '3d', label: '3D view' },
];

// Three.js loads only when someone opens the 3D view.
const VenueView3D = lazy(() => import('../view3d/VenueView3D'));

const clockText = (seconds) => {
  const s = Math.floor(seconds);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};

const readOut = (simulation) => ({
  simulation,
  time: simulation.time,
  lines: simulation.stations.map((s) => s.line.length),
  finished: simulation.people.filter((p) => p.finishedAt !== null).length,
  gaveUp: simulation.people.filter((p) => p.group.gaveUp).length,
});

/** Leave out `onChange` to show the venue and simulation without editing. */
export function VenueEditor({ settings, venue, network, seed, onChange }) {
  const editable = Boolean(onChange);
  const [selectedId, setSelectedId] = useState(null);
  const [run, setRun] = useState(0);
  const [speed, setSpeed] = useState(10);
  const [playingFor, setPlayingFor] = useState(null);
  const [reading, setReading] = useState(null);
  const [view, setView] = useState('2d');
  const clock = useRef({ ahead: 0 });
  const [noWebGL, setNoWebGL] = useState(false);
  const backToTop = useCallback(() => {
    setView('2d');
    setNoWebGL(true);
  }, []);
  const building = editable && view === '2d';

  const ready = network.problems.length === 0 && settingsProblems(settings).length === 0;
  // A new simulation starts whenever the plan changes or Reset is pressed.
  const simulation = useMemo(
    () => (ready ? createSimulation(settings, { seed, network, bodies: true }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` forces a fresh start.
    [ready, settings, seed, network, run],
  );
  const playing = simulation !== null && playingFor === simulation;
  const now = reading?.simulation === simulation ? reading : null;
  const finishedPlaying = Boolean(now && now.time >= settings.durationMinutes * 60);
  const selected = venue.objects.find((o) => o.id === selectedId);

  useEffect(() => {
    clock.current.ahead = 0;
  }, [simulation]);

  useEffect(() => {
    if (!playing) return undefined;
    let frame;
    let last = performance.now();
    let lastReading = 0;
    const tick = (t) => {
      // Cap long gaps, such as after switching tabs.
      let ahead = clock.current.ahead + (Math.min(100, t - last) / 1000) * speed;
      last = t;
      while (ahead >= TIME_STEP && !simulation.done) {
        simulation.step();
        ahead -= TIME_STEP;
      }
      clock.current.ahead = simulation.done ? 0 : ahead;
      if (t - lastReading > 200 || simulation.done) {
        lastReading = t;
        setReading(readOut(simulation));
      }
      if (simulation.done) setPlayingFor(null);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, simulation, speed]);

  const pause = useCallback(() => {
    setPlayingFor(null);
    if (simulation) setReading(readOut(simulation));
  }, [simulation]);

  function reset() {
    setPlayingFor(null);
    setRun((n) => n + 1);
  }

  function skipToEnd() {
    simulation.skipToEnd();
    clock.current.ahead = 0;
    setPlayingFor(null);
    setReading(readOut(simulation));
  }

  function add(item) {
    const next = addObject({ settings, venue }, item);
    if (!next) return;
    onChange({ venue: next.venue, ...(next.settings !== settings && { settings: next.settings }) });
    setSelectedId(next.id);
  }

  function remove(object) {
    if (isLastStation(object)) return;
    const next = removeObject({ settings, venue }, object);
    onChange({ venue: next.venue, ...(next.settings !== settings && { settings: next.settings }) });
    setSelectedId(null);
  }

  const isLastStation = (object) => object?.type === 'station' && settings.stations.length === 1;

  return (
    <section className="panel" aria-labelledby="venue-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="venue-heading" className="text-lg font-semibold">
          Venue
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-neutral-600">
            {venue.width} × {venue.height} meters. Each square is 1 meter.
            {building && ' Drag objects to move them.'}
            {editable && view === '3d' && ' Switch to the top view to edit.'}
          </p>
          <div className="flex gap-1" role="group" aria-label="View">
            {VIEWS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className={`btn px-3 ${key === view ? 'btn-on' : ''}`}
                aria-pressed={key === view}
                onClick={() => setView(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {building && (
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Add to the venue">
        {PALETTE.map((item) => (
          <button
            key={item.key}
            type="button"
            className="btn"
            aria-label={`Add ${item.label}`}
            disabled={item.type === 'station' && settings.stations.length >= MAX_STATIONS}
            onClick={() => add(item)}
          >
            <span aria-hidden="true">+</span> {item.label}
          </button>
        ))}
      </div>
      )}

      {noWebGL && view === '2d' && (
        <p role="status" className="mt-3 text-sm text-neutral-700">
          The 3D view couldn’t start in this browser, so you’re seeing the top view. It shows the same simulation.
        </p>
      )}
      <div className="mt-3">
        {view === '3d' ? (
          <Suspense
            fallback={
              <p className="grid min-h-72 place-items-center rounded-lg border border-neutral-300 bg-neutral-50 text-sm">
                Loading the 3D view…
              </p>
            }
          >
            <VenueView3D
              settings={settings}
              venue={venue}
              simulation={simulation}
              playing={playing}
              clock={clock}
              onUnavailable={backToTop}
            />
          </Suspense>
        ) : (
        <FloorPlan
          editable={editable}
          settings={settings}
          venue={venue}
          simulation={simulation}
          playing={playing}
          clock={clock}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onDelete={remove}
          onMove={(moved) =>
            onChange({ venue: { ...venue, objects: venue.objects.map((o) => (o.id === moved.id ? moved : o)) } })
          }
        />
        )}
      </div>

      <div className="mt-2 flex min-h-10 flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-4 text-sm" aria-label="Colors of people">
          {Object.values(PERSON_COLORS).map(({ color, label }) => (
            <li key={label} className="flex items-center gap-1.5">
              <span className="size-3 rounded-full" style={{ background: color }} aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
        {building && selected && (
          <button
            type="button"
            className="btn text-red-800"
            disabled={isLastStation(selected)}
            onClick={() => remove(selected)}
          >
            Delete {objectName(selected, venue, settings.stations)}
          </button>
        )}
      </div>

      {network.problems.length > 0 && (
        <ul role="alert" className="mt-2 grid gap-1 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {network.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3">
        <button
          type="button"
          className="btn btn-primary min-w-24"
          disabled={!simulation || finishedPlaying}
          onClick={playing ? pause : () => setPlayingFor(simulation)}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="btn" disabled={!simulation} onClick={reset}>
          Reset
        </button>
        <button type="button" className="btn" disabled={!simulation || finishedPlaying} onClick={skipToEnd}>
          Skip to end
        </button>
        <div className="flex gap-1" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              className={`btn px-3 ${s === speed ? 'btn-on' : ''}`}
              aria-pressed={s === speed}
              onClick={() => setSpeed(s)}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>
      {simulation ? (
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
          <Reading label="Event time" value={clockText(now?.time ?? 0)} />
          {settings.stations.map((s, i) => (
            <Reading key={s.id} label={`In line at ${s.name}`} value={now?.lines[i] ?? 0} />
          ))}
          <Reading label="Finished" value={`${now?.finished ?? 0} of ${settings.attendance}`} />
          {settings.patienceMinutes && <Reading label="Gave up" value={now?.gaveUp ?? 0} />}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-neutral-700">Fix the problems shown in red to run the simulation.</p>
      )}
    </section>
  );
}

function Reading({ label, value }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-neutral-600">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
