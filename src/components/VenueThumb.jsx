import { useEffect, useRef } from 'react';
import { drawVenue } from '../canvas/draw';
import { placeLooks } from '../canvas/looks';
import { objectName } from '../editor/objects';

/** A small drawing of a venue's layout, without people. Names only when asked, as they crowd a small drawing. */
export function VenueThumb({ venue, stations, names = false, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const draw = () => {
      const width = canvas.clientWidth || 280;
      const ratio = window.devicePixelRatio || 1;
      const scale = width / venue.width;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(venue.height * scale * ratio);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const labels = names ? new Map(venue.objects.map((o) => [o.id, objectName(o, venue, stations)])) : new Map();
      drawVenue(ctx, venue, labels, scale, placeLooks(venue, stations));
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [venue, stations, names]);
  return (
    <canvas
      ref={ref}
      className={`block w-full rounded-lg ${className}`}
      style={{ aspectRatio: `${venue.width} / ${venue.height}` }}
      aria-hidden="true"
    />
  );
}
