export function formatWait(seconds) {
  const total = Math.round(seconds);
  if (total < 60) return `${total} sec`;
  if (total >= 3600) return `${Math.floor(total / 3600)} hr ${Math.round((total % 3600) / 60)} min`;
  const rest = total % 60;
  return rest ? `${Math.floor(total / 60)} min ${rest} sec` : `${total / 60} min`;
}

export const formatCount = (n) => Math.round(n).toLocaleString();

export const people = (n) => `${formatCount(n)} ${Math.round(n) === 1 ? 'person' : 'people'}`;
