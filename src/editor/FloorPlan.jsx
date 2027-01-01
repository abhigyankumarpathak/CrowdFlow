import { isGround } from '../sim/floors';
import { useEffect, useRef, useState } from 'react';
import { drawGhost, drawPeople, drawVenue } from '../canvas/draw';
import { createGait } from '../canvas/gait';
import { LockIcon } from './ObjectTools';
import { drawHeat, heatValues } from '../canvas/heat';
import { placeLooks, stationCounters } from '../canvas/looks';
import { CELL } from '../sim/venue';
import { nudge, objectName, placement, resizeObject, rotateObject, rubberBand, snapRect, withGroups } from './objects';

const ZOOM = { min: 1, max: 8 };
const CORNERS = ['nw', 'ne', 'sw', 'se'];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * The venue on a canvas, with a transparent button over each object for
 * dragging and keyboard focus. `clock.current.ahead` is the playback time
 * since the last simulation step. Zoom with the buttons, a pinch or
 * Control-scroll; when zoomed in, drag the floor or scroll to move around.
 */
export function FloorPlan({
  editable,
  settings,
  venue,
  simulation,
  playing,
  clock,
  selectedIds = [],
  onSelect,
  onMove,
  onMoveMany,
  onDelete,
  onDuplicate,
  pickedId = null,
  onPick,
  heatMode = null,
  placing = null,
  onPlace = null,
  shaping = false,
  onShape = null,
}) {
  const canvasRef = useRef(null);
  const boxRef = useRef(null);
  const grab = useRef(null); // dragging an object or a resize handle
  const pan = useRef(null); // dragging the floor, or two fingers pinching
  const pointers = useRef(new Map());
  const [width, setWidth] = useState(0);
  const [dragged, setDragged] = useState(null);
  const [resizing, setResizing] = useState(false);
  const [ghost, setGhost] = useState(null); // where a piece being placed would land, and whether it fits
  const [ghostOf, setGhostOf] = useState(placing);
  if (ghostOf !== placing) {
    // A different piece, or none: forget where the last one would have gone.
    setGhostOf(placing);
    setGhost(null);
  }
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 }); // x, y: pixels scrolled from the top-left
  // Steps and fidgeting while people wait, for drawing only.
  const [gait] = useState(() => createGait({ reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false }));

  // While dragging: a resized object, or a whole selection moved by the same amount.
  const shown = !dragged
    ? venue
    : dragged.ids
      ? {
          ...venue,
          objects: venue.objects.map((o) => (dragged.ids.includes(o.id) && !o.locked ? { ...o, x: o.x + dragged.dx, y: o.y + dragged.dy } : o)),
        }
      : { ...venue, objects: venue.objects.map((o) => (o.id === dragged.id ? dragged : o)) };
  const pointerFocus = useRef(false); // a click focuses the button too; that focus shouldn't change the selection
  const base = width / venue.width;
  const height = venue.height * base;
  const scale = base * view.zoom;
  const ox = view.x;
  const oy = view.y;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, []);

  /** Zoom to `zoom` keeping the venue point under (px, py) on screen where it is. */
  function zoomAt(zoom, px, py) {
    setView((v) => {
      const next = clamp(zoom, ZOOM.min, ZOOM.max);
      const mx = (px + v.x) / (base * v.zoom);
      const my = (py + v.y) / (base * v.zoom);
      return fit({ zoom: next, x: mx * base * next - px, y: my * base * next - py });
    });
  }

  /** Keep the view over the venue. */
  function fit(v) {
    return {
      zoom: v.zoom,
      x: clamp(v.x, 0, width * v.zoom - width),
      y: clamp(v.y, 0, height * v.zoom - height),
    };
  }

  // Control-scroll or a trackpad pinch zooms; plain scrolling moves around once zoomed in.
  useEffect(() => {
    const box = boxRef.current;
    const onWheel = (event) => {
      const rect = box.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        zoomAt(view.zoom * Math.exp(-event.deltaY * 0.01), event.clientX - rect.left, event.clientY - rect.top);
        return;
      }
      if (view.zoom <= 1) return;
      const next = fit({ zoom: view.zoom, x: view.x + event.deltaX, y: view.y + event.deltaY });
      // At the edge, let the page scroll instead.
      if (next.x === view.x && next.y === view.y) return;
      event.preventDefault();
      setView(next);
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  });

  // A new venue size or a narrower window: keep the view inside.
  const [lastSize, setLastSize] = useState(`${width}x${height}`);
  if (lastSize !== `${width}x${height}`) {
    setLastSize(`${width}x${height}`);
    setView((v) => fit(v));
  }

  // Runs after every render, so jumps and resets are drawn too.
  useEffect(() => {
    if (!width) return undefined;
    const canvas = canvasRef.current;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, -ox * ratio, -oy * ratio);
    const names = new Map(shown.objects.map((o) => [o.id, objectName(o, shown, settings.stations)]));
    const counters = stationCounters(shown, settings.stations);
    const looks = placeLooks(shown, settings.stations);
    let frame;
    const paint = () => {
      drawVenue(ctx, shown, names, scale, looks);
      const heat = heatValues(simulation, heatMode);
      if (heat) drawHeat(ctx, simulation.heat, heat, scale);
      if (simulation) drawPeople(ctx, simulation, scale, clock.current.ahead, counters, pickedId, gait);
      if (placing && ghost) drawGhost(ctx, placing, ghost, scale);
    };
    const loop = () => {
      paint();
      frame = requestAnimationFrame(loop);
    };
    if (playing) loop();
    else paint();
    return () => cancelAnimationFrame(frame);
  });

  const toVenue = (event) => {
    const rect = boxRef.current.getBoundingClientRect();
    return [(event.clientX - rect.left + ox) / scale, (event.clientY - rect.top + oy) / scale];
  };

  function pointerDown(event, object, corner = null) {
    if (event.button !== 0) return;
    event.stopPropagation();
    pointerFocus.current = true;
    setTimeout(() => (pointerFocus.current = false), 0);
    // Shift, Command or Control adds to the selection, or takes away.
    if (!corner && (event.shiftKey || event.metaKey || event.ctrlKey)) {
      onSelect(object.id, { toggle: true });
      return;
    }
    const inSelection = selectedIds.includes(object.id);
    if (!inSelection) onSelect(object.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    const ids = corner ? [object.id] : inSelection ? selectedIds : withGroups(venue, [object.id]);
    grab.current = { x: event.clientX, y: event.clientY, object, corner, ids, moved: false };
  }

  function pointerMove(event) {
    if (!grab.current) return;
    const { x, y, object, corner } = grab.current;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    if (!grab.current.moved && Math.hypot(dx, dy) < 3) return;
    grab.current.moved = true;
    if (object.locked) return; // locked objects stay where they are
    if (corner) {
      setResizing(true);
      setDragged(resizeObject(object, corner, toVenue(event), venue));
      return;
    }
    // The whole selection moves together, tracking the pointer and stretching a little at the edge.
    const moving = venue.objects.filter((o) => grab.current.ids.includes(o.id) && !o.locked);
    const left = Math.min(...moving.map((o) => o.x));
    const top = Math.min(...moving.map((o) => o.y));
    const wide = Math.max(...moving.map((o) => o.x + o.w)) - left;
    const tall = Math.max(...moving.map((o) => o.y + o.h)) - top;
    setDragged({
      ids: grab.current.ids,
      dx: rubberBand(left + dx / scale, venue.width - wide, venue.width) - left,
      dy: rubberBand(top + dy / scale, venue.height - tall, venue.height) - top,
    });
  }

  function pointerUp() {
    if (dragged?.ids) onMoveMany(dragged.ids, dragged.dx, dragged.dy);
    else if (dragged) onMove(snapRect(dragged, venue));
    pointerCancel();
  }

  function pointerCancel() {
    grab.current = null;
    setDragged(null);
    setResizing(false);
  }

  // The floor itself: a tap selects nothing (or follows a person), a drag moves the view, two fingers zoom.
  function floorDown(event) {
    if (event.target !== event.currentTarget && event.target !== canvasRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pan.current = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: view.zoom, moved: true };
    } else {
      pan.current = { x: event.clientX, y: event.clientY, from: view, moved: false };
    }
  }

  function floorMove(event) {
    // While placing, the piece follows the pointer, in its real size.
    if (placing && pointers.current.size < 2) setGhost(placement(venue, placing, toVenue(event)));
    if (!pan.current || !pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    const rect = boxRef.current.getBoundingClientRect();
    if (pan.current.pinch && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt(pan.current.zoom * (distance / pan.current.pinch), (a[0] + b[0]) / 2 - rect.left, (a[1] + b[1]) / 2 - rect.top);
      return;
    }
    if (pan.current.pinch) return;
    const dx = event.clientX - pan.current.x;
    const dy = event.clientY - pan.current.y;
    if (!pan.current.moved && Math.hypot(dx, dy) < 4) return;
    pan.current.moved = true;
    const { from } = pan.current;
    setView(fit({ zoom: from.zoom, x: from.x - dx, y: from.y - dy }));
  }

  function floorUp(event) {
    pointers.current.delete(event.pointerId);
    const was = pan.current;
    if (pointers.current.size > 0) return;
    pan.current = null;
    if (!was || was.moved || event.type === 'pointercancel') return;
    if (shaping) {
      // Each tap adds the next corner of a line shaped by hand, in the middle of a grid square.
      const [x, y] = toVenue(event);
      const middle = (v, max) => Math.min(max - CELL / 2, Math.max(CELL / 2, (Math.floor(v / CELL) + 0.5) * CELL));
      onShape([middle(x, venue.width), middle(y, venue.height)]);
      return;
    }
    if (placing) {
      // A tap puts one down where it fits; keep tapping to add more in a row.
      const spot = placement(venue, placing, toVenue(event));
      setGhost(spot);
      if (spot.fits) onPlace(spot);
      return;
    }
    if (editable) onSelect(null);
    if (!onPick || !simulation) return;
    const [x, y] = toVenue(event);
    onPick(nearestPerson(simulation, x, y)?.id ?? null);
  }

  function objectKey(event, object) {
    const many = selectedIds.length > 1 && selectedIds.includes(object.id);
    if (event.key === 'Delete' || event.key === 'Backspace') {
      onDelete(object);
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      onDuplicate?.();
      return;
    }
    if (object.locked) return;
    if ((event.key === 'r' || event.key === 'R') && !many && !event.metaKey && !event.ctrlKey) {
      onMove(rotateObject(object, venue));
      event.preventDefault();
      return;
    }
    const step = event.shiftKey ? 2 : CELL;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    if (many || object.group) onMoveMany(many ? selectedIds : withGroups(venue, [object.id]), move[0], move[1]);
    else onMove(nudge(object, move[0], move[1], venue));
  }

  // Handles hide while an object is moved, but stay (and follow) while it is resized.
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const selected = editable && (!dragged || resizing) ? shown.objects.find((o) => o.id === selectedId && !o.locked) : null;

  return (
    <div className="relative">
      <div
        ref={boxRef}
        className="relative w-full overflow-hidden rounded-lg border border-neutral-400 bg-white"
        style={{ aspectRatio: `${venue.width} / ${venue.height}`, touchAction: view.zoom > 1 ? 'none' : 'pan-y' }}
        onPointerDown={floorDown}
        onPointerMove={floorMove}
        onPointerUp={floorUp}
        onPointerCancel={floorUp}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setGhost(null)}
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Floor plan with simulated people"
          className={`absolute inset-0 h-full w-full ${placing || shaping ? 'cursor-crosshair' : view.zoom > 1 ? 'cursor-move' : ''}`}
        />
        {placing && ghost && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute z-10 rounded-sm border-2 border-dashed ${ghost.fits ? 'border-green-700' : 'border-red-700 bg-red-500/25'}`}
            style={{ left: ghost.x * scale - ox, top: ghost.y * scale - oy, width: ghost.w * scale, height: ghost.h * scale }}
          >
            <span className="chrome absolute -top-7 left-0 rounded-md px-1.5 py-0.5 text-xs whitespace-nowrap">
              {ghost.fits ? `${meters(ghost.w)} × ${meters(ghost.h)} m` : ghost.outside ? 'Outside the venue' : 'Doesn’t fit here'}
            </span>
          </div>
        )}
        {editable &&
          scale > 0 &&
          // Floors and walkways first, so whatever stands on them is on top and easy to pick.
          [...shown.objects].sort((a, b) => isGround(b) - isGround(a)).map((object) => (
            <button
              key={object.id}
              type="button"
              aria-label={objectName(object, shown, settings.stations)}
              aria-pressed={selectedIds.includes(object.id)}
              aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown R Delete Meta+D"
              aria-description={object.locked ? 'Locked' : undefined}
              className={`absolute touch-none rounded-sm ${placing || shaping ? 'pointer-events-none' : ''} ${
                object.locked ? 'cursor-default' : dragged?.ids?.includes(object.id) || dragged?.id === object.id ? 'cursor-grabbing' : 'cursor-grab'
              } ${selectedIds.includes(object.id) ? 'outline-3 outline-offset-2 outline-blue-600' : ''}`}
              // Thin objects get extra invisible space, so they are easy to grab.
              style={hitArea(object, scale, ox, oy)}
              onPointerDown={(e) => pointerDown(e, object)}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              onPointerCancel={pointerCancel}
              onFocus={() => !pointerFocus.current && !selectedIds.includes(object.id) && onSelect(object.id)}
              onKeyDown={(e) => objectKey(e, object)}
            >
              {object.locked && (
                <span className="chrome absolute -top-2.5 -right-2.5 grid size-6 place-items-center rounded-full" aria-hidden="true">
                  <LockIcon className="size-3.5" />
                </span>
              )}
            </button>
          ))}
        {selected &&
          CORNERS.map((corner) => (
            <span
              key={corner}
              aria-hidden="true"
              className="absolute z-10 grid size-7 touch-none place-items-center"
              style={{
                left: (selected.x + (corner.includes('e') ? selected.w : 0)) * scale - ox - 14,
                top: (selected.y + (corner.includes('s') ? selected.h : 0)) * scale - oy - 14,
                cursor: corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize',
              }}
              onPointerDown={(e) => pointerDown(e, selected, corner)}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              onPointerCancel={pointerCancel}
            >
              <span className="size-3 rounded-full border-2 border-blue-600 bg-white shadow-sm" />
            </span>
          ))}
        {resizing && dragged && (
          <p
            className="chrome pointer-events-none absolute z-20 rounded-md px-2 py-0.5 text-sm tabular-nums"
            style={{ left: dragged.x * scale - ox, top: Math.max(4, dragged.y * scale - oy - 30) }}
          >
            {meters(dragged.w)} × {meters(dragged.h)} m
          </p>
        )}
      </div>
      <ZoomControls
        zoom={view.zoom}
        onZoom={(zoom) => zoomAt(zoom, width / 2, height / 2)}
        onFit={() => setView({ zoom: 1, x: 0, y: 0 })}
      />
    </div>
  );
}

const meters = (value) => (Math.round(value * 10) / 10).toLocaleString('en-US');

/** Zoom buttons floating over the corner of the floor plan. */
function ZoomControls({ zoom, onZoom, onFit }) {
  return (
    <div role="group" aria-label="Zoom" className="chrome absolute top-2 right-2 z-20 flex items-center gap-1 rounded-lg p-1">
      <button type="button" className="btn min-h-8 px-2.5" aria-label="Zoom out" disabled={zoom <= ZOOM.min} onClick={() => onZoom(zoom / 1.5)}>
        <span aria-hidden="true" className="text-lg leading-none">−</span>
      </button>
      {/* At 100% there is nothing to fit, so small screens leave it out to keep the plan clear. */}
      <button type="button" className={`btn min-h-8 min-w-16 px-2 tabular-nums ${zoom === 1 ? 'hidden sm:inline-flex' : ''}`} aria-label={`Fit the whole venue. Now ${Math.round(zoom * 100)}%`} disabled={zoom === 1} onClick={onFit}>
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" className="btn min-h-8 px-2.5" aria-label="Zoom in" disabled={zoom >= ZOOM.max} onClick={() => onZoom(zoom * 1.5)}>
        <span aria-hidden="true" className="text-lg leading-none">+</span>
      </button>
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

function hitArea({ x, y, w, h }, scale, ox, oy) {
  const width = Math.max(24, w * scale);
  const height = Math.max(24, h * scale);
  return {
    left: x * scale - (width - w * scale) / 2 - ox,
    top: y * scale - (height - h * scale) / 2 - oy,
    width,
    height,
  };
}
