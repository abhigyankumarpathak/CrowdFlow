import { formatCount } from '../lib/format';

const percent = (part, whole) => (whole > 0 ? `${Math.round((100 * part) / whole)}%` : '—');

const REASONS = {
  done: 'Did everything they meant to',
  'out of time': 'Ran out of time',
  'worn out': 'Worn out',
  'frustrated after long waits': 'Frustrated after long waits',
  'gave up on something they came for': 'Gave up on something they came for',
};

/** What Lifelike visitors did: lines they skipped or left, booths, skipped plans and why people left. */
export function BehaviorResults({ result, stations }) {
  const life = result.lifelike;
  const totals = life.places.reduce(
    (t, p) => ({ arrived: t.arrived + p.joined + p.balked, balked: t.balked + p.balked, reneged: t.reneged + p.reneged, switched: t.switched + p.switched }),
    { arrived: 0, balked: 0, reneged: 0, switched: 0 },
  );
  const joined = totals.arrived - totals.balked;
  // Share leaving a line, by how long they had waited, over every place.
  const byWait = life.places[0].byWait.map((_, b) => {
    const reached = life.places.reduce((s, p) => s + p.byWait[b].reached, 0);
    const left = life.places.reduce((s, p) => s + p.byWait[b].left, 0);
    return { from: life.places[0].byWait[b].from, to: life.places[0].byWait[b + 1]?.from, reached, left };
  });
  const reasons = Object.entries(life.reasons).sort((a, b) => b[1] - a[1]);
  const lined = stations.map((s, i) => ({ s, p: life.places[i] })).filter(({ p }) => p.joined + p.balked > 0);

  return (
    <section className="mt-5 border-t border-neutral-200 pt-4" aria-labelledby="behavior-heading">
      <h3 id="behavior-heading" className="font-semibold">
        How visitors behaved
      </h3>
      <p className="text-sm text-neutral-600">From Lifelike visitors. These depend on behavior numbers that are mostly estimates.</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Didn’t join a line" value={percent(totals.balked, totals.arrived)} note={`${formatCount(totals.balked)} times a line looked too long`} />
        <Stat label="Left a line" value={percent(totals.reneged, joined)} note={`${formatCount(totals.reneged)} people gave up partway`} />
        <Stat label="Switched lines" value={formatCount(totals.switched)} />
        {life.boothCount > 0 && (
          <>
            <Stat label="Booth stops per person" value={life.boothStopsPerPerson.toFixed(1)} note={`Of ${life.boothCount} booths and activities`} />
            <Stat
              label="Stopped at more than half"
              value={percent(life.diligentShare, 1)}
              note="About 30% in museum tracking studies"
            />
            {life.meanBoothStay > 0 && (
              <Stat
                label="Average stay at a booth"
                value={`${(life.meanBoothStay / 60).toFixed(1)} min`}
                note={`${percent(life.engagedShare, 1)} of stops were a real look, the rest short`}
              />
            )}
          </>
        )}
        <Stat label="Optional stops skipped" value={formatCount(life.skippedOptional)} note="Too far, too busy, too late or not interested" />
      </dl>

      {reasons.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-medium">Why people left</h4>
          <ul className="mt-1 grid gap-1 text-sm tabular-nums">
            {reasons.map(([reason, n]) => (
              <li key={reason} className="flex justify-between gap-4 border-b border-neutral-100 py-1">
                <span>{REASONS[reason] ?? reason}</span>
                <span className="font-semibold">{formatCount(n)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-neutral-600">People still there when the event ended aren’t listed.</p>
        </div>
      )}

      {lined.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="pb-2 text-left text-sm font-medium">Lines by place</caption>
            <thead>
              <tr className="border-b border-neutral-400">
                {['Place', 'Joined', 'Didn’t join', 'Left partway', 'Switched away'].map((h) => (
                  <th key={h} scope="col" className="py-2 pr-4 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lined.map(({ s, p }) => (
                <tr key={s.id} className="border-b border-neutral-200">
                  <th scope="row" className="py-2 pr-4 font-medium">
                    {s.name}
                  </th>
                  <td className="py-2 pr-4">{formatCount(p.joined)}</td>
                  <td className="py-2 pr-4">{percent(p.balked, p.joined + p.balked)}</td>
                  <td className="py-2 pr-4">{percent(p.reneged, p.joined)}</td>
                  <td className="py-2 pr-4">{formatCount(p.switched)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totals.reneged > 0 && (
        <figure className="mt-4">
          <figcaption className="text-sm font-medium">When people left a line, by minutes waited</figcaption>
          <p className="text-sm text-neutral-600">Of the people who had waited this long, the share who left before their turn.</p>
          <ul className="mt-2 grid gap-1">
            {byWait
              .filter((b) => b.reached > 0)
              .map((b) => {
                const share = b.left / b.reached;
                return (
                  <li key={b.from} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-sm tabular-nums">
                    <span>{b.to ? `${b.from}–${b.to} min` : `${b.from}+ min`}</span>
                    <span className="h-2.5 rounded-full bg-neutral-100" aria-hidden="true">
                      <span className="block h-full rounded-full bg-orange-600" style={{ width: `${Math.min(100, share * 200)}%` }} />
                    </span>
                    <span className="text-right">{percent(b.left, b.reached)}</span>
                  </li>
                );
              })}
          </ul>
        </figure>
      )}
    </section>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="flex flex-col rounded-lg bg-neutral-100 p-3">
      <dt className="text-sm text-neutral-700">{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
      {note && <dd className="text-sm text-neutral-600">{note}</dd>}
    </div>
  );
}
