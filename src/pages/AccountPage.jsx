import { useAuthActions } from '@convex-dev/auth/react';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { api } from '../../convex/_generated/api';
import { AppHeader } from '../components/AppHeader';
import { Link } from '../components/Link';
import { LoadingScreen } from '../components/LoadingScreen';
import { describeAuthError } from '../lib/passwordErrors';
import { navigate } from '../lib/router';

export function AccountPage() {
  const me = useQuery(api.users.me);
  const { signOut } = useAuthActions();

  if (me === undefined) return <LoadingScreen />;
  return (
    <>
      <AppHeader account={false} />
      <main className="mx-auto max-w-md px-4 py-8">
        <Link to="/" className="btn">
          <span aria-hidden="true">‹</span> All plans
        </Link>
        <h1 className="mt-6 text-3xl leading-tight font-semibold tracking-tight">Your account</h1>
        {me ? (
          <>
            <p className="mt-2 break-words">
              Signed in as <strong className="font-semibold">{me.username}</strong>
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
            <ChangePassword username={me.username} />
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
