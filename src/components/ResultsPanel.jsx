import { useMemo } from 'react';
import { formatCount, formatWait } from '../lib/format';
import { arrivalsPerHour, limitingStation, settingsProblems } from '../sim/settings';
import { runSimulation } from '../sim/simulation';

/** Results for the whole simulated event, without waiting for playback. */
export function ResultsPanel({ settings, network, seed }) {
  const result = useMemo(
    () =>
      network.problems.length || settingsProblems(settings).length ? null : runSimulation(settings, { seed, network }),
    [settings, network, seed],
  );
  const limit = limitingStation(settings.stations);

  return (
    <section className="panel" aria-labelledby="results-heading">
      <h2 id="results-heading" className="text-lg font-semibold">
        Results for this plan
      </h2>
      {result ? (
        <>
          <p className="text-sm text-neutral-600">
            From the simulated event shown above, start to finish. Waits add up time in line at every station.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Card label="Average wait" value={formatWait(result.meanWait)} />
            <Card label="Middle wait" note="Half wait less than this" value={formatWait(result.medianWait)} />
            <Card label="Long wait" note="19 out of 20 wait less than this" value={formatWait(result.p95Wait)} />
            <Card label="Longest line" note="People waiting at one station" value={formatCount(result.peakQueue)} />
            <Card label="Finished per hour" value={formatCount(result.perHour)} />
            <Card
              label="Not finished"
              note={`Of ${formatCount(result.finished + result.unfinished)} people, when the event ends`}
              value={formatCount(result.unfinished)}
            />
            {settings.patienceMinutes && (
              <Card
                label="Gave up"
                note="Left or skipped a long line. Included in “Not finished”"
                value={formatCount(result.gaveUp)}
              />
            )}
          </dl>
          <p className="mt-3">
            {limit ? (
              <>
                <strong className="font-semibold">{limit.name} limits the whole event.</strong> It can keep up with{' '}
                {formatCount(arrivalsPerHour(limit, settings.stations))} people arriving per hour.
              </>
            ) : (
              <>
                <strong className="font-semibold">No single station limits the event.</strong> The slowest ones can each
                keep up with {formatCount(Math.min(...settings.stations.map((s) => arrivalsPerHour(s, settings.stations))))}{' '}
                people arriving per hour.
              </>
            )}
          </p>
        </>
      ) : (
        <p className="mt-1 text-sm text-neutral-700">Fix the problems shown in red to see results.</p>
      )}
    </section>
  );
}

function Card({ label, note, value }) {
  return (
    <div className="flex flex-col rounded-lg bg-neutral-100 p-3">
      <dt className="text-sm text-neutral-700">{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
      {note && <dd className="text-sm text-neutral-600">{note}</dd>}
    </div>
  );
}
