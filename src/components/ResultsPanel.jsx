import { Suspense, lazy, useMemo, useState } from 'react';
import { formatCount, formatWait } from '../lib/format';
import { downloadText } from '../lib/download';
import { fileName, resultsRows, toCsv } from '../lib/exportResults';
import { BehaviorResults } from './BehaviorResults';
import { PrintSummary } from './PrintSummary';
import { Tabs } from './Tabs';
import { kindOf } from '../sim/places';
import { arrivalsPerHour, limitingStation, settingsProblems } from '../sim/settings';
import { MODEL_VERSION, createSimulation } from '../sim/simulation';
import { waitsByGroup } from '../sim/timeline';
import { densityText, nearestPlace } from '../lib/heatBands';
import { clockText } from '../lib/format';
import { objectName } from '../editor/objects';
// Chart.js loads only when results are shown.
const ResultsCharts = lazy(() => import('./ResultsCharts'));

/** Run the whole event once, keeping the timeline and crowding for the charts. Neither changes a result. */
function runForResults(settings, seed, network, venue) {
  const simulation = createSimulation(settings, { seed, network, heat: true, timeline: true });
  while (simulation.step());
  const groups = settings.visitorGroups?.length ?? 1;
  const heat = simulation.heat;
  const names = new Map(venue.objects.map((o) => [o.id, objectName(o, venue, settings.stations)]));
  return {
    result: simulation.summary(),
    samples: simulation.timeline.samples,
    waits: waitsByGroup(simulation, groups),
    busiest: heat
      ? {
          ...heat.highest,
          near: heat.highest.density > 0 ? nearestPlace(venue, names, heat.highest) : null,
          timeline: heat.timeline,
        }
      : null,
  };
}

/**
 * Results for the whole simulated event, without waiting for playback, with
 * downloads. `comparison` is the up-to-date staffing comparison, if any.
 */
export function ResultsPanel({ name, settings, venue, network, seed, comparison = null }) {
  const run = useMemo(
    () =>
      network.problems.length || settingsProblems(settings).length
        ? null
        : runForResults(settings, seed, network, venue),
    [settings, network, seed, venue],
  );
  const result = run?.result ?? null;
  const { stations } = settings;
  const limit = limitingStation(stations, settings);
  const paced = stations.filter((s) => kindOf(s) !== 'scheduled');
  const total = result ? result.finished + result.unfinished : 0;
  const [saved, setSaved] = useState(null);
  // One part of the results at a time, so they fit without a long scroll.
  const [tab, setTab] = useState('summary');

  const resultTabs = [
    { id: 'summary', label: 'Summary' },
    { id: 'charts', label: 'Charts' },
    ...(stations.length > 1 || settings.visitorGroups?.length > 1 ? [{ id: 'places', label: 'By place' }] : []),
    ...(result?.lifelike ? [{ id: 'behavior', label: 'Behavior' }] : []),
  ];
  // A tab that has gone away, such as Behavior after Lifelike visitors is turned off, falls back to the summary.
  const shown = resultTabs.some((t) => t.id === tab) ? tab : 'summary';

  function downloadSpreadsheet() {
    const rows = resultsRows({
      name,
      settings,
      result,
      seed,
      model: MODEL_VERSION,
      comparison,
      busiest: run.busiest,
      samples: run.samples,
    });
    const file = fileName(name, 'results.csv');
    downloadText(file, toCsv(rows), 'text/csv;charset=utf-8');
    setSaved(file);
  }

  return (
    <section className="panel" aria-labelledby="results-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="results-heading" className="text-lg font-semibold">
          Results for this plan
        </h2>
        {result && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Download results">
            <button type="button" className="btn" onClick={downloadSpreadsheet}>
              <DownloadIcon /> Download spreadsheet
            </button>
            <button type="button" className="btn" onClick={() => window.print()}>
              <PrintIcon /> Print or save as PDF
            </button>
          </div>
        )}
      </div>
      <p role="status" className="text-sm text-neutral-600 empty:hidden">
        {saved &&
          `Saved ${saved} to your downloads. It includes ${comparison ? 'the staffing comparison and ' : ''}every result below.`}
      </p>
      {result ? (
        <>
          <PrintSummary
            name={name}
            settings={settings}
            venue={venue}
            result={result}
            comparison={comparison}
            seed={seed}
            model={MODEL_VERSION}
          />
          <p className="text-sm text-neutral-600">
            From the simulated event shown above, start to finish. Waits add up time in line at every place.
          </p>
          <Tabs
            label="Results"
            className="mt-3"
            value={shown}
            onChange={setTab}
            tabs={resultTabs}
          >
            {shown === 'summary' && (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Card label="Average wait" value={formatWait(result.meanWait)} />
                  <Card label="Middle wait" note="Half wait less than this" value={formatWait(result.medianWait)} />
                  <Card label="Long wait" note="19 out of 20 wait less than this" value={formatWait(result.p95Wait)} />
                  <Card label="Longest line" note="People waiting at one place" value={formatCount(result.peakQueue)} />
                  {run.busiest && (
                    <Card
                      label="Busiest spot"
                      note={`Over a minute${run.busiest.near ? `, near ${run.busiest.near}` : ''}${
                        run.busiest.density > 0 ? `, at ${clockText(run.busiest.time)}` : ''
                      }`}
                      value={densityText(run.busiest.density).replace(' people per m²', '')}
                      unit="people per m²"
                    />
                  )}
                  <Card label="Finished per hour" value={formatCount(result.perHour)} />
                  <Card
                    label="Not finished"
                    note={`Of ${formatCount(total)} people: ${formatCount(result.leftEarly)} left early, ${formatCount(result.stillThere)} still there at the end`}
                    value={formatCount(result.unfinished)}
                  />
                  {settings.patienceMinutes && !settings.lifelike && (
                    <Card
                      label="Gave up"
                      note="Left or skipped a long line. Included in “Not finished”"
                      value={formatCount(result.gaveUp)}
                    />
                  )}
                </dl>
                {paced.length > 0 && (
                  <p className="mt-3">
                    {limit ? (
                      <>
                        <strong className="font-semibold">{limit.name} limits the whole event.</strong> It can keep up
                        with {formatCount(arrivalsPerHour(limit, stations, settings))} people arriving per hour.
                      </>
                    ) : (
                      <>
                        <strong className="font-semibold">No single place limits the event.</strong> The slowest ones
                        can each keep up with{' '}
                        {formatCount(Math.min(...paced.map((s) => arrivalsPerHour(s, stations, settings))))} people
                        arriving per hour.
                      </>
                    )}
                  </p>
                )}

                <TimeSpent spent={result.timeSpent} />
              </>
            )}

            {shown === 'charts' && (
              <Suspense fallback={<p className="text-sm text-neutral-600">Loading charts…</p>}>
                <ResultsCharts settings={settings} run={run} />
              </Suspense>
            )}

            {shown === 'behavior' && <BehaviorResults result={result} stations={stations} />}

            {shown === 'places' && (
              <>
                {
                  <Table
                    caption="By place"
                    headers={['Place', 'Served', 'Average wait', 'Long wait (19 in 20)', 'Longest line']}
                    rows={stations.map((s, i) => {
                      const p = result.places[i];
                      if (kindOf(s) === 'scheduled') {
                        return [
                          s.name,
                          formatCount(p.served ?? p.visits),
                          'No line',
                          '—',
                          `${formatCount(p.peakInside)} at once`,
                        ];
                      }
                      return [
                        s.name,
                        formatCount(p.served ?? p.visits),
                        formatWait(p.meanWait),
                        formatWait(p.p95Wait),
                        formatCount(p.peakLine),
                      ];
                    })}
                  />
                }
                {settings.visitorGroups?.length > 1 && (
                  <Table
                    caption="By visitor group"
                    headers={['Group', 'People', 'Middle wait', 'Long wait (19 in 20)', 'Not finished']}
                    rows={settings.visitorGroups.map((g, i) => {
                      const r = result.groups[i];
                      return [
                        g.name,
                        formatCount(r.people),
                        formatWait(r.medianWait),
                        formatWait(r.p95Wait),
                        formatCount(r.unfinished),
                      ];
                    })}
                  />
                )}
              </>
            )}
          </Tabs>
        </>
      ) : (
        <p className="mt-1 text-sm text-neutral-700">Fix the problems shown in red to see results.</p>
      )}
      <AboutResults />
    </section>
  );
}

/** What the numbers are, what they rest on and what they can't say. */
function AboutResults() {
  return (
    <details className="about mt-5 border-t border-neutral-200 pt-3">
      <summary className="cursor-pointer font-medium">About the results</summary>
      <div className="mt-2 grid max-w-prose gap-2 text-sm text-neutral-700">
        <p>
          CrowdFlow simulates your event from the numbers and layout you enter. It compares plans under the assumptions
          below. It doesn’t predict exactly what will happen, and it doesn’t show that a venue is safe or that injuries
          won’t happen.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>People arrive in the pattern you chose, alone or in groups of up to four, with a mix of ages.</li>
          <li>
            Service times vary around the averages you entered. Staff work the whole event without breaks, and nobody is
            late or absent.
          </li>
          <li>People walk a short open route, slow down in crowded areas and don’t push past each other.</li>
          <li>
            With Lifelike visitors on, behavior numbers come from published research where we found it and our own
            estimates elsewhere. Each one is listed under Behavior numbers.
          </li>
          <li>
            A shorter wait isn’t always better: it can mean more people gave up. Read it together with Not finished.
          </li>
          <li>Emergency exits are drawn only. Evacuations aren’t simulated.</li>
        </ul>
        <p>Always follow your venue’s rules and the local fire code. Example layouts are estimates, not real venues.</p>
      </div>
    </details>
  );
}

/** Where an average visitor's time went: lines, being served, at other places, and walking. */
function TimeSpent({ spent }) {
  const parts = [
    ['In lines', spent.waited, '#c2410c'],
    ['Being served', spent.inService, '#15803d'],
    ['At booths and activities', spent.booths, '#7c3aed'],
    ['At talks', spent.talks, '#9f1239'],
    ['Resting', spent.resting, '#4d7c0f'],
    ['Restrooms and water', spent.comfort, '#0e7490'],
    ['Walking and looking around', spent.walking, '#2563eb'],
  ].filter(([, seconds]) => seconds >= 1);
  const sum = parts.reduce((s, [, v]) => s + v, 0);
  if (!sum) return null;
  return (
    <figure className="mt-4">
      <figcaption className="text-sm font-medium">Where an average visitor’s time went</figcaption>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
        {parts.map(([label, seconds, color]) => (
          <span key={label} style={{ width: `${(seconds / sum) * 100}%`, background: color }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
        {parts.map(([label, seconds, color]) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: color }} aria-hidden="true" />
            {label}: <strong className="font-semibold">{formatWait(seconds)}</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Table({ caption, headers, rows }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="pb-2 text-left font-medium">{caption}</caption>
        <thead>
          <tr className="border-b border-neutral-400">
            {headers.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-neutral-200">
              {row.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="py-2 pr-4 font-medium">
                    {cell}
                  </th>
                ) : (
                  <td key={j} className="py-2 pr-4">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Card({ label, note, value, unit = null }) {
  return (
    <div className="flex flex-col rounded-lg bg-neutral-100 p-3">
      <dt className="text-sm text-neutral-700">{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight tabular-nums">
        {value}
        {unit && <span className="ml-1.5 text-sm font-normal tracking-normal text-neutral-600">{unit}</span>}
      </dd>
      {note && <dd className="text-sm text-neutral-600">{note}</dd>}
    </div>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M10 3v10m0 0-4-4m4 4 4-4M4 16h12" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M6 7V3h8v4M6 14H4V8h12v6h-2M6 11h8v6H6z" strokeLinejoin="round" />
    </svg>
  );
}
