import { ARRIVAL_PATTERNS } from '../sim/arrivals';
import { kindOf } from '../sim/places';

function placeText(s, settings) {
  const share =
    settings.stations.length > 1 && !settings.visitorGroups?.length && (s.visitPercent ?? 100) < 100
      ? `, ${s.visitPercent}% of visitors stop here`
      : '';
  switch (kindOf(s)) {
    case 'self':
      return `Self-service, ${s.spots} at once, ${s.serviceSeconds} seconds per use${share}`;
    case 'stay':
      return `${s.spots} people at once, staying about ${Math.round(s.serviceSeconds / 60)} minutes${share}`;
    case 'scheduled':
      return `From minute ${s.startMinute} to ${s.endMinute}, room for ${s.spots}${share}`;
    default:
      return `${s.staff} staff, ${s.serviceSeconds} seconds per ${s.groupsTogether ? 'group' : 'visitor'}${share}`;
  }
}

/** The event setup as plain text, for people who can't edit it. */
export function EventSummary({ settings }) {
  const rows = [
    ['Expected attendance', settings.attendance.toLocaleString()],
    ['Event length', `${settings.durationMinutes} minutes`],
    ['How people arrive', ARRIVAL_PATTERNS[settings.arrivalPattern]],
    ...(settings.patienceMinutes
      ? [['Giving up', `After about ${settings.patienceMinutes} minutes in a line, on average`]]
      : []),
    ['Total staff', settings.totalStaff],
    ...settings.stations.map((s) => [s.name, placeText(s, settings)]),
    ...(settings.visitorGroups ?? []).map((g) => {
      const names = new Map(settings.stations.map((s) => [s.id, s.name]));
      const path = g.stops
        .map((stop) => stop.places.map((id) => names.get(id)).join(' or ') + (stop.percent < 100 ? ` (${stop.percent}%)` : ''))
        .join(', then ');
      return [`${g.name}, ${g.share}% of visitors`, path || 'No stops'];
    }),
  ];
  return (
    <section className="panel self-start" aria-labelledby="event-heading">
      <h2 id="event-heading" className="text-lg font-semibold">
        Event
      </h2>
      <dl className="mt-2 grid gap-3">
        {rows.map(([label, value], i) => (
          <div key={i}>
            <dt className="text-sm break-words text-neutral-600">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
