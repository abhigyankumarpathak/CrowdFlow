import { AppHeader } from './AppHeader';
import { Link } from './Link';
import { TextField } from './TextField';

const STATUS = { saved: 'Saved', saving: 'Saving…', error: 'Not saved' };

export function PlanHeader({ name, status, onRename, onRetry, sharing, onToggleSharing }) {
  return (
    <AppHeader
      compactBrand
      end={
        <>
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
