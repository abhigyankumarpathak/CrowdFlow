import { AccountLink } from './AccountLink';
import { Link } from './Link';
import { TextField } from './TextField';

const STATUS = { saved: 'Saved', saving: 'Saving…', error: 'Not saved' };

export function PlanHeader({ name, status, onRename, onRetry, sharing, onToggleSharing }) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-neutral-200 bg-white px-4 py-3">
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
      <AccountLink />
    </header>
  );
}
