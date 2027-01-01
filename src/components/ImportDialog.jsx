import { useAction, useQuery } from 'convex/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { IMPORT_PROMPT } from '../lib/importPrompt';
import { dayAndMonth } from '../lib/pictureRead';
import { shrinkPicture } from '../lib/shrinkPicture';
import { VENUE_FILE, fixRequest, planFromFile, readVenueFile } from '../lib/venueFile';
import { getWorkspaceId } from '../lib/workspace';
import { buildVenue } from '../sim/venue';
import { Tabs } from './Tabs';
import { VenueThumb } from './VenueThumb';

/**
 * Import a venue from a picture, one of two ways. Read with AI: CrowdFlow
 * sends a smaller copy of the picture to Anthropic's Claude, with a daily
 * limit. Or the person's own AI chat reads it with our prompt and they bring
 * back the file. Either way the result is a venue file, checked and previewed
 * before anything is saved. `onReplace` is offered only inside a plan.
 */
export function ImportDialog({ open, onClose, onCreate, onReplace = null, base = null, initialText = '' }) {
  const ref = useRef(null);
  const [text, setText] = useState(initialText);
  const [lastInitial, setLastInitial] = useState(initialText);
  if (initialText !== lastInitial) {
    setLastInitial(initialText);
    setText(initialText);
  }

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet w-[min(44rem,calc(100vw-2rem))] rounded-2xl border border-neutral-200 bg-white p-0 text-[var(--color-ink)]"
      aria-labelledby="import-heading"
      onClose={onClose}
      onCancel={onClose}
    >
      {open && <ImportSteps text={text} setText={setText} onClose={onClose} onCreate={onCreate} onReplace={onReplace} base={base} />}
    </dialog>
  );
}

function ImportSteps({ text, setText, onClose, onCreate, onReplace, base }) {
  const workspaceId = useMemo(() => getWorkspaceId(), []);
  const status = useQuery(api.pictures.status, { workspaceId, day: dayAndMonth().day });
  const [way, setWay] = useState(text.trim() ? 'chat' : 'ai');
  // Which way made the file being checked: 'ai', 'careful' (read again with the careful model) or 'chat'.
  const [source, setSource] = useState(text.trim() ? 'chat' : null);
  const [picture, setPicture] = useState(null);
  const [copied, setCopied] = useState('');
  const [fileProblem, setFileProblem] = useState('');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pasteId = useId();
  const fileId = useId();

  const result = useMemo(() => (text.trim() ? readVenueFile(text) : null), [text]);
  const reader = usePictureReader({ workspaceId, picture, onFile: (fileText, careful) => {
    setSource(careful ? 'careful' : 'ai');
    setText(fileText);
  } });
  const fromAi = source === 'ai' || source === 'careful';
  const readAgain = source === 'ai' && status?.ready && status.left > 0 && !reader.busy ? () => reader.read({ careful: true }) : null;

  async function copy(value, what) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
    } catch {
      setCopied('');
    }
  }

  async function loadFile(file) {
    setFileProblem('');
    if (!file) return;
    if (file.size > VENUE_FILE.maxBytes) {
      setFileProblem(`That file is larger than ${VENUE_FILE.maxBytes / 1000} KB, so it isn’t a venue file.`);
      setText('');
      return;
    }
    setSource('chat');
    setText(await file.text());
  }

  async function finish(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e?.data ?? e?.message ?? 'That didn’t work. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <div className="grid max-h-[85vh] grid-rows-[auto_minmax(0,1fr)]">
      <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3">
        <h2 id="import-heading" className="text-lg font-semibold">
          Import from a picture
        </h2>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="overflow-y-auto px-5 py-4">
        <p className="text-neutral-700">
          Skip drawing by hand: AI reads a photo, screenshot, sketch or floor plan of your venue and turns it into a
          layout you can check and change. The result is a starting point to check, not an exact copy.
        </p>

        <Tabs
          className="mt-4"
          panelClassName="pt-4"
          label="How to read the picture"
          tabs={[
            { id: 'ai', label: 'Read with AI' },
            { id: 'chat', label: 'Use your own AI chat' },
          ]}
          value={way}
          onChange={setWay}
        >
          {way === 'ai' ? (
            <ReadWithAi
              status={status}
              picture={picture}
              setPicture={setPicture}
              reader={reader}
              onUseChat={() => setWay('chat')}
            />
          ) : (
            <ol className="grid gap-5">
              <Step number={1} title="Copy our prompt">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => copy(IMPORT_PROMPT, 'prompt')}>
                    Copy prompt
                  </button>
                  <span role="status" className="text-sm text-green-800">
                    {copied === 'prompt' && 'Copied. Paste it into your AI chat.'}
                  </span>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-neutral-700">Show the prompt</summary>
                  <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-neutral-100 p-3 text-xs whitespace-pre-wrap">{IMPORT_PROMPT}</pre>
                </details>
                <p className="mt-2 text-sm text-neutral-600">
                  Your picture goes to the AI service you choose, never to CrowdFlow. Avoid pictures that show faces or
                  private details.
                </p>
              </Step>

              <Step number={2} title="Use it with your picture">
                <p className="text-sm text-neutral-700">
                  In Claude, ChatGPT, Gemini or another AI chat, attach your picture and paste the prompt. If it asks for a
                  real measurement, such as the width of the room, give it one: sizes decide how far people walk.
                </p>
              </Step>

              <Step number={3} title="Bring back the file">
                <label
                  htmlFor={fileId}
                  className={`flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-4 text-center text-sm ${
                    over ? 'border-[var(--color-accent)] bg-blue-50' : 'border-neutral-300'
                  }`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                  }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);
                    loadFile(e.dataTransfer.files[0]);
                  }}
                >
                  <span className="font-medium">Choose crowdflow-venue.json, or drop it here</span>
                  <span className="text-neutral-600">JSON or text files up to {VENUE_FILE.maxBytes / 1000} KB</span>
                </label>
                <input
                  id={fileId}
                  type="file"
                  accept=".json,.txt,application/json,text/plain"
                  className="sr-only"
                  onChange={(e) => loadFile(e.target.files[0])}
                />
                {fileProblem && (
                  <p role="alert" className="mt-2 text-sm text-red-800">
                    {fileProblem}
                  </p>
                )}
                <label htmlFor={pasteId} className="mt-3 block text-sm font-medium">
                  Or paste what the AI replied
                </label>
                <textarea
                  id={pasteId}
                  className="field mt-1 min-h-24 py-2 font-mono text-xs"
                  spellCheck="false"
                  value={text}
                  onChange={(e) => {
                    setSource('chat');
                    setText(e.target.value);
                  }}
                  placeholder='{ "format": "crowdflow-venue", … }'
                />
              </Step>
            </ol>
          )}
        </Tabs>

        {result && !result.ok && (
          <section className="mt-5 rounded-xl border border-red-300 bg-red-50 p-4" aria-labelledby="import-problems">
            <h3 id="import-problems" className="font-semibold text-red-900">
              This file can’t be used yet
            </h3>
            <ul role="alert" className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-900">
              {result.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {fromAi ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {readAgain && (
                  <button type="button" className="btn" onClick={readAgain}>
                    Read it again more carefully
                  </button>
                )}
                <button type="button" className="btn" onClick={() => setWay('chat')}>
                  Use your own AI chat
                </button>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" className="btn" onClick={() => copy(fixRequest(result.problems), 'fix')}>
                  Copy fix request
                </button>
                <span role="status" className="text-sm text-neutral-700">
                  {copied === 'fix' && 'Copied. Paste it into the same AI chat.'}
                </span>
              </div>
            )}
          </section>
        )}

        {result?.ok && (
          <Preview
            key={text}
            file={result.file}
            fixes={result.fixes}
            base={base}
            busy={busy}
            error={error}
            careful={source === 'careful'}
            readAgain={readAgain}
            onCreate={(plan) => finish(() => onCreate(plan))}
            onReplace={onReplace && ((plan) => finish(() => onReplace(plan)))}
          />
        )}
      </div>
    </div>
  );
}

function Step({ number, title, children }) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3">
      <span className="grid size-7 place-items-center rounded-full bg-neutral-200 text-sm font-semibold" aria-hidden="true">
        {number}
      </span>
      <div>
        <h3 className="font-semibold">{title}</h3>
        <div className="mt-1">{children}</div>
      </div>
    </li>
  );
}

/** What the file will make, with the AI's notes, anything missing and the real width to check. */
function Preview({ file, fixes, base, busy, error, careful, readAgain, onCreate, onReplace }) {
  const [widthText, setWidthText] = useState(String(file.width));
  const [name, setName] = useState(file.name);
  const widthId = useId();
  const nameId = useId();
  const [min, max] = VENUE_FILE.size;
  const width = Number(widthText);
  const validWidth = Number.isFinite(width) && width >= min && width <= max;
  const plan = useMemo(
    () => planFromFile(file, { width: validWidth ? width : file.width, base }),
    [file, width, validWidth, base],
  );
  const network = useMemo(() => buildVenue(plan.venue, plan.settings.stations), [plan]);
  const places = plan.settings.stations;
  const named = { ...plan, name: name.trim() || file.name };

  return (
    <section className="mt-6 border-t border-neutral-200 pt-4" aria-labelledby="import-preview">
      <h3 id="import-preview" className="text-lg font-semibold">
        Check the venue
      </h3>
      <p className="text-sm text-neutral-600">
        {plan.venue.width} × {plan.venue.height} m · {places.length} {places.length === 1 ? 'place' : 'places'} ·{' '}
        {plan.venue.objects.length - places.length} other pieces
      </p>
      <div className="mt-3 rounded-xl bg-neutral-100 p-2">
        <VenueThumb venue={plan.venue} stations={places} names />
      </div>

      {network.problems.length > 0 && (
        <div className="mt-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <p className="font-medium">Missing or blocked. You can fix these in the editor after importing:</p>
          <ul className="mt-1 list-disc pl-5">
            {network.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={widthId} className="block text-sm font-medium">
            Real width of the venue (m)
          </label>
          <input
            id={widthId}
            className="field mt-1 tabular-nums"
            inputMode="decimal"
            value={widthText}
            aria-invalid={!validWidth}
            aria-describedby={`${widthId}-note`}
            onChange={(e) => setWidthText(e.target.value)}
          />
          <p id={`${widthId}-note`} className={`mt-1 text-sm ${validWidth ? 'text-neutral-600' : 'text-red-800'}`}>
            {validWidth
              ? 'If you know the real width, enter it. Everything is rescaled to match.'
              : `Enter ${min} to ${max} meters. Still using ${file.width} m.`}
          </p>
        </div>
        <div>
          <label htmlFor={nameId} className="block text-sm font-medium">
            Plan name
          </label>
          <input id={nameId} className="field mt-1" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </div>

      {file.notes.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-medium">The AI’s notes</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-neutral-700">
            {file.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      {fixes.length > 0 && (
        <div className="mt-3">
          <h4 className="text-sm font-medium">Corrected while reading</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-neutral-700">
            {fixes.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {(readAgain || careful) && (
        <div className="mt-4 rounded-lg bg-neutral-100 p-3 text-sm">
          {careful ? (
            <p className="text-neutral-700">Read again more carefully, with Claude Opus 5.6.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-neutral-700">Pieces missing or in the wrong place?</span>
              <button type="button" className="btn" onClick={readAgain}>
                Read it again more carefully
              </button>
              <span className="text-neutral-600">Slower, and counts as one more reading.</span>
            </div>
          )}
        </div>
      )}
      <p className="mt-3 text-sm text-neutral-600">
        Staff numbers, service times{file.event.attendance ? '' : ' and attendance'} weren’t in the picture, so they
        start at typical values for you to set. An AI can misjudge sizes, angles and hidden areas, and wrong distances
        change the results.
      </p>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onCreate(named)}>
          {busy ? 'Working…' : 'Create a new plan'}
        </button>
        {onReplace && (
          <button type="button" className="btn" disabled={busy} onClick={() => onReplace(named)}>
            Replace this plan’s venue
          </button>
        )}
      </div>
    </section>
  );
}

/** Sends the picture to be read, and keeps track of the wait. A result that comes back after Stop waiting is ignored. */
function usePictureReader({ workspaceId, picture, onFile }) {
  const readPicture = useAction(api.pictures.read);
  const [busy, setBusy] = useState(null); // { careful, started } while reading
  const [problem, setProblem] = useState('');
  const turn = useRef(0);
  const lastWidth = useRef(undefined); // a careful reading uses the width given for the first one
  const latest = useRef(onFile);
  useEffect(() => {
    latest.current = onFile;
  });

  async function read({ careful = false, width = careful ? lastWidth.current : undefined } = {}) {
    if (!picture) return;
    lastWidth.current = width;
    const mine = ++turn.current;
    setProblem('');
    setBusy({ careful, started: Date.now() });
    try {
      const answer = await readPicture({
        workspaceId,
        image: picture.image,
        mediaType: picture.mediaType,
        careful,
        ...(width !== undefined && { width }),
      });
      if (mine !== turn.current) return;
      if (answer.ok) latest.current(answer.text, careful);
      else setProblem(answer.problem);
    } catch (e) {
      if (mine !== turn.current) return;
      setProblem(typeof e?.data === 'string' ? e.data : 'The picture couldn’t be sent. Check your connection and try again.');
    } finally {
      if (mine === turn.current) setBusy(null);
    }
  }

  function stop() {
    turn.current += 1;
    setBusy(null);
  }

  return { busy, problem, read, stop, clear: () => setProblem('') };
}

/** Choose a picture, optionally give the real width, and read it. */
function ReadWithAi({ status, picture, setPicture, reader, onUseChat }) {
  const [over, setOver] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [pictureProblem, setPictureProblem] = useState('');
  const [widthText, setWidthText] = useState('');
  const inputId = useId();
  const widthId = useId();
  const [min, max] = VENUE_FILE.size;
  const width = widthText.trim() ? Number(widthText) : undefined;
  const validWidth = width === undefined || (Number.isFinite(width) && width >= min && width <= max);
  const ready = status?.ready;
  const left = status?.left ?? 0;

  useEffect(() => () => picture?.url && URL.revokeObjectURL(picture.url), [picture]);

  async function choose(file) {
    if (!file) return;
    setPictureProblem('');
    reader.clear();
    setPreparing(true);
    try {
      setPicture({ ...(await shrinkPicture(file)), name: file.name });
    } catch (e) {
      setPictureProblem(e.message);
    } finally {
      setPreparing(false);
    }
  }

  if (status === undefined) return <p className="text-sm text-neutral-600">Checking whether reading pictures is available…</p>;

  return (
    <div>
      {!ready && (
        <div className="mb-4 rounded-lg border border-neutral-300 bg-neutral-100 p-3 text-sm">
          <p>{status.reason}</p>
          <button type="button" className="btn mt-2" onClick={onUseChat}>
            Use your own AI chat
          </button>
        </div>
      )}
      <p className="text-sm text-neutral-700">
        CrowdFlow sends a smaller copy of your picture to Anthropic’s Claude to read. It isn’t stored, and location
        data saved with photos is removed first. Avoid pictures that show faces or private details.
      </p>

      <label
        htmlFor={inputId}
        aria-disabled={!ready}
        className={`mt-3 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-4 text-center text-sm ${
          over ? 'border-[var(--color-accent)] bg-blue-50' : 'border-neutral-300'
        } ${ready ? '' : 'pointer-events-none opacity-60'}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (ready) choose(e.dataTransfer.files[0]);
        }}
      >
        <span className="font-medium">{picture ? 'Choose a different picture' : 'Choose a picture, or drop it here'}</span>
        <span className="text-neutral-600">A photo, screenshot, sketch or floor plan, as JPG, PNG or WebP</span>
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        disabled={!ready}
        onChange={(e) => {
          choose(e.target.files[0]);
          e.target.value = '';
        }}
      />
      {preparing && (
        <p role="status" className="mt-2 text-sm text-neutral-700">
          Preparing the picture…
        </p>
      )}
      {pictureProblem && (
        <p role="alert" className="mt-2 text-sm text-red-800">
          {pictureProblem}
        </p>
      )}

      {picture && (
        <div className="mt-4 grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <img src={picture.url} alt={`The picture to read: ${picture.name}`} className="max-h-40 w-full rounded-lg bg-neutral-100 object-contain" />
          <div>
            <label htmlFor={widthId} className="block text-sm font-medium">
              Real width of the venue (m), if you know it
            </label>
            <input
              id={widthId}
              className="field mt-1 max-w-40 tabular-nums"
              inputMode="decimal"
              value={widthText}
              aria-invalid={!validWidth}
              aria-describedby={`${widthId}-note`}
              onChange={(e) => setWidthText(e.target.value)}
            />
            <p id={`${widthId}-note`} className={`mt-1 text-sm ${validWidth ? 'text-neutral-600' : 'text-red-800'}`}>
              {validWidth
                ? 'Left to right in the picture. Sizes decide how far people walk, so a real measurement helps.'
                : `Enter ${min} to ${max} meters, or leave it empty.`}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!ready || left === 0 || !validWidth || Boolean(reader.busy)}
                onClick={() => reader.read({ width })}
              >
                Read the picture
              </button>
              {reader.busy && (
                <button type="button" className="btn" onClick={reader.stop}>
                  Stop waiting
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {reader.busy && <Reading busy={reader.busy} />}
      {reader.problem && (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {reader.problem}
        </p>
      )}
      {ready && (
        <p className="mt-3 text-sm text-neutral-600 tabular-nums">
          {left === 0
            ? `You’ve used today’s ${status.perDay} readings. Try tomorrow, or use your own AI chat, which has no limit.`
            : `${left} of ${status.perDay} readings left today.`}
        </p>
      )}
    </div>
  );
}

/** How long the reading has taken so far. There is no real progress to show, so no bar. */
function Reading({ busy }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.round((now - busy.started) / 1000));
  return (
    <p role="status" className="mt-3 text-sm text-neutral-700 tabular-nums">
      {busy.careful ? 'Reading it again more carefully' : 'Reading the picture'}… {seconds} s. This usually takes{' '}
      {busy.careful ? '1 to 3 minutes' : '20 to 90 seconds'}. You can keep this window open or stop waiting.
    </p>
  );
}

