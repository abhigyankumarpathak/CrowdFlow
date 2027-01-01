import { HEAT_BANDS, HEAT_EMPTY, bandOf } from '../lib/heatBands';

/**
 * Paint densities into a small picture, one pixel per square, colored by
 * band. Drawn scaled up with smoothing, it gives soft edges between bands
 * while every square keeps its band's color.
 */
export function paintHeat(target, values, cols, rows) {
  if (target.width !== cols) target.width = cols;
  if (target.height !== rows) target.height = rows;
  const ctx = target.getContext('2d');
  const image = ctx.createImageData(cols, rows);
  const { data } = image;
  for (let i = 0; i < values.length; i++) {
    const density = values[i];
    if (density < HEAT_EMPTY) continue;
    const band = bandOf(density);
    const [r, g, b] = band.rgb;
    // Quiet areas fade in, so a few people don't paint the whole floor green.
    const alpha = band === HEAT_BANDS[0] ? 70 + 90 * Math.min(1, density) : 180;
    data.set([r, g, b, alpha], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return target;
}

let picture = null;

/** The heat map over the floor plan, in meters times `scale` pixels. */
export function drawHeat(ctx, heat, values, scale) {
  picture ??= document.createElement('canvas');
  paintHeat(picture, values, heat.cols, heat.rows);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(picture, 0, 0, heat.cols * heat.cell * scale, heat.rows * heat.cell * scale);
  ctx.restore();
}

/**
 * The densities to show for a view mode: the average over the event so far
 * ('average', the heat map proper), the busiest minute each square has had
 * ('peak'), or crowd density at this moment ('now').
 */
export function heatValues(simulation, mode) {
  const heat = simulation?.heat;
  if (!heat || !mode) return null;
  if (mode === 'average') return heat.average;
  return mode === 'peak' ? heat.peak : heat.now();
}
