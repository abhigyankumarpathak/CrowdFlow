import { useId, useState } from 'react';
import { ICONS } from '../canvas/icons';
import { FLOORS, FLOOR_WALK, ONE_WAY } from '../sim/floors';
import { SCENERY } from '../sim/scenery';
import { MIN_SIDE, rotateObject, setSize } from './objects';

/** Colors that read well on the plan, offered first. Any other color can be picked too. */
const SWATCHES = ['#1e3a8a', '#2563eb', '#0f766e', '#15803d', '#ca8a04', '#c2410c', '#b91c1c', '#7e22ce', '#be185d', '#4b5563', '#ffffff'];

/**
 * Tools for one selected object: its own name and color, its size in meters,
 * a quarter turn, duplicate, lock and delete. The same things work on the
 * plan: drag a corner to resize, R turns, arrow keys move, Command-D duplicates.
 */
export function ObjectTools({
  object,
  name,
  venue,
  color,
  onChange,
  onSet,
  onLabel,
  onColor,
  onLock,
  onUngroup,
  onDuplicate,
  onDelete,
  canDelete,
  line = null,
  onShapeLine,
  onAutoLine,
  onSavePiece,
}) {
  const locked = Boolean(object.locked);
  const scenery = object.type === 'scenery' ? SCENERY[object.item] : null;
  return (
    <div className="grid gap-3" role="group" aria-label={`${name}: tools`}>
      {scenery && <p className="max-w-prose text-sm text-neutral-700">{scenery.about}</p>}
      {object.type === 'floor' && <FloorFields object={object} onSet={onSet} />}
      {object.type === 'walkway' && <WalkwayFields object={object} onSet={onSet} />}
      {line && (
        <LineFields
          line={line}
          shaped={Boolean(object.queue)}
          front={object.front}
          onFront={(front) => onSet({ front })}
          onShape={onShapeLine}
          onAuto={onAutoLine}
        />
      )}
      <div className="flex flex-wrap items-end gap-3">
        {object.type !== 'station' && <LabelField value={object.label ?? ''} placeholder={name} onChange={onLabel} />}
        <ColorField value={color} hasOwn={object.type === 'station' ? color !== undefined : Boolean(object.color)} onChange={onColor} />
      </div>
      <IconField value={object.icon} onChange={(icon) => onSet({ icon })} />
      <div className="flex flex-wrap items-end gap-2">
        <SizeField label="Width (m)" value={object.w} max={venue.width} disabled={locked} onChange={(w) => onChange(setSize(object, w, object.h, venue))} />
        <SizeField label="Length (m)" value={object.h} max={venue.height} disabled={locked} onChange={(h) => onChange(setSize(object, object.w, h, venue))} />
        <button type="button" className="btn" disabled={locked} onClick={() => onChange(rotateObject(object, venue))} aria-keyshortcuts="R">
          <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15.5 8.5A6 6 0 1 0 16 12" />
            <path d="M16 4v4.5h-4.5" />
          </svg>
          Turn
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={onDuplicate} aria-keyshortcuts="Meta+D">
          Duplicate
        </button>
        <button type="button" className="btn" aria-pressed={locked} onClick={() => onLock(!locked)}>
          <LockIcon open={!locked} /> {locked ? 'Unlock' : 'Lock in place'}
        </button>
        {object.group && (
          <button type="button" className="btn" onClick={onUngroup}>
            Ungroup
          </button>
        )}
        <button type="button" className="btn text-red-800" disabled={!canDelete} onClick={onDelete}>
          Delete {name}
        </button>
      </div>
      {onSavePiece && <SavePiece defaultName={object.group ? `${name} and group` : name} onSave={onSavePiece} />}
    </div>
  );
}

/** Tools for several selected objects at once. */
export function SelectionTools({ objects, onGroup, onUngroup, onLock, onDuplicate, onDelete, onSavePiece }) {
  const grouped = objects.every((o) => o.group && o.group === objects[0].group);
  const allLocked = objects.every((o) => o.locked);
  return (
    <div className="grid gap-2" role="group" aria-label={`${objects.length} objects selected`}>
      <p className="text-sm font-semibold">
        {objects.length} objects selected{grouped ? ', grouped' : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        {grouped ? (
          <button type="button" className="btn" onClick={onUngroup}>
            Ungroup
          </button>
        ) : (
          <button type="button" className="btn" onClick={onGroup}>
            Group
          </button>
        )}
        <button type="button" className="btn" onClick={onDuplicate} aria-keyshortcuts="Meta+D">
          Duplicate
        </button>
        <button type="button" className="btn" aria-pressed={allLocked} onClick={() => onLock(!allLocked)}>
          <LockIcon open={!allLocked} /> {allLocked ? 'Unlock all' : 'Lock all in place'}
        </button>
        {onSavePiece && <SavePiece defaultName="" onSave={onSavePiece} inline />}
        <button type="button" className="btn text-red-800" onClick={onDelete}>
          Delete {objects.length}
        </button>
      </div>
    </div>
  );
}

export function LockIcon({ open = false, className = 'size-4' }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <rect x="4" y="9" width="12" height="8" rx="1.5" />
      <path d={open ? 'M7 9V6.5a3 3 0 0 1 5.8-1' : 'M7 9V6.5a3 3 0 0 1 6 0V9'} />
    </svg>
  );
}

/** An icon shown in a corner of the object in both views, or none. */
function IconField({ value, onChange }) {
  return (
    <fieldset>
      <legend className="text-sm">Icon</legend>
      <div className="mt-1 flex flex-wrap gap-1.5">
        <button type="button" className={`btn ${!value ? 'btn-on' : ''}`} aria-pressed={!value} onClick={() => onChange(undefined)}>
          None
        </button>
        {Object.entries(ICONS).map(([key, icon]) => (
          <button
            key={key}
            type="button"
            className={`btn px-2.5 ${value === key ? 'btn-on' : ''}`}
            aria-pressed={value === key}
            aria-label={icon.label}
            title={icon.label}
            onClick={() => onChange(key)}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={icon.path} />
            </svg>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** A floor's finish, and whether it changes walking. */
function FloorFields({ object, onSet }) {
  const finish = useId();
  const walk = useId();
  const how = object.walk ?? 'normal';
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <label htmlFor={finish} className="block text-sm">
            Finish
          </label>
          <select id={finish} className="field mt-1" value={object.material} onChange={(e) => onSet({ material: e.target.value })}>
            {Object.entries(FLOORS).map(([key, f]) => (
              <option key={key} value={key}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div className="w-60">
          <label htmlFor={walk} className="block text-sm">
            Walking
          </label>
          <select
            id={walk}
            className="field mt-1"
            value={how}
            onChange={(e) => onSet({ walk: e.target.value === 'normal' ? undefined : e.target.value })}
          >
            {Object.entries(FLOOR_WALK).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="max-w-prose text-sm text-neutral-700">
        {how === 'normal' && 'Only changes the look. People walk here as anywhere else.'}
        {how === 'slow' && 'People walk a quarter slower here and go around it when the way around is short.'}
        {how === 'closed' && 'Nobody walks here. It blocks the way like a wall.'}
      </p>
    </div>
  );
}

/**
 * How many people fit in a place's line, a warning when more have waited
 * there in this run, and shaping the line by hand with rope posts.
 */
function LineFields({ line, shaped, front, onFront, onShape, onAuto }) {
  const short = line.peak > line.room;
  const id = useId();
  return (
    <div className="grid gap-2">
      {!shaped && (
        <div className="w-72">
          <label htmlFor={id} className="block text-sm">
            People come to
          </label>
          <select
            id={id}
            className="field mt-1"
            value={front ?? 'auto'}
            onChange={(e) => onFront(e.target.value === 'auto' ? undefined : e.target.value)}
          >
            {Object.entries(FRONT_WORDS).map(([key, words]) => (
              <option key={key} value={key}>
                {words}
              </option>
            ))}
          </select>
        </div>
      )}
      <p className={`max-w-prose text-sm ${short ? 'text-red-800' : 'text-neutral-700'}`}>
        {short ? (
          <>
            <strong className="font-semibold">The line is too short.</strong> It has room for {line.room} people, and up to {line.peak} have
            waited here so far in this run, so the rest stand bunched at its end. Give it more space or shape it by hand.
          </>
        ) : (
          <>
            {shaped ? 'Line shaped by hand, with rope posts' : 'The line forms on its own'}: room for {line.room} people
            {line.peak ? `, and up to ${line.peak} have waited here so far in this run.` : '.'}
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={onShape}>
          {shaped ? 'Reshape the line' : 'Shape the line by hand'}
        </button>
        {shaped && (
          <button type="button" className="btn" onClick={onAuto}>
            Let the line form on its own
          </button>
        )}
      </div>
    </div>
  );
}

/** Which side of a place people come to and line up at, as seen on the top view. Staff stand on the opposite side. */
const FRONT_WORDS = {
  auto: 'The best side (automatic)',
  up: 'The top side',
  down: 'The bottom side',
  left: 'The left side',
  right: 'The right side',
};

const DIRECTION_WORDS = { right: 'One way, to the right', down: 'One way, down', left: 'One way, to the left', up: 'One way, up' };

/** Whether people may walk both ways along a walkway. */
function WalkwayFields({ object, onSet }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <div className="w-60">
        <label htmlFor={id} className="block text-sm">
          Direction
        </label>
        <select
          id={id}
          className="field mt-1"
          value={object.oneWay ?? 'both'}
          onChange={(e) => onSet({ oneWay: e.target.value === 'both' ? undefined : e.target.value })}
        >
          <option value="both">Both ways</option>
          {Object.keys(ONE_WAY).map((key) => (
            <option key={key} value={key}>
              {DIRECTION_WORDS[key]}
            </option>
          ))}
        </select>
      </div>
      <p className="max-w-prose text-sm text-neutral-700">
        {object.oneWay
          ? 'People keep to it in the arrow’s direction and only walk against it when there is no other way.'
          : 'People prefer walking here when it isn’t much longer than another way.'}
      </p>
    </div>
  );
}

/**
 * Save what is selected as a piece to reuse in any plan: a button that opens
 * a name field in place.
 */
function SavePiece({ defaultName, onSave, inline = false }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const ok = name.trim().length > 0 && name.trim().length <= 40;
  if (!open) {
    return (
      <div className={inline ? 'contents' : ''}>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setName(defaultName);
            setOpen(true);
          }}
        >
          Save as a piece
        </button>
      </div>
    );
  }
  return (
    <form
      className="flex w-full flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        onSave(name);
        setOpen(false);
      }}
    >
      <div className="w-64">
        <label htmlFor={id} className="block text-sm">
          Name of the piece
        </label>
        <input
          id={id}
          className="field mt-1"
          maxLength={40}
          autoComplete="off"
          autoFocus
          placeholder="Such as Check-in area"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={!ok}>
        Save piece
      </button>
      <button type="button" className="btn" onClick={() => setOpen(false)}>
        Cancel
      </button>
      <p className="w-full text-sm text-neutral-600">Saved in this browser, to add to any plan from Add to the venue.</p>
    </form>
  );
}

function LabelField({ value, placeholder, onChange }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(value);
  }
  return (
    <div className="w-56">
      <label htmlFor={id} className="block text-sm">
        Name or sign text
      </label>
      <input
        id={id}
        className="field mt-1"
        maxLength={40}
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value.trim() ? e.target.value : undefined);
        }}
      />
    </div>
  );
}

function ColorField({ value, hasOwn, onChange }) {
  const id = useId();
  return (
    <fieldset>
      <legend className="text-sm">Color</legend>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <button type="button" className="btn min-h-9 px-2.5 text-sm" aria-pressed={!hasOwn} onClick={() => onChange(undefined)}>
          Default
        </button>
        {SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            className={`size-9 rounded-full border ${value === swatch ? 'ring-2 ring-blue-600 ring-offset-2' : ''} border-neutral-400`}
            style={{ background: swatch }}
            aria-label={`Color ${swatch}`}
            aria-pressed={value === swatch}
            onClick={() => onChange(swatch)}
          />
        ))}
        <label htmlFor={id} className="sr-only">
          Any color
        </label>
        <input id={id} type="color" className="h-9 w-11 cursor-pointer rounded-md border border-neutral-400 bg-transparent" value={value ?? '#2563eb'} onChange={(e) => onChange(e.target.value)} />
      </div>
    </fieldset>
  );
}

const valid = (text, max) => /^\d+(\.\d+)?$/.test(text.trim()) && Number(text) >= MIN_SIDE && Number(text) <= max;

/** Meters, applied as soon as they make sense and rounded to the half meter on the plan's grid. */
function SizeField({ label, value, max, onChange, disabled = false }) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    if (Number(text) !== value) setText(String(value));
  }
  const ok = valid(text, max);
  return (
    <div className="w-24">
      <label htmlFor={id} className="block text-sm">
        {label}
      </label>
      <input
        id={id}
        className="field mt-1 tabular-nums"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        disabled={disabled}
        aria-invalid={!ok}
        aria-describedby={ok ? undefined : `${id}-note`}
        onChange={(e) => {
          setText(e.target.value);
          if (valid(e.target.value, max) && Number(e.target.value) !== value) onChange(Number(e.target.value));
        }}
        onBlur={() => setText(String(value))}
      />
      {!ok && (
        <p id={`${id}-note`} className="mt-1 text-sm text-red-800">
          {MIN_SIDE} to {max}
        </p>
      )}
    </div>
  );
}
