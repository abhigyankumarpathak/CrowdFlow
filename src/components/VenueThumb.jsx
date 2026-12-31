import { useEffect, useRef } from 'react';
import { drawVenue } from '../canvas/draw';
import { placeLooks } from '../canvas/looks';

/** A small drawing of a venue's layout, without people. */
export function VenueThumb({ venue, stations, className = '' }) {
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
      // Names would crowd a drawing this small, so places show by color only.
      drawVenue(ctx, venue, new Map(), scale, placeLooks(venue, stations));
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [venue, stations]);
  return (
    <canvas
      ref={ref}
      className={`block w-full rounded-lg ${className}`}
      style={{ aspectRatio: `${venue.width} / ${venue.height}` }}
      aria-hidden="true"
    />
  );
}
