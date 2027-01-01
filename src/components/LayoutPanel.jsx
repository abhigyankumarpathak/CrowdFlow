import { useEffect, useRef, useState } from 'react';
import { explainLayout } from '../lib/layoutWords';
import { isStaffed } from '../sim/places';
import { settingsProblems } from '../sim/settings';

/**
 * Looks for small layout and staffing changes that make waits shorter, using
 * only what the plan already has. The search runs in a Web Worker, so the page
 * never freezes, and can be stopped at any time. `found` is the last answer,
 * kept by the page for the side-by-side view.
 */
export function LayoutPanel({ settings, venue, network, found, onFound, onWatch, onApply }) {
  const [progress, setProgress] = useState(null); // { share, left } while searching, left in seconds once known
  const [failed, setFailed] = useState(null);
  const worker = useRef(null);

  const ready = network.problems.length === 0 && settingsProblems(settings).length === 0;
  const upToDate = found && found.settings === settings && found.venue === venue;
  const searching = progress !== null;

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setProgress(null);
  }

  // A search for a plan that has since changed, or a page that has closed, is stopped.
  useEffect(() => stop, [settings, venue]);

  function search() {
    stop();
    setFailed(null);
    const started = performance.now();
    setProgress({ share: 0, left: null });
    const job = new Worker(new URL('../lib/layout.worker.js', import.meta.url), { type: 'module' });
    worker.current = job;
    job.onmessage = ({ data }) => {
      if (worker.current !== job) return;
      if (data.type === 'progress') {
        const elapsed = (performance.now() - started) / 1000;
        setProgress({ share: data.share, left: data.share > 0.05 ? (elapsed / data.share) * (1 - data.share) : null });
      }
      else {
        job.terminate();
        worker.current = null;
        setProgress(null);
        if (data.type === 'done') onFound({ settings, venue, result: data.result });
        else setFailed(data.message);
      }
    };
    job.onerror = () => {
      if (worker.current !== job) return;
      stop();
      setFailed('The search stopped unexpectedly.');
    };
    job.postMessage({ settings, venue });
  }

  const staffed = settings.stations.filter(isStaffed).length;
  return (
    <section className="panel" aria-labelledby="layout-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-prose">
          <h2 id="layout-heading" className="text-lg font-semibold">
            Could a different layout help?
          </h2>
          <p className="text-sm text-neutral-600">
            Tries moving your places, tables and displays up to 3 m, turning them
            {staffed > 1 ? ', and sharing staff differently' : ''}. Walls, entrances and exits stay where they are, nothing
            is added and every route stays open. Anything you lock or group, and any place whose line you shaped, stays put too. Large events can take a few minutes.
          </p>
        </div>
        {searching ? (
          <button type="button" className="btn" onClick={stop}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={search}>
            Look for a better layout
          </button>
        )}
      </div>
      <div aria-live="polite">
        {searching && <Progress {...progress} />}
        {!ready && <p className="mt-2 text-sm text-neutral-700">Fix the problems shown in red first.</p>}
        {failed && <p className="mt-2 text-sm text-red-800">{failed}</p>}
        {found && !upToDate && !searching && ready && (
          <p className="mt-2 text-sm text-neutral-700">The plan has changed since the last search. Search again for a new answer.</p>
        )}
        {upToDate && !searching && <Answer found={found} onWatch={onWatch} onApply={onApply} />}
      </div>
    </section>
  );
}

function Progress({ share, left }) {
  const percent = Math.round(share * 100);
  const leftText = left === null ? 'Working out how long this takes…' : left < 60 ? 'Less than a minute left' : `About ${Math.round(left / 60)} min left`;
  return (
    <div className="mt-3">
      <div
        className="h-2 overflow-hidden rounded-full bg-neutral-200"
        role="progressbar"
        aria-label="Searching for a better layout"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="h-full rounded-full bg-blue-700" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-sm text-neutral-600 tabular-nums">
        {percent}% · {leftText}. You can keep working while it searches.
      </p>
    </div>
  );
}

function Answer({ found, onWatch, onApply }) {
  const { result, settings, venue } = found;
  const { headline, steps, detail } = explainLayout(result, settings, venue);
  return (
    <div className="mt-4">
      <p className="max-w-prose text-2xl leading-tight font-semibold tracking-tight">{headline}</p>
      {steps.length > 1 && (
        <ol className="mt-2 list-decimal pl-6">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      <p className="mt-2 max-w-prose">{detail}</p>
      {result.improved && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={onWatch}>
            Watch side by side
          </button>
          <button type="button" className="btn btn-primary" onClick={onApply}>
            Use these changes
          </button>
        </div>
      )}
      <p className="mt-3 text-sm text-neutral-600">
        Check any change on site: a move that works here may not suit the real room. These are estimates from the numbers
        you entered. They do not show that a venue is safe.
      </p>
    </div>
  );
}
