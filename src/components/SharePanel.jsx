import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../convex/_generated/api';
import { useAction } from '../lib/useAction';
import { Link } from './Link';

export function SharePanel({ plan, workspaceId }) {
  return (
    <section className="panel" aria-labelledby="share-heading">
      <h2 id="share-heading" className="text-lg font-semibold">
        Share this plan
      </h2>
      <ShareContent plan={plan} workspaceId={workspaceId} />
    </section>
  );
}

function ShareContent({ plan, workspaceId }) {
  const me = useQuery(api.users.me);
  if (me === undefined) return <p className="mt-1 text-neutral-700">Loading…</p>;
  if (me === null) {
    const next = `?next=${encodeURIComponent(`/plan/${plan._id}`)}`;
    return (
      <>
        <p className="mt-1 max-w-prose">Sharing needs an account, so only you can control who sees and edits your plan.</p>
        <div className="mt-3 flex gap-2">
          <Link to={`/sign-up${next}`} className="btn btn-primary">
            Create account
          </Link>
          <Link to={`/sign-in${next}`} className="btn">
            Sign in
          </Link>
        </div>
      </>
    );
  }
  if (plan.role === 'editor') return <p className="mt-1">Only the person who owns this plan can change sharing.</p>;
  if (!plan.inAccount) return <AddToAccount workspaceId={workspaceId} />;
  return <OwnerSharing planId={plan._id} workspaceId={workspaceId} />;
}

export function AddToAccount({ workspaceId }) {
  const add = useMutation(api.plans.addToAccount);
  const { busy, error, run } = useAction();
  return (
    <>
      <p className="mt-1 max-w-prose">
        Plans made in this browser before you signed in aren’t in your account yet. Add them to share them and open them
        on other devices.
      </p>
      <button
        type="button"
        className="btn btn-primary mt-3"
        disabled={busy}
        onClick={() => run(() => add({ workspaceId }))}
      >
        Add this browser’s plans to my account
      </button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

function OwnerSharing({ planId, workspaceId }) {
  const target = { planId, workspaceId };
  const sharing = useQuery(api.sharing.settings, target);
  if (!sharing) return <p className="mt-1 text-neutral-700">Loading…</p>;
  return (
    <div className="mt-3 grid gap-6 md:grid-cols-2">
      <ViewLink target={target} token={sharing.token} />
      <Editors target={target} members={sharing.members} />
    </div>
  );
}

function ViewLink({ target, token }) {
  const setLink = useMutation(api.sharing.setLink);
  const { busy, error, run } = useAction();
  const [copied, setCopied] = useState('');
  const url = `${window.location.origin}/shared/${token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied('Link copied.');
    } catch {
      setCopied('Select the link and copy it.');
    }
  }

  return (
    <div>
      <h3 className="font-semibold">View link</h3>
      <p className="text-sm text-neutral-600">
        Anyone with the link can see the latest version and save their own copy. They can’t change yours.
      </p>
      {token ? (
        <>
          <input
            className="field mt-2 text-sm"
            aria-label="View link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={copy}>
              Copy link
            </button>
            <button
              type="button"
              className="btn text-red-800"
              disabled={busy}
              onClick={() => {
                setCopied('');
                run(() => setLink({ ...target, token: null }));
              }}
            >
              Turn off link
            </button>
            <span role="status" className="text-sm">
              {copied}
            </span>
          </div>
        </>
      ) : (
        <button
          type="button"
          className="btn mt-2"
          disabled={busy}
          onClick={() => run(() => setLink({ ...target, token: crypto.randomUUID() }))}
        >
          Create view link
        </button>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function Editors({ target, members }) {
  const invite = useMutation(api.sharing.invite);
  const removeMember = useMutation(api.sharing.removeMember);
  const { busy, error, run } = useAction();
  const [username, setUsername] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (await run(() => invite({ ...target, username }))) setUsername('');
  }

  return (
    <div>
      <h3 className="font-semibold">People who can edit</h3>
      <p className="text-sm text-neutral-600">
        They need a CrowdFlow account. The plan appears in their list right away. No message is sent, so let them know.
      </p>
      <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={submit}>
        <label className="min-w-40 flex-1 text-sm">
          Username
          <input
            className="field mt-1"
            value={username}
            maxLength={100}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <button type="submit" className="btn" disabled={busy || !username.trim()}>
          Invite to edit
        </button>
      </form>
      <ErrorText>{error}</ErrorText>
      {members.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {members.map((m) => (
            <li key={m.userId} className="flex items-center justify-between gap-2">
              <span className="min-w-0 break-words">{m.username}</span>
              <button
                type="button"
                className="btn text-red-800"
                aria-label={`Remove ${m.username}`}
                disabled={busy}
                onClick={() => run(() => removeMember({ ...target, userId: m.userId }))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ErrorText({ children }) {
  return (
    <p role="alert" className="mt-2 text-sm text-red-800 empty:hidden">
      {children}
    </p>
  );
}
