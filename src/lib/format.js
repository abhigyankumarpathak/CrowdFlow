export function formatWait(seconds) {
  const total = Math.round(seconds);
  if (total < 60) return `${total} sec`;
  if (total >= 3600) {
    // Round to the minute first, so 1 hr 59 min 40 sec reads "2 hr", never "1 hr 60 min".
    const minutes = Math.round(total / 60);
    const rest = minutes % 60;
    return rest ? `${Math.floor(minutes / 60)} hr ${rest} min` : `${minutes / 60} hr`;
  }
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
