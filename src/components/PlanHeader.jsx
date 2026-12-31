import { AppHeader } from './AppHeader';
import { Link } from './Link';
import { TextField } from './TextField';

const STATUS = { saved: 'Saved', saving: 'Saving…', error: 'Not saved' };

export function PlanHeader({ name, status, onRename, onRetry, sharing, onToggleSharing, onUndo = null, onRedo = null }) {
  return (
    <AppHeader
      compactBrand
      end={
        <>
          <div role="group" aria-label="Undo and redo" className="flex gap-1">
            <button type="button" className="btn px-2.5" aria-label="Undo" title="Undo (⌘Z)" aria-keyshortcuts="Meta+Z Control+Z" disabled={!onUndo} onClick={onUndo ?? undefined}>
              <ArrowIcon />
            </button>
            <button type="button" className="btn px-2.5" aria-label="Redo" title="Redo (⇧⌘Z)" aria-keyshortcuts="Meta+Shift+Z Control+Y" disabled={!onRedo} onClick={onRedo ?? undefined}>
              <ArrowIcon flip />
            </button>
          </div>
          <p role="status" className={status === 'error' ? 'text-sm text-red-800' : 'text-sm text-neutral-600'}>
            {STATUS[status]}
          </p>
          {status === 'error' && (
            <button type="button" className="btn" onClick={onRetry}>
              Try saving again
            </button>
          )}
          <button type="button" className={`btn ${sharing ? 'btn-on' : ''}`} aria-expanded={sharing} onClick={onToggleSharing}>
            Share
          </button>
        </>
      }
    >
      <Link to="/" className="btn">
        <span aria-hidden="true">‹</span> All plans
      </Link>
      <div className="min-w-48 flex-1">
        <h1 className="sr-only">{name}</h1>
        <TextField
          hideLabel
          label="Plan name"
          className="max-w-md font-semibold"
          maxLength={80}
          value={name}
          onChange={onRename}
          emptyMessage="Enter a name for this plan."
        />
      </div>
    </AppHeader>
  );
}

function ArrowIcon({ flip = false }) {
  return (
    <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M7.5 5 3.5 9l4 4" />
      <path d="M3.5 9h8a5 5 0 0 1 0 10h-2" />
    </svg>
  );
}
