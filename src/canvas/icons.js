/**
 * Plain pictograms an organizer can put on any object, drawn the same way in
 * the top view, the 3D view and the editor. Each is a line drawing on a
 * 24 by 24 grid, drawn white on a round badge.
 */
export const ICONS = {
  info: { label: 'Information', path: 'M12 11v6 M12 7.5v.5' },
  food: { label: 'Food', path: 'M8 3v18 M5.5 3v4.5a2.5 2.5 0 0 0 5 0V3 M16.5 21V3c-2.5 2-2.5 7 0 9' },
  drink: { label: 'Drinks', path: 'M7 4h10l-1.6 16H8.6z M7.6 9h8.8' },
  restroom: { label: 'Restroom', path: 'M12 3.5v.5 M12 7.5v7 M8.5 10h7 M9.5 21l2.5-6.5 2.5 6.5' },
  firstaid: { label: 'First aid', path: 'M12 6v12 M6 12h12' },
  music: { label: 'Music', path: 'M9 17.5V6l10-2v11.5 M9 17.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M19 15.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0' },
  star: { label: 'Star', path: 'M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z' },
  heart: { label: 'Heart', path: 'M12 19.5s-7-4.3-7-9.6a3.9 3.9 0 0 1 7-2.4 3.9 3.9 0 0 1 7 2.4c0 5.3-7 9.6-7 9.6z' },
  arrow: { label: 'Arrow', path: 'M5 12h13 M13 7l5 5-5 5' },
  alert: { label: 'Attention', path: 'M12 6v8 M12 17.5v.5' },
};

const paths = new Map();
function pathOf(key) {
  if (!paths.has(key)) paths.set(key, new Path2D(ICONS[key].path));
  return paths.get(key);
}

/** A round badge with the icon, `size` pixels across, centered on (x, y). */
export function drawIcon(ctx, key, x, y, size, color = '#1d1d1f') {
  if (!ICONS[key]) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = Math.max(1, size * 0.08);
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  const glyph = size * 0.62;
  ctx.translate(x - glyph / 2, y - glyph / 2);
  ctx.scale(glyph / 24, glyph / 24);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(pathOf(key));
  ctx.restore();
}
