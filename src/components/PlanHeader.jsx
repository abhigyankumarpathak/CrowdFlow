import { useState } from 'react';
import { Link } from './Link';

const STATUS = { saved: 'Saved', saving: 'Saving…', error: 'Not saved' };

export function PlanHeader({ name, status, onRename, onRetry }) {
  const [text, setText] = useState(name);
  const empty = !text.trim();

  function onChange(event) {
    setText(event.target.value);
    if (event.target.value.trim()) onRename(event.target.value.trim());
  }

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-200 bg-white px-4 py-3">
      <Link to="/" className="btn">
        <span aria-hidden="true">‹</span> All plans
      </Link>
      <div className="min-w-48 flex-1">
        <h1 className="sr-only">{name}</h1>
        <input
          className="field max-w-md font-semibold"
          aria-label="Plan name"
          aria-invalid={empty}
          maxLength={80}
          value={text}
          onChange={onChange}
        />
        {empty && <p className="text-sm text-red-800">Enter a name for this plan.</p>}
      </div>
      <p role="status" className={status === 'error' ? 'text-sm text-red-800' : 'text-sm text-neutral-600'}>
        {STATUS[status]}
      </p>
      {status === 'error' && (
        <button type="button" className="btn" onClick={onRetry}>
          Try saving again
        </button>
      )}
    </header>
  );
}
