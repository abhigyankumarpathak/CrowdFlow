import { useAuthActions } from '@convex-dev/auth/react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { AppHeader } from '../components/AppHeader';
import { GoogleButton } from '../components/GoogleButton';
import { useGoogleProblem } from '../lib/googleProblem';
import { Link } from '../components/Link';
import { LoadingScreen } from '../components/LoadingScreen';
import { describeAuthError } from '../lib/passwordErrors';
import { navigate, replacePath } from '../lib/router';

// The one-time code for adding Google, kept in this tab while it visits Google.
const LINK_KEY = 'crowdflow:google-link';

/** Only follow return addresses inside this site. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && /^\/(plan|shared)\/[\w-]+$/.test(next) ? next : '/';
}

export function AccountPage() {
  const me = useQuery(api.users.me);
  const { signOut } = useAuthActions();
  const link = useFinishGoogleLink(me);

  if (me === undefined || link.working) return <LoadingScreen />;
  return (
    <>
      <AppHeader account={false} />
      <main className="mx-auto max-w-md px-4 py-8">
        <Link to="/" className="btn">
          <span aria-hidden="true">‹</span> All plans
        </Link>
        <h1 className="mt-6 text-3xl leading-tight font-semibold tracking-tight">Your account</h1>
        {link.message && (
          <p role={link.message.failed ? 'alert' : 'status'} className={`mt-2 text-sm ${link.message.failed ? 'text-red-800' : 'text-green-800'}`}>
            {link.message.text}
          </p>
        )}
        {me?.needsUsername ? (
          <ChooseUsername />
        ) : me ? (
          <>
            <p className="mt-2 break-words">
              Signed in as <strong className="font-semibold">{me.username}</strong>
              {me.google && ' with Google'}
            </p>

            <button
              type="button"
              className="btn mt-4"
              onClick={async () => {
                await signOut();
                navigate('/');
              }}
            >
              Sign out
            </button>
            {!me.google && <GoogleSignIn me={me} />}
            {!me.google && <ChangePassword username={me.username} />}
          </>
        ) : (
          <Link to="/sign-in" className="btn btn-primary mt-4">
            Sign in
          </Link>
        )}
      </main>
    </>
  );
}

function ChangePassword({ username }) {
  const changePassword = useMutation(api.auth.changePassword);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [signOutOtherSessions, setSignOutOtherSessions] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(null);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    try {
      const result = await changePassword({ currentPassword, newPassword, signOutOtherSessions });
      if (result.success) {
        setCurrentPassword('');
        setNewPassword('');
        setMessage({ text: 'Your password has been changed.' });
      } else {
        const wrong = result.userError.error === 'INVALID_CREDENTIALS';
        setMessage({
          failed: true,
          text: wrong ? 'Your current password is incorrect.' : describeAuthError(result.userError, 'Your new password'),
        });
      }
    } catch {
      setMessage({ failed: true, text: describeAuthError({}) });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="panel mt-8 grid gap-4" onSubmit={onSubmit}>
      <h2 className="text-lg font-semibold">Change your password</h2>
      {/* Tells password managers which account to update. */}
      <input id="username" name="username" value={username} autoComplete="username" readOnly hidden />
      <label className="block text-sm font-medium">
        Current password
        <input
          id="current-password"
          name="current-password"
          type="password"
          className="field mt-1"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </label>
      <label className="block text-sm font-medium">
        New password
        <input
          id="new-password"
          name="new-password"
          type="password"
          className="field mt-1"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5"
          checked={signOutOtherSessions}
          onChange={(e) => setSignOutOtherSessions(e.target.checked)}
        />
        Sign out on my other devices
      </label>
      <p role="status" className={`text-sm empty:hidden ${message?.failed ? 'text-red-800' : 'text-green-800'}`}>
        {message?.text}
      </p>
      <button type="submit" className="btn" disabled={pending}>
        {pending ? 'Changing password…' : 'Change password'}
      </button>
    </form>
  );
}

/**
 * Back from Google while adding it to this account: make the Google sign-in
 * open this account, then forget the code. Runs once per visit to Google.
 */
function useFinishGoogleLink(me) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const finish = useMutation(api.users.finishGoogleLink);
  const googleProblem = useGoogleProblem();
  const [code] = useState(() => sessionStorage.getItem(LINK_KEY));
  const [result, setResult] = useState(null);
  const started = useRef(false);
  // Cancelled at Google, or it failed: nothing was added.
  const failed = Boolean(code) && !isLoading && !result && (Boolean(googleProblem) || !isAuthenticated);

  useEffect(() => {
    if (failed) sessionStorage.removeItem(LINK_KEY);
  }, [failed]);

  useEffect(() => {
    if (!code || failed || started.current || isLoading || me === undefined) return;
    started.current = true;
    finish({ code })
      .then(() => setResult({ text: 'Google sign-in added. Next time, you can sign in with Google or with your username and password.' }))
      .catch((e) => setResult({ failed: true, text: typeof e?.data === 'string' ? e.data : 'Google sign-in couldn’t be added. Try again.' }))
      .finally(() => sessionStorage.removeItem(LINK_KEY));
  }, [code, failed, isLoading, me, finish]);

  const message =
    result ?? (failed ? { failed: true, text: googleProblem ?? 'Google sign-in didn’t finish, so it wasn’t added. Sign in and try again.' } : null);
  return { working: Boolean(code) && !failed && !result, message };
}

/** Add Google as a second way to sign in, or remove it. */
function GoogleSignIn({ me }) {
  const start = useMutation(api.users.startGoogleLink);
  const remove = useMutation(api.users.removeGoogleLink);
  const { signOut } = useAuthActions();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function removeIt() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await remove();
      if (result.signOut) {
        // This visit came in through Google, which no longer opens the account.
        await signOut();
        navigate('/sign-in');
        return;
      }
      setMessage({ text: 'Google sign-in removed. Sign in with your username and password.' });
    } catch {
      setMessage({ failed: true, text: 'That didn’t work. Check your connection and try again.' });
    }
    setBusy(false);
  }

  return (
    <section className="panel mt-8" aria-labelledby="google-heading">
      <h2 id="google-heading" className="text-lg font-semibold">
        Sign in with Google
      </h2>
      {me.googleAdded ? (
        <>
          <p className="mt-1 text-sm text-neutral-700">
            Your Google account also opens this account, as well as your username and password.
          </p>
          <button type="button" className="btn mt-3" disabled={busy} onClick={removeIt}>
            {busy ? 'Removing…' : 'Remove Google sign-in'}
          </button>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-neutral-700">
            Sign in with your Google account as well as your username and password. CrowdFlow keeps only an anonymous
            number from Google, never your name, email or picture.
          </p>
          <GoogleButton
            className="mt-3"
            label="Add Google sign-in"
            redirectTo={`${window.location.origin}/account`}
            beforeStart={async () => {
              const code = crypto.randomUUID();
              await start({ code });
              sessionStorage.setItem(LINK_KEY, code);
            }}
          />
        </>
      )}
      {message && (
        <p role={message.failed ? 'alert' : 'status'} className={`mt-2 text-sm ${message.failed ? 'text-red-800' : 'text-green-800'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

/** An account made with Google picks the username people share plans with. */
function ChooseUsername() {
  const choose = useMutation(api.users.chooseUsername);
  const [username, setUsername] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const result = await choose({ username });
      if (result.success) {
        replacePath(nextPath());
        return;
      }
      setError(describeAuthError(result.userError));
    } catch (e) {
      setError(typeof e?.data === 'string' ? e.data : describeAuthError({}));
    }
    setPending(false);
  }

  return (
    <form className="panel mt-6 grid gap-4" onSubmit={onSubmit}>
      <div>
        <h2 className="text-lg font-semibold">Choose a username</h2>
        <p className="mt-1 text-sm text-neutral-700">
          You’re signed in with Google. Pick a username so people can share plans with you.
        </p>
      </div>
      <div>
        <label htmlFor="new-username" className="block text-sm font-medium">
          Username
        </label>
        <input
          id="new-username"
          className="field mt-1"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck="false"
          required
          aria-describedby="new-username-hint"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <p id="new-username-hint" className="mt-1 text-sm text-neutral-600">
          People you share with can see this. Don’t use your email address or full name.
        </p>
      </div>
      <p role="alert" className="text-sm text-red-800 empty:hidden">
        {error}
      </p>
      <button type="submit" className="btn btn-primary" disabled={pending || !username.trim()}>
        {pending ? 'Saving…' : 'Save username'}
      </button>
    </form>
  );
}
