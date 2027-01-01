import { ARRIVAL_PATTERNS } from '../sim/arrivals';
import { CROWDS } from '../sim/behavior';
import { PLACE_KINDS, isStaffed, kindOf } from '../sim/places';
import { behaviorTotals } from './behaviorTotals';
import { LEAVE_REASONS } from './labels';

/** Said with every download: what the numbers are and what they are not. */
export const RESULTS_NOTE =
  'Simulated results from the numbers and layout entered, under stated assumptions. They compare plans; they are not measurements from a real event and do not show that a venue is safe. Follow your venue’s rules and the local fire code.';

const pad = (n) => String(n).padStart(2, '0');
const localTime = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const minutes = (seconds) => Math.round((seconds / 60) * 10) / 10;
const oneDecimal = (n) => Math.round(n * 10) / 10;
const share = (part, whole) => (whole > 0 ? oneDecimal((100 * part) / whole) : '');

/**
 * Every result of a plan as rows for a spreadsheet: the plan, its places, the
 * results, each place and visitor group, Lifelike visitor behavior and the
 * staffing comparison when it is up to date. Waits are in minutes and shares
 * in percent, as plain numbers a spreadsheet can work with.
 */
export function resultsRows({ name, settings, result, seed, model, comparison = null, madeAt = new Date(), busiest = null, samples = null }) {
  const { stations } = settings;
  const rows = [
    ['CrowdFlow results'],
    ['Plan', name],
    ['Made', localTime(madeAt)],
    ['Model version', model],
    ['Seed', seed],
    ['About these numbers', RESULTS_NOTE],
    [],
    ['Event'],
    ['People expected', settings.attendance],
    ['Event length (min)', settings.durationMinutes],
    ['How people arrive', ARRIVAL_PATTERNS[settings.arrivalPattern] ?? settings.arrivalPattern],
    ['Places open at minute', settings.opensAtMinute ?? 0],
    ['Total staff', settings.totalStaff],
    ['Lifelike visitors', settings.lifelike ? 'On' : 'Off'],
  ];
  if (settings.lifelike) {
    rows.push(['Who comes', (CROWDS[settings.crowd] ?? CROWDS.mixed).label]);
    rows.push(['Restrooms, hunger, thirst and tiredness', settings.needs ? 'On' : 'Off']);
  } else {
    rows.push(['Some people give up on long lines', settings.patienceMinutes ? `Yes, about ${settings.patienceMinutes} min` : 'No']);
  }

  rows.push([], ['Places']);
  rows.push(['Place', 'Kind', 'Staff', 'Spots', 'Seconds per visit', 'Share who stop (%)', 'Starts (min)', 'Ends (min)', 'Groups served together']);
  for (const s of stations) {
    const kind = kindOf(s);
    rows.push([
      s.name,
      PLACE_KINDS[kind]?.label ?? kind,
      isStaffed(s) ? s.staff : '',
      kind === 'staffed' ? '' : (s.spots ?? 1),
      kind === 'scheduled' ? '' : s.serviceSeconds,
      s.visitPercent ?? 100,
      kind === 'scheduled' ? (s.startMinute ?? 0) : '',
      kind === 'scheduled' ? (s.endMinute ?? 0) : '',
      kind === 'staffed' ? (s.groupsTogether ? 'Yes' : 'No') : '',
    ]);
  }

  rows.push([], ['Results'], ['Measure', 'Value', 'Unit']);
  rows.push(
    ['Average wait', minutes(result.meanWait), 'min'],
    ['Middle wait (half wait less)', minutes(result.medianWait), 'min'],
    ['Long wait (19 in 20 wait less)', minutes(result.p95Wait), 'min'],
    ['Longest line at one place', result.peakQueue, 'people'],
    ['Finished per hour', oneDecimal(result.perHour), 'people'],
    ['Finished', result.finished, 'people'],
    ['Not finished', result.unfinished, 'people'],
    ['Left early', result.leftEarly, 'people'],
    ['Still there at the end', result.stillThere, 'people'],
  );
  if (settings.patienceMinutes && !settings.lifelike) rows.push(['Gave up (included in not finished)', result.gaveUp, 'people']);
  if (busiest) {
    rows.push(['Busiest spot, one-minute average (display measure, not a safety limit)', oneDecimal(busiest.density), 'people per m²']);
    if (busiest.density > 0) rows.push(['Busiest spot was', `${busiest.near ? `near ${busiest.near}, ` : ''}at minute ${Math.round(busiest.time / 60)}`]);
  }

  const spent = result.timeSpent;
  rows.push([], ['Where an average visitor’s time went'], ['Activity', 'Minutes']);
  for (const [label, seconds] of [
    ['In lines', spent.waited],
    ['Being served', spent.inService],
    ['At booths and activities', spent.booths],
    ['At talks', spent.talks],
    ['Resting', spent.resting],
    ['Restrooms and water', spent.comfort],
    ['Walking and looking around', spent.walking],
  ]) {
    rows.push([label, minutes(seconds)]);
  }

  const life = result.lifelike;
  rows.push([], ['By place']);
  rows.push([
    'Place',
    'Served',
    'Average wait (min)',
    'Long wait, 19 in 20 (min)',
    'Longest line',
    'Most inside at once',
    ...(life ? ['Joined the line', 'Didn’t join (%)', 'Left partway (%)', 'Switched away'] : []),
  ]);
  stations.forEach((s, i) => {
    const p = result.places[i];
    const scheduled = kindOf(s) === 'scheduled';
    const row = [
      s.name,
      p.served ?? p.visits,
      scheduled ? '' : minutes(p.meanWait),
      scheduled ? '' : minutes(p.p95Wait),
      scheduled ? '' : p.peakLine,
      scheduled ? p.peakInside : '',
    ];
    if (life) {
      const l = life.places[i];
      row.push(l.joined, share(l.balked, l.joined + l.balked), share(l.reneged, l.joined), l.switched);
    }
    rows.push(row);
  });

  if (settings.visitorGroups?.length > 1) {
    rows.push([], ['By visitor group'], ['Group', 'People', 'Middle wait (min)', 'Long wait, 19 in 20 (min)', 'Finished', 'Not finished']);
    settings.visitorGroups.forEach((g, i) => {
      const r = result.groups[i];
      rows.push([g.name, r.people, minutes(r.medianWait), minutes(r.p95Wait), r.finished, r.unfinished]);
    });
  }

  if (life) {
    const totals = behaviorTotals(life);
    rows.push([], ['How visitors behaved (Lifelike visitors, mostly estimates)'], ['Measure', 'Value', 'Unit']);
    rows.push(
      ['Didn’t join a line', share(totals.balked, totals.arrived), '%'],
      ['Left a line partway', share(totals.reneged, totals.joined), '%'],
      ['Line switches', totals.switched, 'times'],
      ['Optional stops skipped', life.skippedOptional, 'stops'],
    );
    if (life.boothCount > 0) {
      rows.push(
        ['Booth stops per person', oneDecimal(life.boothStopsPerPerson), 'stops'],
        ['Stopped at more than half the booths', share(life.diligentShare, 1), '%'],
        ['Average stay at a booth', minutes(life.meanBoothStay), 'min'],
      );
    }
    const reasons = Object.entries(life.reasons).sort((a, b) => b[1] - a[1]);
    if (reasons.length) {
      rows.push([], ['Why people left'], ['Reason', 'People']);
      for (const [reason, n] of reasons) rows.push([LEAVE_REASONS[reason] ?? reason, n]);
    }
    if (totals.reneged > 0) {
      rows.push([], ['Leaving a line, by minutes already waited'], ['From (min)', 'To (min)', 'Had waited this long', 'Left', 'Share who left (%)']);
      for (const b of totals.byWait) {
        if (b.reached > 0) rows.push([b.from, b.to ?? '', b.reached, b.left, share(b.left, b.reached)]);
      }
    }
  }

  if (samples?.length) {
    const sum = (list) => list.reduce((a, b) => a + b, 0);
    rows.push([], ['Every 5 minutes'], ['Minute', ...stations.map((s) => `In line at ${s.name}`), 'Arrived', 'Finished', 'Left early']);
    for (const sample of samples) {
      if (sample.time % 300 !== 0 && sample !== samples.at(-1)) continue;
      rows.push([
        Math.round(sample.time / 60),
        ...sample.lines.map((byGroup, i) => (kindOf(stations[i]) === 'scheduled' ? '' : sum(byGroup))),
        sum(sample.arrived),
        sum(sample.finished),
        sum(sample.leftEarly),
      ]);
    }
  }

  if (comparison) {
    const staffed = stations.map((s, i) => [s, i]).filter(([s]) => isStaffed(s));
    const sameStaff = (a, b) => a.staff.every((n, i) => n === b.staff[i]);
    rows.push([], ['Staffing comparison'], ['Answer', comparison.headline], ['Why', comparison.detail]);
    rows.push(['Each row', `Average of ${comparison.trials} simulated events with the same arrivals`]);
    rows.push([
      ...staffed.map(([s]) => `Staff at ${s.name}`),
      'Middle wait (min)',
      'Long wait, 19 in 20 (min)',
      'Longest line',
      'Finished per hour',
      'Not finished',
      'Plan',
    ]);
    for (const row of comparison.rows) {
      const marks = [sameStaff(row, comparison.best) && 'Best', sameStaff(row, comparison.current) && 'Your plan'].filter(Boolean);
      rows.push([
        ...staffed.map(([, i]) => row.staff[i]),
        minutes(row.medianWait),
        minutes(row.p95Wait),
        oneDecimal(row.peakQueue),
        oneDecimal(row.perHour),
        oneDecimal(row.unfinished),
        marks.join(', '),
      ]);
    }
  }
  return rows;
}

/**
 * Rows as CSV that spreadsheets open correctly. Text that a spreadsheet would
 * run as a formula (starting with =, +, -, @ or a tab) gets a leading
 * apostrophe, because plan and place names are typed by people.
 */
export function toCsv(rows) {
  const cell = (value) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** A safe file name from a plan name, such as "crowdflow-food-distribution-results.csv". */
export function fileName(name, ending) {
  const slug = String(name)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `crowdflow-${slug || 'plan'}-${ending}`;
}
