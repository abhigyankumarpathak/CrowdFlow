import { useRef } from 'react';
import { ViewSwitch } from '../components/ViewSwitch';
import { clockText } from '../lib/format';

const SPEEDS = [1, 5, 10, 60];
const BAR_STEP = 15; // seconds per step of the progress bar

/**
 * The controls while presenting: play, the clock and progress bar, speed, the
 * three numbers an audience asks about, the view, and Exit. One translucent
 * layer over the view, fading away while the event plays.
 */
export function PresentControls({ playback, simulation, settings, finished, view, onView, following, onStopFollowing, onExit, hidden }) {
  const { speed, setSpeed, playing, shownTime, now, play, pause, seek, release } = playback;
  const held = useRef(false);
  const end = simulation?.end ?? 0;

  // The longest line right now, skipping talks and shows, where people sit rather than queue.
  let longest = null;
  settings.stations.forEach((station, i) => {
    if (station.kind === 'scheduled') return;
    const count = now?.lines[i] ?? 0;
    if (count > 0 && (!longest || count > longest.count)) longest = { name: station.name, count };
  });
  let inside = 0;
  for (const person of simulation?.people ?? []) {
    if (person.state === 'coming') break; // sorted by arrival
    if (person.state !== 'gone') inside++;
  }

  return (
    <div
      data-present-controls
      className={`chrome absolute inset-x-3 bottom-3 mx-auto grid max-w-5xl gap-2 rounded-2xl p-3 transition-opacity duration-300 motion-reduce:transition-none ${
        hidden ? 'pointer-events-none opacity-0' : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-primary min-w-24" disabled={!simulation || finished} onClick={playing ? pause : play}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <span className="text-sm font-semibold tabular-nums">{clockText(shownTime)}</span>
        <input
          type="range"
          className="progress h-10 min-w-0 flex-1"
          min={0}
          max={end}
          step={BAR_STEP}
          value={Math.min(end, Math.round(shownTime / BAR_STEP) * BAR_STEP)}
          disabled={!simulation}
          aria-label="Event time"
          aria-valuetext={`${clockText(shownTime)} of ${clockText(end)}`}
          onPointerDown={() => (held.current = true)}
          onPointerUp={() => {
            held.current = false;
            release();
          }}
          onPointerCancel={() => {
            held.current = false;
            release();
          }}
          onChange={(e) => seek(Number(e.target.value), held.current)}
        />
        <span className="hidden text-sm tabular-nums text-neutral-600 sm:inline">{clockText(end)}</span>
        <div className="hidden gap-1 md:flex" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" className={`btn px-3 ${s === speed ? 'btn-on' : ''}`} aria-pressed={s === speed} onClick={() => setSpeed(s)}>
              {s}×
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-base tabular-nums">
          <Figure label="Finished" value={`${(now?.finished ?? 0).toLocaleString()} of ${settings.attendance.toLocaleString()}`} />
          <Figure label="In the venue" value={inside.toLocaleString()} />
          <Figure label="Longest line" value={longest ? `${longest.name}, ${longest.count.toLocaleString()}` : 'None'} />
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          {following !== null && (
            <button type="button" className="btn" onClick={onStopFollowing}>
              Stop following person {following + 1}
            </button>
          )}
          <ViewSwitch view={view} onChange={onView} />
          <button type="button" className="btn" onClick={onExit} aria-keyshortcuts="Escape">
            Exit
          </button>
        </div>
      </div>
    </div>
  );
}

function Figure({ label, value }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-neutral-600">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
