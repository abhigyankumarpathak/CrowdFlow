import { ARRIVAL_PATTERNS } from '../sim/arrivals';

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
    ...settings.stations.map((s) => [
      s.name,
      `${s.staff} staff, ${s.serviceSeconds} seconds per ${s.groupsTogether ? 'group' : 'visitor'}${
        settings.stations.length > 1 && (s.visitPercent ?? 100) < 100 ? `, ${s.visitPercent}% of visitors stop here` : ''
      }`,
    ]),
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
