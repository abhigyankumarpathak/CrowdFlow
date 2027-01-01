import { useEffect, useMemo, useRef, useState } from 'react';
import { placeLooks, stationCounters } from '../canvas/looks';
import { objectName } from '../editor/objects';
import { RECOMMENDED_MEMORY_GB } from '../lib/device';
import { createScene } from './scene';

const CAMERAS = [
  { key: 'orbit', label: 'Orbit', hint: 'Drag to turn, scroll or pinch to zoom, right-drag to move.' },
  { key: 'overhead', label: 'Overhead', hint: 'Scroll or pinch to zoom, drag to move.' },
  {
    key: 'walk',
    label: 'Walk',
    hint: 'You start facing the longest line. Drag to look around. Use the arrow keys or W, A, S and D to walk, or scroll to step.',
  },
  {
    key: 'follow',
    label: 'Follow',
    hint: 'The camera stays with the person you picked. Drag to look around them, scroll to zoom. Click someone else to follow them instead.',
  },
];

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * The same venue and the same simulation run as the top view, in 3D, for
 * watching and presenting. It never steps the simulation: the editor's
 * playback loop does that, and this only draws what it finds.
 */
export default function VenueView3D({
  settings,
  venue,
  simulation,
  playing,
  clock,
  onUnavailable,
  onTopView,
  pickedId = null,
  onPick,
  onFollowSomeone,
  heatMode = null,
  network = null,
  presenting = false,
  controlsHidden = false,
}) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const live = useRef({ simulation, playing, heatMode });
  const [supported] = useState(hasWebGL);
  const [camera, setCamera] = useState(pickedId === null ? 'orbit' : 'follow');
  // Picking someone follows them with the camera (except while walking); letting them go returns to Orbit.
  const [lastPicked, setLastPicked] = useState(pickedId);
  if (pickedId !== lastPicked) {
    setLastPicked(pickedId);
    if (pickedId !== null && (camera === 'orbit' || camera === 'overhead')) setCamera('follow');
    if (pickedId === null && camera === 'follow') setCamera('orbit');
  }
  // Why 3D may feel laggy here: 'software' (no graphics chip in use) or 'frames' (measured slow), until dismissed.
  const [slow, setSlow] = useState(null);
  const names = useMemo(
    () => new Map(venue.objects.map((o) => [o.id, objectName(o, venue, settings.stations)])),
    [venue, settings.stations],
  );
  // The counter for each station, in the simulation's station order, so staff stand behind the right one.
  const counters = useMemo(() => stationCounters(venue, settings.stations), [venue, settings.stations]);
  const looks = useMemo(() => placeLooks(venue, settings.stations, network), [venue, settings.stations, network]);

  useEffect(() => {
    live.current = { simulation, playing, heatMode };
  });

  // One renderer for as long as the view is open.
  useEffect(() => {
    if (!supported) return undefined;
    let scene;
    try {
      scene = createScene(canvasRef.current, {
        reducedMotion: reducedMotion(),
        onSlow: () => setSlow((was) => was ?? 'frames'),
      });
    } catch {
      onUnavailable?.();
      return undefined;
    }
    sceneRef.current = scene;
    if (scene.software) setSlow('software');
    const observer = new ResizeObserver(([entry]) => {
      scene.resize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(boxRef.current);
    let frame;
    const loop = () => {
      const { simulation: running, playing: moving, heatMode: heatShown } = live.current;
      scene.render(running, clock.current.ahead, moving, heatShown);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.dispose();
      sceneRef.current = null;
    };
  }, [clock, onUnavailable, supported]);

  const venueSize = `${venue.width}x${venue.height}`;
  useEffect(() => {
    sceneRef.current?.setVenue(venue, names, counters, looks);
  }, [venue, names, counters, looks]);

  useEffect(() => {
    sceneRef.current?.setMode(camera);
  }, [camera, venueSize]);

  useEffect(() => {
    sceneRef.current?.setSimulation(simulation);
  }, [simulation]);

  useEffect(() => {
    sceneRef.current?.setPicked(pickedId);
  }, [pickedId]);

  // A click (not a drag to turn the camera) follows the person under the pointer.
  const press = useRef(null);

  // Pausing, resetting and skipping ahead all re-render, so draw again.
  useEffect(() => {
    sceneRef.current?.invalidate();
  });

  function chooseCamera(key) {
    // Follow needs someone to follow: pick the next person in the venue, if anyone is there.
    if (key === 'follow' && pickedId === null && !onFollowSomeone?.()) return;
    setCamera(key);
  }

  const cameraButtons = (
    <div className="flex gap-1" role="group" aria-label="Camera">
      {CAMERAS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          className={`btn px-3 ${key === camera ? 'btn-on' : ''}`}
          aria-pressed={key === camera}
          disabled={key === 'follow' && !simulation}
          onClick={() => chooseCamera(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (!supported) {
    return (
      <p role="alert" className="rounded-lg border border-neutral-300 bg-neutral-50 p-4 text-sm">
        This browser can’t show the 3D view, because WebGL is turned off or not supported. The top view shows the
        same simulation.
      </p>
    );
  }

  return (
    <div>
      {slow && slow !== 'dismissed' && !presenting && (
        <div role="status" className="mb-2 rounded-lg border border-neutral-300 bg-blue-50 p-3 text-sm text-neutral-900">
          <p>
            {slow === 'software'
              ? 'This browser is drawing 3D without the graphics chip, so it will likely be laggy.'
              : '3D is running slowly on this computer.'}{' '}
            The top view shows the same simulation and runs smoothly on almost any computer. 3D works best with{' '}
            {RECOMMENDED_MEMORY_GB} GB of memory (RAM) or more and a graphics chip from the last few years.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {onTopView && (
              <button type="button" className="btn btn-primary" onClick={onTopView}>
                Switch to top view
              </button>
            )}
            <button type="button" className="btn" onClick={() => setSlow('dismissed')}>
              Keep 3D
            </button>
          </div>
        </div>
      )}
      <div
        ref={boxRef}
        className={`relative w-full overflow-hidden bg-neutral-100 ${presenting ? '' : 'rounded-lg border border-neutral-400'}`}
        style={{ aspectRatio: `${venue.width} / ${venue.height}`, minHeight: presenting ? undefined : '18rem' }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="3D view of the venue with simulated people"
          tabIndex={camera === 'walk' ? 0 : -1}
          className="absolute inset-0 h-full w-full touch-none"
          onKeyDown={(e) => {
            if (sceneRef.current?.key(e.key)) e.preventDefault();
          }}
          onPointerDown={(e) => {
            press.current = [e.clientX, e.clientY];
          }}
          onPointerUp={(e) => {
            const start = press.current;
            press.current = null;
            if (!onPick || !simulation || !start) return;
            if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) return;
            onPick(sceneRef.current?.pick(e.clientX, e.clientY) ?? null);
          }}
        />
        {presenting && (
          <div
            className={`chrome absolute top-3 left-3 rounded-xl p-1 transition-opacity duration-300 motion-reduce:transition-none ${
              controlsHidden ? 'pointer-events-none opacity-0' : ''
            }`}
          >
            {cameraButtons}
          </div>
        )}
      </div>
      {!presenting && (
        <>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {cameraButtons}
            <div className="flex flex-wrap gap-1" role="group" aria-label="Move the camera">
              <button type="button" className="btn px-3" onClick={() => sceneRef.current?.turn(Math.PI / 8)}>
                Turn left
              </button>
              <button type="button" className="btn px-3" onClick={() => sceneRef.current?.turn(-Math.PI / 8)}>
                Turn right
              </button>
              <button type="button" className="btn px-3" onClick={() => sceneRef.current?.zoom(0.8)}>
                {camera === 'walk' ? 'Step forward' : 'Closer'}
              </button>
              <button type="button" className="btn px-3" onClick={() => sceneRef.current?.zoom(1.25)}>
                {camera === 'walk' ? 'Step back' : 'Farther'}
              </button>
              <button type="button" className="btn px-3" onClick={() => sceneRef.current?.frameCamera()}>
                Reset view
              </button>
            </div>
          </div>
          <p className="mt-2 text-sm text-neutral-600">{CAMERAS.find((c) => c.key === camera).hint}</p>
        </>
      )}
    </div>
  );
}
