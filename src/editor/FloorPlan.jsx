import { useEffect, useRef, useState } from 'react';
import { drawPeople, drawVenue } from '../canvas/draw';
import { drawHeat, heatValues } from '../canvas/heat';
import { placeLooks, stationCounters } from '../canvas/looks';
import { objectName, rubberBand, snapInside } from './objects';

/**
 * The venue on a canvas, with a transparent button over each object for
 * dragging and keyboard focus. `clock.current.ahead` is the playback time
 * since the last simulation step.
 */
export function FloorPlan({ editable, settings, venue, simulation, playing, clock, selectedId, onSelect, onMove, onDelete, pickedId = null, onPick, heatMode = null }) {
  const canvasRef = useRef(null);
  const boxRef = useRef(null);
  const grab = useRef(null);
  const [width, setWidth] = useState(0);
  const [dragged, setDragged] = useState(null);

  const shown = dragged
    ? { ...venue, objects: venue.objects.map((o) => (o.id === dragged.id ? dragged : o)) }
    : venue;
  const scale = width / venue.width;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, []);

  // Runs after every render, so jumps and resets are drawn too.
  useEffect(() => {
    if (!width) return undefined;
    const canvas = canvasRef.current;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(venue.height * scale * ratio);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const names = new Map(shown.objects.map((o) => [o.id, objectName(o, shown, settings.stations)]));
    const counters = stationCounters(shown, settings.stations);
    const looks = placeLooks(shown, settings.stations);
    let frame;
    const paint = () => {
      drawVenue(ctx, shown, names, scale, looks);
      const heat = heatValues(simulation, heatMode);
      if (heat) drawHeat(ctx, simulation.heat, heat, scale);
      if (simulation) drawPeople(ctx, simulation, scale, clock.current.ahead, counters, pickedId);
    };
    const loop = () => {
      paint();
      frame = requestAnimationFrame(loop);
    };
    if (playing) loop();
    else paint();
    return () => cancelAnimationFrame(frame);
  });

  function pointerDown(event, object) {
    if (event.button !== 0) return;
    onSelect(object.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    grab.current = { x: event.clientX, y: event.clientY, object, moved: false };
  }

  function pointerMove(event) {
    if (!grab.current) return;
    const { x, y, object } = grab.current;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (!grab.current.moved && Math.hypot(dx, dy) < 3) return;
    grab.current.moved = true;
    setDragged({
      ...object,
      x: rubberBand(object.x + dx / scale, venue.width - object.w, venue.width),
      y: rubberBand(object.y + dy / scale, venue.height - object.h, venue.height),
    });
  }

  function pointerUp() {
    if (dragged) onMove(snapInside(dragged, venue));
    grab.current = null;
    setDragged(null);
  }

  function pointerCancel() {
    grab.current = null;
    setDragged(null);
  }

  return (
    <div
      ref={boxRef}
      className="relative w-full overflow-hidden rounded-lg border border-neutral-400 bg-white"
      style={{ aspectRatio: `${venue.width} / ${venue.height}` }}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (editable) onSelect(null);
        if (!onPick || !simulation) return;
        const box = e.currentTarget.getBoundingClientRect();
        onPick(nearestPerson(simulation, (e.clientX - box.left) / scale, (e.clientY - box.top) / scale)?.id ?? null);
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Floor plan with simulated people"
        className="pointer-events-none absolute inset-0 h-full w-full" />
      {editable &&
        scale > 0 &&
        shown.objects.map((object) => (
          <button
            key={object.id}
            type="button"
            aria-label={objectName(object, shown, settings.stations)}
            aria-pressed={object.id === selectedId}
            className={`absolute touch-none rounded-sm ${
              dragged?.id === object.id ? 'cursor-grabbing' : 'cursor-grab'
            } ${object.id === selectedId ? 'outline-3 outline-offset-2 outline-blue-600' : ''}`}
            // Thin objects get extra invisible space, so they are easy to grab.
            style={hitArea(object, scale)}
            onPointerDown={(e) => pointerDown(e, object)}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerCancel}
            onFocus={() => onSelect(object.id)}
            onKeyDown={(e) => {
              if (e.key === 'Delete' || e.key === 'Backspace') onDelete(object);
            }}
          />
        ))}
    </div>
  );
}

/** The person drawn closest to a point, within about an arm's length. */
function nearestPerson(simulation, x, y) {
  let best = null;
  let bestDistance = 0.8;
  for (const person of simulation.people) {
    if (person.state === 'coming') break;
    if (!person.body) continue;
    const d = Math.hypot(person.body.x - x, person.body.y - y);
    if (d < bestDistance) [best, bestDistance] = [person, d];
  }
  return best;
}

function hitArea({ x, y, w, h }, scale) {
  const width = Math.max(24, w * scale);
  const height = Math.max(24, h * scale);
  return {
    left: x * scale - (width - w * scale) / 2,
    top: y * scale - (height - h * scale) / 2,
    width,
    height,
  };
}
