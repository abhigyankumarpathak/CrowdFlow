export function formatWait(seconds) {
  const total = Math.round(seconds);
  if (total < 60) return `${total} sec`;
  if (total >= 3600) return `${Math.floor(total / 3600)} hr ${Math.round((total % 3600) / 60)} min`;
  const rest = total % 60;
  return rest ? `${Math.floor(total / 60)} min ${rest} sec` : `${total / 60} min`;
}

export const formatCount = (n) => Math.round(n).toLocaleString();

export const people = (n) => `${formatCount(n)} ${Math.round(n) === 1 ? 'person' : 'people'}`;

/** Event time as hh:mm:ss. */
export function clockText(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

/** A playback speed such as 10×, 2.5× or 0.25×. */
export function speedText(speed) {
  const rounded = speed >= 10 ? Math.round(speed) : Math.round(speed * 100) / 100;
  return `${rounded.toLocaleString()}×`;
}
