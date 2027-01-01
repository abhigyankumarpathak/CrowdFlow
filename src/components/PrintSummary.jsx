import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { drawVenue } from '../canvas/draw';
import { placeLooks } from '../canvas/looks';
import { objectName } from '../editor/objects';
import { RESULTS_NOTE } from '../lib/exportResults';
import { behaviorTotals } from '../lib/behaviorTotals';
import { formatCount, formatWait } from '../lib/format';
import { LEAVE_REASONS } from '../lib/labels';
import { ARRIVAL_PATTERNS } from '../sim/arrivals';
import { CROWDS } from '../sim/behavior';
import { isStaffed, kindOf, placeSummary } from '../sim/places';

const percent = (part, whole) => (whole > 0 ? `${Math.round((100 * part) / whole)}%` : '—');

/**
 * A plain report of the plan and its results for printing or saving as a PDF.
 * It is hidden on screen. While it is on the page, printing shows it in place
 * of the editing screen, whether from the button or the browser's own Print.
 */
export function PrintSummary({ name, settings, venue, result, comparison, seed, model }) {
  const { stations } = settings;
  const life = result.lifelike;
  const totals = life ? behaviorTotals(life) : null;
  const reasons = life ? Object.entries(life.reasons).sort((a, b) => b[1] - a[1]) : [];
  const staffed = stations.map((s, i) => [s, i]).filter(([s]) => isStaffed(s));
  const sameStaff = (a, b) => a.staff.every((n, i) => n === b.staff[i]);
  const printed = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

  return createPortal(
    <article className="print-summary">
      <header>
        <p className="print-kicker">CrowdFlow · results summary · {printed}</p>
        <h1>{name}</h1>
        <p>
          {formatCount(settings.attendance)} people over {settings.durationMinutes} minutes ·{' '}
          {ARRIVAL_PATTERNS[settings.arrivalPattern] ?? settings.arrivalPattern} arrivals · {settings.totalStaff} staff
          {settings.opensAtMinute ? ` · places open at minute ${settings.opensAtMinute}` : ''}
          {' · '}
          {settings.lifelike
            ? `Lifelike visitors on (${(CROWDS[settings.crowd] ?? CROWDS.mixed).label.toLowerCase()}${settings.needs ? ', with restrooms, hunger, thirst and tiredness' : ''})`
            : 'Lifelike visitors off'}
        </p>
      </header>

      {comparison && (
        <section>
          <h2>Staffing</h2>
          <p className="print-answer">{comparison.headline}</p>
          <p>{comparison.detail}</p>
          <table>
            <caption>Averages from {comparison.trials} simulated events per row, all with the same arrivals.</caption>
            <thead>
              <tr>
                {staffed.map(([s]) => (
                  <th key={s.id}>{s.name}</th>
                ))}
                <th>Middle wait</th>
                <th>Long wait</th>
                <th>Not finished</th>
                <th>Plan</th>
              </tr>
            </thead>
            <tbody>
              {comparison.rows.slice(0, 6).map((row) => (
                <tr key={row.staff.join('-')}>
                  {staffed.map(([s, i]) => (
                    <td key={s.id}>{row.staff[i]}</td>
                  ))}
                  <td>{formatWait(row.medianWait)}</td>
                  <td>{formatWait(row.p95Wait)}</td>
                  <td>{formatCount(row.unfinished)}</td>
                  <td>
                    {[sameStaff(row, comparison.best) && 'Best', sameStaff(row, comparison.current) && 'Your plan']
                      .filter(Boolean)
                      .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section>
        <h2>Results for this plan</h2>
        <dl className="print-cards">
          <Card label="Middle wait" value={formatWait(result.medianWait)} note="Half wait less" />
          <Card label="Long wait" value={formatWait(result.p95Wait)} note="19 in 20 wait less" />
          <Card label="Average wait" value={formatWait(result.meanWait)} />
          <Card label="Longest line" value={formatCount(result.peakQueue)} note="At one place" />
          <Card label="Finished" value={formatCount(result.finished)} note={`${formatCount(result.perHour)} per hour`} />
          <Card
            label="Not finished"
            value={formatCount(result.unfinished)}
            note={`${formatCount(result.leftEarly)} left early, ${formatCount(result.stillThere)} still there`}
          />
        </dl>
      </section>

      <section className="print-two">
        <div>
          <h2>Venue</h2>
          <VenuePicture venue={venue} stations={stations} />
          <p className="print-small">
            {venue.width} × {venue.height} meters
          </p>
        </div>
        <div>
          <h2>Places</h2>
          <table>
            <thead>
              <tr>
                <th>Place</th>
                <th>Set up</th>
                <th>Served</th>
                <th>Long wait</th>
              </tr>
            </thead>
            <tbody>
              {stations.map((s, i) => {
                const p = result.places[i];
                const scheduled = kindOf(s) === 'scheduled';
                return (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{placeSummary(s)}</td>
                    <td>{formatCount(p.served ?? p.visits)}</td>
                    <td>{scheduled ? 'No line' : formatWait(p.p95Wait)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {settings.visitorGroups?.length > 1 && (
        <section>
          <h2>By visitor group</h2>
          <table>
            <thead>
              <tr>
                <th>Group</th>
                <th>People</th>
                <th>Middle wait</th>
                <th>Long wait</th>
                <th>Not finished</th>
              </tr>
            </thead>
            <tbody>
              {settings.visitorGroups.map((g, i) => (
                <tr key={g.id ?? i}>
                  <td>{g.name}</td>
                  <td>{formatCount(result.groups[i].people)}</td>
                  <td>{formatWait(result.groups[i].medianWait)}</td>
                  <td>{formatWait(result.groups[i].p95Wait)}</td>
                  <td>{formatCount(result.groups[i].unfinished)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {life && (
        <section>
          <h2>How visitors behaved</h2>
          <p>
            {percent(totals.balked, totals.arrived)} of the time a line looked too long to join.{' '}
            {percent(totals.reneged, totals.joined)} of people who joined a line left before their turn.{' '}
            {formatCount(totals.switched)} line switches. {formatCount(life.skippedOptional)} optional stops skipped.
            {life.boothCount > 0 &&
              ` ${life.boothStopsPerPerson.toFixed(1)} booth stops per person; ${percent(life.diligentShare, 1)} stopped at more than half the booths.`}
          </p>
          {reasons.length > 0 && (
            <p>
              Why people left:{' '}
              {reasons.map(([reason, n]) => `${LEAVE_REASONS[reason] ?? reason} ${formatCount(n)}`).join(' · ')}.
            </p>
          )}
          <p className="print-small">These depend on behavior numbers that are mostly our estimates.</p>
        </section>
      )}

      <footer>
        <h2>About the results</h2>
        <p>{RESULTS_NOTE}</p>
        <p className="print-small">
          Main assumptions: people arrive as set above; service times vary around the averages entered; staff work
          without breaks; walking
          speeds, group sizes and visitor behavior use published research where we found it and our estimates
          elsewhere. Seed {seed}, model version {model}.
        </p>
      </footer>
    </article>,
    document.body,
  );
}

function Card({ label, value, note }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="print-value">{value}</dd>
      {note && <dd className="print-small">{note}</dd>}
    </div>
  );
}

/** The layout, drawn once for the report. */
function VenuePicture({ venue, stations }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const width = 640;
    const scale = width / venue.width;
    canvas.width = width * 2;
    canvas.height = Math.round(venue.height * scale * 2);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const names = new Map(venue.objects.map((o) => [o.id, objectName(o, venue, stations)]));
    drawVenue(ctx, venue, names, scale, placeLooks(venue, stations));
  }, [venue, stations]);
  return <canvas ref={ref} className="print-venue" />;
}
