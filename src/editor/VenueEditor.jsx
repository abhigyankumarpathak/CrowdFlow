import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PERSON_COLORS } from '../canvas/draw';
import { ViewSwitch } from '../components/ViewSwitch';
import { MAX_STATIONS, settingsProblems } from '../sim/settings';
import { TIME_STEP, createSimulation } from '../sim/simulation';
import { FloorPlan } from './FloorPlan';
import { PersonPanel } from '../components/PersonPanel';
import { AddPlaceMenu } from './AddPlaceMenu';
import { PALETTE, addAnother, addObject, objectName, removeObject, resizeVenue } from './objects';
import { PlaceFields } from '../components/PlaceFields';
import { VenueSize } from './VenueSize';

const SPEEDS = [1, 2, 5, 10, 60];
// Three.js loads only when someone opens the 3D view.
const VenueView3D = lazy(() => import('../view3d/VenueView3D'));

const clockText = (seconds) => {
  const s = Math.floor(seconds);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};

const readOut = (simulation) => ({
  simulation,
  time: simulation.time,
  lines: simulation.stations.map((s) => (s.kind === 'scheduled' ? s.inside : s.line.length)),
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
  const [picked, setPicked] = useState(null); // { simulation, id } of the person being followed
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

  // Following a person ends when a new simulation starts.
  const pickedId = picked && picked.simulation === simulation ? picked.id : null;
  const pickedPerson = pickedId === null ? null : (simulation?.people.find((p) => p.id === pickedId) ?? null);
  const pick = useCallback((id) => setPicked(id === null ? null : { simulation, id }), [simulation]);

  // The place picked on the floor plan, so its settings show right under it.
  const selectedPlace = (() => {
    if (selected?.type !== 'station') return null;
    const index = settings.stations.findIndex((s) => s.id === selected.stationId);
    return index < 0 ? null : { station: settings.stations[index], index };
  })();

  const isLastStation = (object) => object?.type === 'station' && settings.stations.length === 1;

  return (
    <section className="panel" aria-labelledby="venue-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="venue-heading" className="text-lg font-semibold">
          Venue
        </h2>
        {editable ? (
          <VenueSize venue={venue} onResize={(width, height) => onChange({ venue: resizeVenue(venue, width, height) })} />
        ) : (
          <p className="text-sm text-neutral-600">
            {venue.width} × {venue.height} meters. Each square is 1 meter.
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <ViewSwitch view={view} onChange={setView} />
        <p className="text-sm text-neutral-700">
          {view === '2d'
            ? editable
              ? 'Drag objects to move them. Switch to 3D to watch the same crowd in a room.'
              : 'Switch to 3D to watch the same crowd in a room.'
            : editable
              ? 'The same simulation in 3D. Switch to the top view to edit.'
              : 'The same simulation in 3D.'}
        </p>
      </div>

      {building && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Add to the venue">
          <AddPlaceMenu disabled={settings.stations.length >= MAX_STATIONS} onAdd={add} />
          {PALETTE.map((item) => (
            <button key={item.key} type="button" className="btn" aria-label={`Add ${item.label}`} onClick={() => add(item)}>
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
              pickedId={pickedId}
              onPick={pick}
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
          pickedId={pickedId}
          onPick={pick}
          onDelete={remove}
          onMove={(moved) =>
            onChange({ venue: { ...venue, objects: venue.objects.map((o) => (o.id === moved.id ? moved : o)) } })
          }
        />
        )}
      </div>

      <div className="mt-2 flex min-h-10 flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-4 text-sm" aria-label="Ring colors under people">
          {Object.values(PERSON_COLORS).map(({ color, label }) => (
            <li key={label} className="flex items-center gap-1.5">
              <span className="size-3.5 rounded-full border-[3px]" style={{ borderColor: color }} aria-hidden="true" />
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

      {building && selectedPlace && (
        <section className="mt-3 rounded-lg border border-neutral-300 bg-white p-3" aria-label={`Settings for ${selectedPlace.station.name}`}>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold">{selectedPlace.station.name || 'Place'}</h3>
            <button type="button" className="btn" onClick={() => setSelectedId(null)}>
              Done
            </button>
          </div>
          <div className="mt-2">
            <PlaceFields
              station={selectedPlace.station}
              index={selectedPlace.index}
              settings={settings}
              onAddAnother={(stationId) => {
                const next = addAnother({ settings, venue }, stationId);
                if (next) onChange({ venue: next.venue, settings: next.settings });
              }}
              onChange={(station) =>
                onChange({
                  settings: { ...settings, stations: settings.stations.map((s, j) => (j === selectedPlace.index ? station : s)) },
                })
              }
            />
          </div>
        </section>
      )}

      {pickedPerson && (
        <PersonPanel person={pickedPerson} simulation={simulation} settings={settings} onClose={() => setPicked(null)} />
      )}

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
            <Reading key={s.id} label={s.kind === 'scheduled' ? `At ${s.name}` : `In line at ${s.name}`} value={now?.lines[i] ?? 0} />
          ))}
          <Reading label="Finished" value={`${now?.finished ?? 0} of ${settings.attendance}`} />
          {settings.patienceMinutes && !settings.lifelike && <Reading label="Gave up" value={now?.gaveUp ?? 0} />}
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
