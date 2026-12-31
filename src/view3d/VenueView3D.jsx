import { useEffect, useMemo, useRef, useState } from 'react';
import { objectName } from '../editor/objects';
import { createScene } from './scene';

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
export default function VenueView3D({ settings, venue, simulation, playing, clock, onUnavailable }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const live = useRef({ simulation, playing });
  const [supported] = useState(hasWebGL);
  const names = useMemo(
    () => new Map(venue.objects.map((o) => [o.id, objectName(o, venue, settings.stations)])),
    [venue, settings.stations],
  );

  useEffect(() => {
    live.current = { simulation, playing };
  });

  // One renderer for as long as the view is open.
  useEffect(() => {
    if (!supported) return undefined;
    let scene;
    try {
      scene = createScene(canvasRef.current, { reducedMotion: reducedMotion() });
    } catch {
      onUnavailable?.();
      return undefined;
    }
    sceneRef.current = scene;
    const observer = new ResizeObserver(([entry]) => {
      scene.resize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(boxRef.current);
    let frame;
    const loop = () => {
      const { simulation: running, playing: moving } = live.current;
      scene.render(running, clock.current.ahead, moving);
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
    sceneRef.current?.setVenue(venue, names);
  }, [venue, names]);

  useEffect(() => {
    sceneRef.current?.frameCamera();
  }, [venueSize]);

  useEffect(() => {
    sceneRef.current?.setSimulation(simulation);
  }, [simulation]);

  // Pausing, resetting and skipping ahead all re-render, so draw again.
  useEffect(() => {
    sceneRef.current?.invalidate();
  });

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
      <div
        ref={boxRef}
        className="relative w-full overflow-hidden rounded-lg border border-neutral-400 bg-neutral-100"
        style={{ aspectRatio: `${venue.width} / ${venue.height}`, minHeight: '18rem' }}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="3D view of the venue with simulated people"
          className="absolute inset-0 h-full w-full touch-none"
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-neutral-600">Drag to turn, scroll or pinch to zoom, right-drag to move.</p>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Camera">
          <button type="button" className="btn px-3" onClick={() => sceneRef.current?.orbit(Math.PI / 8)}>
            Turn left
          </button>
          <button type="button" className="btn px-3" onClick={() => sceneRef.current?.orbit(-Math.PI / 8)}>
            Turn right
          </button>
          <button type="button" className="btn px-3" onClick={() => sceneRef.current?.zoom(0.8)}>
            Closer
          </button>
          <button type="button" className="btn px-3" onClick={() => sceneRef.current?.zoom(1.25)}>
            Farther
          </button>
          <button type="button" className="btn px-3" onClick={() => sceneRef.current?.frameCamera()}>
            Reset view
          </button>
        </div>
      </div>
    </div>
  );
}
