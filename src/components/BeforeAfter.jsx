import { useCallback, useEffect, useMemo, useState } from 'react';
import { FloorPlan } from '../editor/FloorPlan';
import { PlaybackBar } from '../editor/PlaybackBar';
import { usePlayback } from '../editor/usePlayback';
import { HeatLegend, HeatToggle } from './HeatMap';
import { describeChange } from '../lib/change';
import { formatCount, formatWait } from '../lib/format';
import { objectName } from '../editor/objects';
import { pairSimulations } from '../sim/pair';
import { createSimulation } from '../sim/simulation';

const MEASURES = [
  { key: 'medianWait', label: 'Middle wait', better: 'lower', show: formatWait },
  { key: 'p95Wait', label: 'Long wait (19 in 20)', better: 'lower', show: formatWait },
  { key: 'peakQueue', label: 'Longest line', better: 'lower', show: formatCount },
  { key: 'perHour', label: 'Finished per hour', better: 'higher', show: formatCount },
  { key: 'unfinished', label: 'Not finished', better: 'lower', show: formatCount },
];

/**
 * Two plans played side by side, in sync, with the same arrivals, and how
 * every measure changed. `before` and `after` are { label, detail, settings,
 * venue, network }; `averages` holds each plan's averaged results, if known.
 */
export function BeforeAfter({ before, after, seed, averages = null, onApply, onClose, applyLabel }) {
  const [run, setRun] = useState(0);
  const [heatMode, setHeatMode] = useState(null);
  const { settings: beforeSettings, network: beforeNetwork } = before;
  const { settings: afterSettings, network: afterNetwork } = after;
  const pair = useMemo(
    () =>
      pairSimulations(
        createSimulation(beforeSettings, { seed, network: beforeNetwork, bodies: true, heat: true }),
        createSimulation(afterSettings, { seed, network: afterNetwork, bodies: true, heat: true }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `run` forces a fresh start.
    [beforeSettings, beforeNetwork, afterSettings, afterNetwork, seed, run],
  );
  const restart = useCallback(() => setRun((n) => n + 1), []);
  const playback = usePlayback(pair, restart);
  const finished = Boolean(playback.now && !playback.seeking && playback.now.time >= pair.end);

  // Escape closes, like other panels that open over the page's flow.
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <section className="panel" aria-labelledby="before-after-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="before-after-heading" className="text-lg font-semibold">
            Before and after
          </h2>
          <p className="text-sm text-neutral-600">
            Both plans face exactly the same arrivals and play in step, so any difference comes from the change.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <HeatToggle on={Boolean(heatMode)} onChange={(on) => setHeatMode(on ? 'now' : null)} />
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <Side plan={before} simulation={pair.before} playback={playback} heatMode={heatMode} tone="before" />
        <Side plan={after} simulation={pair.after} playback={playback} heatMode={heatMode} tone="after" />
      </div>

      <PlaybackBar
        playback={playback}
        simulation={pair}
        finished={finished}
        onReset={() => {
          playback.stop();
          restart();
        }}
        onSkip={() => playback.seek(pair.end)}
      />

      {heatMode && (
        <HeatLegend
          mode={heatMode}
          onMode={setHeatMode}
          simulation={pair.after}
          venue={after.venue}
          names={new Map(after.venue.objects.map((o) => [o.id, objectName(o, after.venue, after.settings.stations)]))}
        />
      )}

      {averages && <ChangeTable before={before} after={after} averages={averages} />}

      {onApply && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={onApply}>
            {applyLabel}
          </button>
          <p className="text-sm text-neutral-600">You can undo this.</p>
        </div>
      )}
    </section>
  );
}

function Side({ plan, simulation, playback, heatMode, tone }) {
  const { settings } = plan;
  const live = playback.now ? simulation : null;
  const finishedCount = live ? simulation.people.filter((p) => p.finishedAt !== null).length : 0;
  return (
    <div>
      <h3 className="flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
        <span className={`rounded-md px-2 py-0.5 text-sm ${tone === 'after' ? 'bg-green-50 text-green-900' : 'bg-neutral-100 text-neutral-900'}`}>
          {plan.label}
        </span>
        <span className="text-sm font-normal text-neutral-700">{plan.detail}</span>
      </h3>
      <div className="mt-2">
        <FloorPlan
          editable={false}
          settings={settings}
          venue={plan.venue}
          simulation={simulation}
          playing={playback.playing}
          clock={playback.clock}
          selectedId={null}
          onSelect={() => {}}
          onMove={() => {}}
          onDelete={() => {}}
          heatMode={heatMode}
        />
      </div>
      <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
        {settings.stations.map((s, i) =>
          s.kind === 'scheduled' ? null : (
            <div key={s.id} className="flex gap-1.5">
              <dt className="text-neutral-600">In line at {s.name}</dt>
              <dd className="font-semibold">{live ? simulation.stations[i].line.length : 0}</dd>
            </div>
          ),
        )}
        <div className="flex gap-1.5">
          <dt className="text-neutral-600">Finished</dt>
          <dd className="font-semibold">{finishedCount}</dd>
        </div>
      </dl>
    </div>
  );
}

const VERDICT = {
  better: { word: 'Better', className: 'text-green-800', mark: '✓' },
  worse: { word: 'Worse', className: 'text-red-800', mark: '⚠︎' },
  same: { word: 'Same', className: 'text-neutral-700', mark: '=' },
};

/** Every measure, with what changed in words; worse results are labeled as plainly as better ones. */
function ChangeTable({ before, after, averages }) {
  const rows = MEASURES.map((m) => {
    const change = describeChange(averages.before[m.key], averages.after[m.key], m.better);
    return { ...m, change };
  });
  const worse = rows.filter((r) => r.change.verdict === 'worse');
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="pb-2 text-left text-neutral-600">
          Averages from {averages.trials} simulated events per plan, each with the same arrivals. The views above show one of
          those events.
        </caption>
        <thead>
          <tr className="border-b border-neutral-400">
            {['Measure', before.label, after.label, 'Change'].map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const v = VERDICT[r.change.verdict];
            return (
              <tr key={r.key} className="border-b border-neutral-200">
                <th scope="row" className="py-2 pr-4 font-normal">
                  {r.label}
                </th>
                <td className="py-2 pr-4">{r.show(averages.before[r.key])}</td>
                <td className="py-2 pr-4">{r.show(averages.after[r.key])}</td>
                <td className={`py-2 pr-4 font-semibold ${v.className}`}>
                  <span aria-hidden="true">{v.mark} </span>
                  {v.word}: {r.change.text}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-sm">
        {worse.length
          ? `Got worse: ${worse.map((r) => r.label.toLowerCase()).join(', ')}.`
          : 'Nothing got worse.'}{' '}
        <span className="text-neutral-600">These are estimates from the numbers you entered. They do not show that a venue is safe.</span>
      </p>
    </div>
  );
}
