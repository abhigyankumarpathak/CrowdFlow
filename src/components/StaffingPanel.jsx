import { useEffect, useRef, useState } from 'react';
import { formatCount, formatWait } from '../lib/format';
import { same } from '../lib/same';
import { compareStaffing } from '../sim/compare';
import { explain } from '../sim/recommend';
import { settingsProblems } from '../sim/settings';
import { MODEL_VERSION } from '../sim/simulation';

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' });

/** `saved` is the last stored comparison. Without `onSave`, new ones stay on this screen. */
export function StaffingPanel({ settings, venue, network, saved, onSave }) {
  const [local, setLocal] = useState(null);
  const [progress, setProgress] = useState(null);
  const [notSaved, setNotSaved] = useState(false);
  const job = useRef(0);

  const ready = network.problems.length === 0 && settingsProblems(settings).length === 0;
  const samePlan = (run) => Boolean(run) && same(run.settings, settings) && same(run.venue, venue);
  const matches = (run) => samePlan(run) && run.model === MODEL_VERSION;
  const latest = [local, saved].find(matches) ?? local ?? saved ?? null;
  const upToDate = matches(latest);
  const running = progress !== null && progress.settings === settings && progress.venue === venue;

  // Stop work on a plan that has since changed or been closed.
  useEffect(
    () => () => {
      job.current++;
    },
    [settings, venue],
  );

  async function compare() {
    const id = ++job.current;
    setNotSaved(false);
    setProgress({ settings, venue, share: 0 });
    const result = await compareStaffing(settings, network, {
      onProgress: (share) => id === job.current && setProgress({ settings, venue, share }),
      isCancelled: () => id !== job.current,
    });
    if (!result || id !== job.current) return;
    setProgress(null);
    const run = { model: MODEL_VERSION, settings, venue, comparison: { ...result, ...explain(result, settings.stations) } };
    setLocal(run);
    try {
      await onSave?.(run);
    } catch {
      setNotSaved(true);
    }
  }

  return (
    <section className="panel" aria-labelledby="staffing-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="staffing-heading" className="text-lg font-semibold">
            How should you share your {settings.totalStaff} staff?
          </h2>
          <p className="text-sm text-neutral-600">
            Tests every way to split the same staff between {listFormat.format(settings.stations.map((s) => s.name))}.
          </p>
        </div>
        <button type="button" className="btn btn-primary" disabled={!ready || running} onClick={compare}>
          {running ? `Comparing… ${Math.round(progress.share * 100)}%` : 'Compare staffing'}
        </button>
      </div>
      <div aria-live="polite">
        {!ready && <p className="mt-2 text-sm text-neutral-700">Fix the problems shown in red first.</p>}
        {latest && !upToDate && !running && ready && (
          <p className="mt-2 text-sm text-neutral-700">
            {samePlan(latest) ? 'The simulation has been improved' : 'The plan has changed'} since the last comparison.
            Compare again for a new answer.
          </p>
        )}
        {upToDate && !running && <Comparison comparison={latest.comparison} stations={settings.stations} showGaveUp={Boolean(settings.patienceMinutes)} />}
        {notSaved && <p className="mt-2 text-sm text-red-800">This comparison could not be saved.</p>}
      </div>
    </section>
  );
}

function Comparison({ comparison, stations, showGaveUp }) {
  const { headline, detail, rows, current, best, improved, trials, splitsTested } = comparison;
  const isSame = (a, b) => same(a.staff, b.staff);
  return (
    <>
      <p className="mt-4 text-2xl leading-tight font-semibold tracking-tight">{headline}</p>
      <p className="mt-1 max-w-prose">{detail}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <caption className="pb-2 text-left text-neutral-600">
            Averages from {trials} simulated events per row. Every row faces the same arrivals.
            {rows.length < splitsTested && ` ${splitsTested} splits were tested; these are the strongest and yours.`}
          </caption>
          <thead>
            <tr className="border-b border-neutral-400">
              {stations.map((s) => (
                <th key={s.id} scope="col" className="py-2 pr-4 font-semibold">
                  {s.name}
                </th>
              ))}
              {[
                'Middle wait',
                'Long wait (19 in 20)',
                'Longest line',
                'Finished per hour',
                'Not finished',
                ...(showGaveUp ? ['Gave up'] : []),
                'Plan',
              ].map((h) => (
                <th key={h} scope="col" className="py-2 pr-4 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isBest = isSame(row, best);
              const marks = [isBest && 'Best', isSame(row, current) && 'Your plan'].filter(Boolean).join(', ');
              return (
                <tr
                  key={row.staff.join('-')}
                  className={`border-b border-neutral-200 ${isBest ? 'bg-green-50' : ''} ${marks ? 'font-semibold' : ''}`}
                >
                  {row.staff.map((n, i) => (
                    <td key={stations[i].id} className="py-2 pr-4">
                      {n}
                    </td>
                  ))}
                  <td className="py-2 pr-4">{formatWait(row.medianWait)}</td>
                  <td className="py-2 pr-4">{formatWait(row.p95Wait)}</td>
                  <td className="py-2 pr-4">{formatCount(row.peakQueue)}</td>
                  <td className="py-2 pr-4">{formatCount(row.perHour)}</td>
                  <td className="py-2 pr-4">{formatCount(row.unfinished)}</td>
                  {showGaveUp && <td className="py-2 pr-4">{formatCount(row.gaveUp)}</td>}
                  <td className="py-2 pr-4">{marks}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-neutral-600">
        {improved && 'The best plan was checked again with new arrivals. '}
        These are estimates that depend on the numbers you entered. They do not show that a venue is safe.
      </p>
    </>
  );
}
