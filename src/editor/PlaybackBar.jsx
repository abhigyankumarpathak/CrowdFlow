import { useId, useRef, useState } from 'react';
import { clockText, speedText } from '../lib/format';
import { SPEED_RANGE } from './usePlayback';

const PRESETS = [1, 5, 10, 60];
const BAR_STEP = 15; // seconds per step of the progress bar and its arrow keys

/**
 * Play, pause, reset and skip, any speed, and a progress bar to drag to any
 * moment of the event. `playback` comes from usePlayback.
 */
export function PlaybackBar({ playback, simulation, finished, onReset, onSkip }) {
  const { speed, setSpeed, playing, seeking, shownTime, shownSpeed, play, pause, seek, release } = playback;
  const end = simulation?.end ?? 0;
  const held = useRef(false);

  return (
    <div className="mt-3 grid gap-3 border-t border-neutral-200 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-primary min-w-24"
          disabled={!simulation || finished}
          onClick={playing ? pause : play}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="btn" disabled={!simulation} onClick={onReset}>
          Reset
        </button>
        <button type="button" className="btn" disabled={!simulation || finished} onClick={onSkip}>
          Skip to end
        </button>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Playback speed">
          {PRESETS.map((s) => (
            <button
              key={s}
              type="button"
              className={`btn px-3 ${s === speed ? 'btn-on' : ''}`}
              aria-pressed={s === speed}
              onClick={() => setSpeed(s)}
            >
              {s}×
            </button>
          ))}
          <SpeedField speed={speed} onChange={setSpeed} />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="min-w-[4.5rem] text-sm font-semibold tabular-nums">{clockText(shownTime)}</span>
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
        <span className="min-w-[4.5rem] text-right text-sm tabular-nums text-neutral-600">{clockText(end)}</span>
      </div>

      <p role="status" className="min-h-5 text-sm text-neutral-600">
        {seeking
          ? `Going to ${clockText(shownTime)}…`
          : shownSpeed !== null
            ? `Showing about ${speedText(shownSpeed)}, as fast as this device can draw. Results don’t change.`
            : ''}
      </p>
    </div>
  );
}

/** Any speed someone types, such as 3 or 0.5, checked as they type. */
function SpeedField({ speed, onChange }) {
  const id = useId();
  const [text, setText] = useState(String(speed));
  const [lastSpeed, setLastSpeed] = useState(speed);
  if (speed !== lastSpeed) {
    setLastSpeed(speed);
    if (Number(text) !== speed) setText(String(speed));
  }
  const [min, max] = SPEED_RANGE;
  const parsed = text.trim() === '' ? NaN : Number(text);
  const valid = Number.isFinite(parsed) && parsed >= min && parsed <= max;

  function change(event) {
    const next = event.target.value;
    setText(next);
    const number = next.trim() === '' ? NaN : Number(next);
    if (Number.isFinite(number) && number >= min && number <= max && number !== speed) onChange(number);
  }

  return (
    <div className="relative flex items-center gap-1.5 pl-1">
      <label htmlFor={id} className="text-sm text-neutral-700">
        Speed
      </label>
      <span className="relative">
        <input
          id={id}
          className="field w-20 pr-6 tabular-nums"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={!valid}
          aria-describedby={valid ? undefined : `${id}-note`}
          onChange={change}
        />
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-neutral-500">
          ×
        </span>
      </span>
      {!valid && (
        <p id={`${id}-note`} className="text-sm text-red-800">
          Use {min} to {max.toLocaleString()}. Still {speedText(speed)}.
        </p>
      )}
    </div>
  );
}
