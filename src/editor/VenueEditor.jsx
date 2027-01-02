import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PictureIcon } from '../components/PictureIcon';
import { PERSON_COLORS } from '../canvas/draw';
import { ViewSwitch } from '../components/ViewSwitch';
import { RECOMMENDED_MEMORY_GB, weakDeviceReason } from '../lib/device';
import { HeatLegend, HeatToggle } from '../components/HeatMap';
import { DEFAULT_HEAT_MODE } from '../lib/heatBands';
import { MAX_STATIONS, settingsProblems } from '../sim/settings';
import { createSimulation } from '../sim/simulation';
import { FloorPlan } from './FloorPlan';
import { PersonPanel } from '../components/PersonPanel';
import { Catalog } from './Catalog';
import {
  addAnother,
  addObject,
  duplicateObjects,
  groupObjects,
  moveObjects,
  objectName,
  removeObjects,
  resizeVenue,
  setLocked,
  carryQueue,
  insertPiece,
  placement,
  ungroupObjects,
  updateObject,
  withGroups,
} from './objects';
import { loadCatalogPrefs, rememberUsed, toggleFavorite } from '../lib/catalogPrefs';
import { loadPieces, makePiece, removePiece, savePiece } from '../lib/pieces';
import { PlaceFields } from '../components/PlaceFields';
import { VenueSize } from './VenueSize';
import { PlaybackBar } from './PlaybackBar';
import { ObjectTools, SelectionTools } from './ObjectTools';
import { placeColor } from '../sim/places';
import { usePlayback } from './usePlayback';
import { usePresentation } from './usePresentation';
import { PresentControls } from './PresentControls';
// Three.js loads only when someone opens the 3D view.
const VenueView3D = lazy(() => import('../view3d/VenueView3D'));

/** Leave out `onChange` to show the venue and simulation without editing. */
export function VenueEditor({ settings, venue, network, seed, onChange, onImport = null }) {
  const editable = Boolean(onChange);
  const [selection, setSelection] = useState([]); // ids of the selected objects; groups are always whole
  const [run, setRun] = useState(0);
  const [view, setView] = useState('2d');
  const [picked, setPicked] = useState(null); // { settings, network, seed, id } of the person being followed
  const [noWebGL, setNoWebGL] = useState(false);
  const [weakDevice] = useState(weakDeviceReason);
  const [heatMode, setHeatMode] = useState(null); // null (off), 'average', 'peak' or 'now'
  const [placing, setPlacing] = useState(null); // a catalog item being put down, one or more times
  const [shaping, setShaping] = useState(null); // the id of the place whose line is being shaped by hand
  const [prefs, setPrefs] = useState(loadCatalogPrefs);
  const [pieces, setPieces] = useState(loadPieces); // saved pieces, kept in this browser
  const [pieceNote, setPieceNote] = useState(null); // { text, undo } after saving or removing a piece
  const backToTop = useCallback(() => {
    setView('2d');
    setNoWebGL(true);
  }, []);
  const building = editable && view === '2d';

  const ready = network.problems.length === 0 && settingsProblems(settings).length === 0;
  // A new simulation starts whenever the plan changes or Reset is pressed.
  const simulation = useMemo(
    () => (ready ? createSimulation(settings, { seed, network, bodies: true, heat: true }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` forces a fresh start.
    [ready, settings, seed, network, run],
  );
  const restart = useCallback(() => setRun((n) => n + 1), []);
  const playback = usePlayback(simulation, restart);
  const { playing, seeking, now, clock } = playback;
  const finishedPlaying = Boolean(now && !seeking && now.time >= settings.durationMinutes * 60);
  // Presenting: the view fills the screen, with the controls an audience needs.
  const stageRef = useRef(null);
  const presentRef = useRef(null);
  const presentation = usePresentation({
    stage: stageRef,
    back: presentRef,
    playing,
    onTogglePlay: () => {
      if (playing) playback.pause();
      else if (simulation && !finishedPlaying) playback.play();
    },
  });
  const { presenting } = presentation;
  // Objects that have since been removed, for example by undo, drop out of the selection.
  const selectedIds = selection.filter((id) => venue.objects.some((o) => o.id === id));
  const selected = selectedIds.length === 1 ? venue.objects.find((o) => o.id === selectedIds[0]) : null;
  const selectedMany = selectedIds.length > 1 ? venue.objects.filter((o) => selectedIds.includes(o.id)) : null;

  /** Pick one object (with its group), or add it to the selection or take it away. */
  function select(id, { toggle = false } = {}) {
    if (id === null) return setSelection([]);
    const ids = withGroups(venue, [id]);
    if (!toggle) return setSelection(ids);
    const on = ids.every((i) => selectedIds.includes(i));
    setSelection(on ? selectedIds.filter((i) => !ids.includes(i)) : [...selectedIds, ...ids.filter((i) => !selectedIds.includes(i))]);
  }
  const names = useMemo(
    () => new Map(venue.objects.map((o) => [o.id, objectName(o, venue, settings.stations)])),
    [venue, settings.stations],
  );

  function reset() {
    playback.stop();
    setPicked(null);
    restart();
  }

  function add(item, at = null) {
    if (item.type === 'piece') return addPiece(item, at);
    const next = addObject({ settings, venue }, item, { at });
    if (!next) return;
    onChange({ venue: next.venue, ...(next.settings !== settings && { settings: next.settings }) });
    setPrefs((p) => rememberUsed(p, item.key));
    // A plan holds up to 12 places; stop placing more once it is full.
    if (item.type === 'station' && next.settings.stations.length >= MAX_STATIONS) setPlacing(null);
    return next.id;
  }

  /** Put a saved piece down at `at`, or in the free spot big enough for it that is closest to the middle. */
  function addPiece(item, at) {
    let spot = at;
    if (!spot) {
      let best = Infinity;
      for (let y = 0; y <= venue.height - item.h; y += 1) {
        for (let x = 0; x <= venue.width - item.w; x += 1) {
          const distance = Math.hypot(x + item.w / 2 - venue.width / 2, y + item.h / 2 - venue.height / 2);
          if (distance >= best) continue;
          const fit = placement(venue, item, [x + item.w / 2, y + item.h / 2]);
          if (fit.fits) [spot, best] = [fit, distance];
        }
      }
    }
    const next = insertPiece({ settings, venue }, item.piece, spot ?? { x: 0, y: 0 });
    if (!next) {
      setPieceNote({ text: `${item.label} doesn’t fit: a plan can have up to ${MAX_STATIONS} places, and the piece must fit inside the venue.` });
      return null;
    }
    onChange({ venue: next.venue, settings: next.settings });
    return next.ids[0];
  }

  function saveSelection(name) {
    const piece = makePiece({ settings, venue }, withGroups(venue, selectedIds), name);
    if (!piece) return;
    const next = savePiece(pieces, piece);
    if (!next) {
      setPieceNote({ text: 'This browser wouldn’t save the piece. Private windows sometimes refuse.' });
      return;
    }
    setPieces(next);
    setPieceNote({ text: `Saved “${piece.name}”. Find it under Saved pieces in Add to the venue, in this plan or any other.` });
  }

  function forgetPiece(id) {
    const piece = pieces.find((p) => p.id === id);
    setPieces(removePiece(pieces, id));
    if (piece) setPieceNote({ text: `Removed “${piece.name}” from saved pieces.`, undo: piece });
  }

  function startPlacing(item) {
    setSelection([]);
    setPlacing(item);
  }

  // Escape stops placing or shaping a line, as does leaving the top view.
  useEffect(() => {
    if (!placing && !shaping) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setPlacing(null);
      setShaping(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placing, shaping]);
  const placingNow = building ? placing : null;
  // Choosing from the catalog hands focus to "Put one in a free spot", so the
  // keyboard can place it without pointing at the plan.
  const freeSpot = useRef(null);
  useEffect(() => {
    if (placing) freeSpot.current?.focus({ preventScroll: true });
  }, [placing]);
  const shapingNow = building ? (venue.objects.find((o) => o.id === shaping && o.type === 'station') ?? null) : null;

  /** How many people fit in each place's line, and the most who have waited there so far in this run. */
  function lineRoom(object) {
    const index = settings.stations.findIndex((s) => s.id === object.stationId);
    if (index < 0) return null;
    return { room: network.lines?.[index]?.slots.length ?? 0, peak: simulation?.stations[index]?.peakLine ?? 0 };
  }

  function setQueue(object, queue) {
    changeVenue(updateObject(venue, object.id, { queue: queue?.length ? queue : undefined }));
  }

  function startShaping(object) {
    setPlacing(null);
    setSelection([object.id]);
    setShaping(object.id);
    if (object.queue) setQueue(object, null);
  }

  function moveObject(moved) {
    onChange({ venue: { ...venue, objects: venue.objects.map((o) => (o.id === moved.id ? carryQueue(o, moved, venue) : o)) } });
  }

  function apply(next) {
    onChange({ venue: next.venue, ...(next.settings !== settings && { settings: next.settings }) });
  }

  /** Delete the selection, or just `object` if it isn't selected. The last place always stays. */
  function remove(object) {
    const ids = object && !selectedIds.includes(object.id) ? withGroups(venue, [object.id]) : selectedIds;
    apply(removeObjects({ settings, venue }, ids));
    setSelection([]);
  }

  function duplicate() {
    if (!selectedIds.length) return;
    const next = duplicateObjects({ settings, venue }, selectedIds);
    if (!next.ids.length) return;
    apply(next);
    setSelection(next.ids);
  }

  function moveMany(ids, dx, dy) {
    const next = moveObjects(venue, ids, dx, dy);
    if (next !== venue) onChange({ venue: next });
  }

  function changeVenue(next) {
    onChange({ venue: next });
  }

  // Following a person lasts through jumps along the progress bar, which replay the
  // same plan and seed, and ends when the plan changes or Reset is pressed.
  const samePlan = picked && picked.settings === settings && picked.network === network && picked.seed === seed;
  const pickedId = samePlan ? picked.id : null;
  const pickedPerson = pickedId === null ? null : (simulation?.people.find((p) => p.id === pickedId) ?? null);
  const pick = useCallback(
    (id) => setPicked(id === null ? null : { settings, network, seed, id }),
    [settings, network, seed],
  );

  // Follow someone without pointing at them: the next person in the venue now,
  // after the one already followed. Works from the keyboard and in both views.
  // Returns whether there was anyone to follow.
  const [followNote, setFollowNote] = useState(null);
  function followSomeone() {
    const present = (simulation?.people ?? []).filter((p) => p.state !== 'coming' && p.state !== 'gone');
    if (!present.length) {
      const ended = simulation && simulation.time > 0;
      setFollowNote({ at: simulation?.time, text: ended ? 'Everyone has left. Press Reset, then Play.' : 'Nobody is in the venue yet. Press Play, then try again.' });
      return false;
    }
    setFollowNote(null);
    pick((present.find((p) => p.id > (pickedId ?? -1)) ?? present[0]).id);
    return true;
  }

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
          <div className="flex flex-wrap items-center gap-2">
            {onImport && (
              <button type="button" className="btn" onClick={onImport}>
                <PictureIcon /> Import from a picture
              </button>
            )}
            <VenueSize
              venue={venue}
              onResize={(width, height) => onChange({ venue: resizeVenue(venue, width, height) })}
              onLook={(changes) => {
                const next = { ...venue, ...changes };
                for (const key of Object.keys(changes)) if (changes[key] === undefined) delete next[key];
                onChange({ venue: next });
              }}
            />
          </div>
        ) : (
          <p className="text-sm text-neutral-600">
            {venue.width} × {venue.height} meters. Each square is 1 meter.
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <ViewSwitch view={view} onChange={setView} />
        <HeatToggle on={Boolean(heatMode)} disabled={!simulation} onChange={(on) => setHeatMode(on ? DEFAULT_HEAT_MODE : null)} />
        <button
          ref={presentRef}
          type="button"
          className="btn"
          disabled={!simulation}
          onClick={presentation.start}
          title="Fill the screen with the view, for showing to others. Press Escape to leave."
        >
          Present full screen
        </button>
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
      {view === '2d' && !noWebGL && (
        <p className="mt-2 text-sm text-neutral-600">
          {weakDevice
            ? `${weakDevice} We suggest staying with the top view, which shows the same simulation.`
            : `3D can be laggy on older computers. It works best with ${RECOMMENDED_MEMORY_GB} GB of memory (RAM) or more and a graphics chip from the last few years. If it’s slow, stay with the top view: it shows the same simulation.`}
        </p>
      )}

      {building && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Add to the venue">
          <Catalog
            placesFull={settings.stations.length >= MAX_STATIONS}
            prefs={prefs}
            outdoor={Boolean(venue.outdoor)}
            onFavorite={(key) => setPrefs((p) => toggleFavorite(p, key))}
            onChoose={startPlacing}
            pieces={pieces}
            placesLeft={MAX_STATIONS - settings.stations.length}
            onRemovePiece={forgetPiece}
          />
        </div>
      )}
      {placingNow && (
        <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-800/40 bg-blue-50 p-3 text-sm text-neutral-900">
          <p className="max-w-prose">
            <strong className="font-semibold">Placing {placingNow.label.toLowerCase()}</strong>, {meters(placingNow.w)} × {meters(placingNow.h)} m.
            Click or tap the floor plan to put it down, as many times as you like. Red means it doesn’t fit there.
          </p>
          <div className="flex gap-2">
            <button ref={freeSpot} type="button" className="btn" onClick={() => add(placingNow)}>
              Put one in a free spot
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setPlacing(null)}>
              Done
            </button>
          </div>
        </div>
      )}

      {pieceNote && (
        <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-300 bg-white p-3 text-sm">
          <p className="max-w-prose">{pieceNote.text}</p>
          <div className="flex gap-2">
            {pieceNote.undo && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const next = savePiece(pieces, pieceNote.undo);
                  if (next) setPieces(next);
                  setPieceNote(null);
                }}
              >
                Undo
              </button>
            )}
            <button type="button" className="btn" onClick={() => setPieceNote(null)}>
              Close
            </button>
          </div>
        </div>
      )}
      {shapingNow && (
        <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-800/40 bg-blue-50 p-3 text-sm text-neutral-900">
          <p className="max-w-prose">
            <strong className="font-semibold">Shaping the line for {objectName(shapingNow, venue, settings.stations)}.</strong>{' '}
            {shapingNow.queue
              ? `Keep clicking to add corners. Room for ${lineRoom(shapingNow)?.room ?? 0} people.`
              : 'Click the floor plan where the line should go, starting beside the counter, then at each corner.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" disabled={!shapingNow.queue} onClick={() => setQueue(shapingNow, shapingNow.queue.slice(0, -1))}>
              Remove last corner
            </button>
            <button type="button" className="btn" disabled={!shapingNow.queue} onClick={() => setQueue(shapingNow, null)}>
              Start over
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setShaping(null)}>
              Done
            </button>
          </div>
        </div>
      )}

      {noWebGL && view === '2d' && (
        <p role="status" className="mt-3 text-sm text-neutral-700">
          The 3D view couldn’t start in this browser, so you’re seeing the top view. It shows the same simulation.
        </p>
      )}
      <div
        ref={stageRef}
        tabIndex={-1}
        role={presenting ? 'dialog' : undefined}
        aria-modal={presenting || undefined}
        aria-label={presenting ? 'Presenting the venue' : undefined}
        className={presenting ? 'fixed inset-0 z-50 flex items-center justify-center outline-none' : 'mt-3 outline-none'}
        style={presenting ? { background: '#101114', cursor: presentation.controlsHidden ? 'none' : undefined } : undefined}
      >
        <div
          className="w-full"
          // Fit the whole venue on screen.
          style={presenting ? { width: `min(100%, calc(100dvh * ${venue.width / venue.height}))` } : undefined}
        >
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
              onTopView={() => setView('2d')}
              pickedId={pickedId}
              onPick={pick}
              onFollowSomeone={followSomeone}
              heatMode={heatMode}
              network={network}
              presenting={presenting}
              controlsHidden={presentation.controlsHidden}
            />
          </Suspense>
        ) : (
        <FloorPlan
          editable={editable && !presenting}
          zoomButtons={!presenting}
          settings={settings}
          venue={venue}
          simulation={simulation}
          playing={playing}
          clock={clock}
          selectedIds={selectedIds}
          onSelect={select}
          onMoveMany={moveMany}
          onDuplicate={duplicate}
          pickedId={pickedId}
          onPick={pick}
          heatMode={heatMode}
          network={network}
          onDelete={remove}
          onMove={moveObject}
          placing={placingNow}
          onPlace={(spot) => add(placingNow, spot)}
          shaping={Boolean(shapingNow)}
          onShape={(point) => shapingNow && (shapingNow.queue?.length ?? 0) < 30 && setQueue(shapingNow, [...(shapingNow.queue ?? []), point])}
        />
        )}
        </div>
        {presenting && (
          <PresentControls
            playback={playback}
            simulation={simulation}
            settings={settings}
            finished={finishedPlaying}
            view={view}
            onView={setView}
            following={pickedPerson ? pickedId : null}
            onStopFollowing={() => setPicked(null)}
            onExit={presentation.stop}
            hidden={presentation.controlsHidden}
          />
        )}
      </div>

      {heatMode && simulation && (
        <HeatLegend mode={heatMode} onMode={setHeatMode} simulation={simulation} venue={venue} names={names} />
      )}

      <div className="mt-2 flex min-h-10 flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-4 text-sm" aria-label="Ring colors under people">
          {Object.values(PERSON_COLORS).map(({ color, label }) => (
            <li key={label} className="flex items-center gap-1.5">
              <span className="size-3.5 rounded-full border-[3px]" style={{ borderColor: color }} aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
        {simulation && (
          <div className="flex items-center gap-2">
            <p role="status" className="text-sm text-neutral-600">
              {followNote?.at === simulation.time ? followNote.text : ''}
            </p>
            <button type="button" className="btn" onClick={followSomeone} title="Or click anyone on the plan">
              {pickedPerson ? 'Follow someone else' : 'Follow someone'}
            </button>
          </div>
        )}
      </div>
      {building && selected && (
        <div className="mt-2 rounded-lg border border-neutral-300 bg-white p-3">
          <ObjectTools
            object={selected}
            name={objectName(selected, venue, settings.stations)}
            venue={venue}
            color={selected.type === 'station' ? selectedPlace?.station.color : selected.color}
            canDelete={!isLastStation(selected)}
            onDelete={() => remove(selected)}
            onChange={moveObject}
            onSet={(changes) => changeVenue(updateObject(venue, selected.id, changes))}
            onLabel={(label) => changeVenue(updateObject(venue, selected.id, { label }))}
            onColor={(color) => {
              if (selected.type !== 'station') return changeVenue(updateObject(venue, selected.id, { color }));
              // A place's color lives with its settings, so the list of places shows it too.
              const stations = settings.stations.map((s) => {
                if (s.id !== selected.stationId) return s;
                const rest = { ...s };
                delete rest.color;
                return color && color !== placeColor(rest) ? { ...rest, color } : rest;
              });
              onChange({ settings: { ...settings, stations } });
            }}
            onLock={(locked) => changeVenue(setLocked(venue, [selected.id], locked))}
            onUngroup={() => changeVenue(ungroupObjects(venue, withGroups(venue, [selected.id])))}
            onDuplicate={duplicate}
            line={selected.type === 'station' ? lineRoom(selected) : null}
            onSavePiece={saveSelection}
            onShapeLine={() => startShaping(selected)}
            onAutoLine={() => setQueue(selected, null)}
          />
          <p className="mt-2 text-sm text-neutral-600">
            {selected.locked
              ? 'Locked: it stays where it is, and layout suggestions leave it alone.'
              : 'Drag a corner to resize. Arrow keys move it (Shift for 2 m), R turns it. Hold Shift and click to select more.'}
          </p>
        </div>
      )}
      {building && selectedMany && (
        <div className="mt-2 rounded-lg border border-neutral-300 bg-white p-3">
          <SelectionTools
            objects={selectedMany}
            onGroup={() => changeVenue(groupObjects(venue, selectedIds))}
            onUngroup={() => changeVenue(ungroupObjects(venue, selectedIds))}
            onLock={(locked) => changeVenue(setLocked(venue, selectedIds, locked))}
            onDuplicate={duplicate}
            onDelete={() => remove(null)}
            onSavePiece={saveSelection}
          />
          <p className="mt-2 text-sm text-neutral-600">
            Drag any of them to move them together. Arrow keys move them too. Hold Shift and click to add or take away.
          </p>
        </div>
      )}

      {building && selectedPlace && (
        <section className="mt-3 rounded-lg border border-neutral-300 bg-white p-3" aria-label={`Settings for ${selectedPlace.station.name}`}>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold">{selectedPlace.station.name || 'Place'}</h3>
            <button type="button" className="btn" onClick={() => setSelection([])}>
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

      <PlaybackBar
        playback={playback}
        simulation={simulation}
        finished={finishedPlaying}
        onReset={reset}
        onSkip={() => simulation && playback.seek(simulation.end)}
      />
      {simulation ? (
        <dl className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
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

const meters = (value) => (Math.round(value * 10) / 10).toLocaleString('en-US');
