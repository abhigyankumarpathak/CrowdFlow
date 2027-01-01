import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from '@convex-dev/auth/methods/username-password/react';
import { useConvexAuth, useQuery } from 'convex/react';
import { useEffect, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { AppHeader } from '../components/AppHeader';
import { GoogleButton } from '../components/GoogleButton';
import { useGoogleProblem } from '../lib/googleProblem';
import { Link } from '../components/Link';
import { describeAuthError } from '../lib/passwordErrors';
import { navigate, replacePath } from '../lib/router';

/** Only follow return addresses inside this site. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get('next') ?? '/';
  return /^\/(plan|shared)\/[\w-]+$/.test(next) ? next : '/';
}

export function SignInPage() {
  const { signIn, pending } = useSignInWithUsernamePassword(api.auth);
  return (
    <AuthForm
      title="Sign in"
      button={pending ? 'Signing in…' : 'Sign in'}
      pending={pending}
      submit={signIn}
      autoComplete="current-password"
    >
      <p>
        New to CrowdFlow?{' '}
        <Link className="text-blue-800 underline" to={`/sign-up?next=${encodeURIComponent(nextPath())}`}>
          Create an account
        </Link>
      </p>
    </AuthForm>
  );
}

export function SignUpPage() {
  const { signUp, pending } = useSignUpWithUsernamePassword(api.auth);
  return (
    <AuthForm
      title="Create an account"
      intro="Keep your plans on every device, share them, and edit them with other people."
      button={pending ? 'Creating account…' : 'Create account'}
      pending={pending}
      submit={signUp}
      autoComplete="new-password"
      usernameHint="People you share with can see this. Don’t use your email address or full name."
      passwordHint={`At least ${DEFAULT_MIN_PASSWORD_LENGTH} characters. We can’t reset a forgotten password yet, so save it somewhere safe.`}
    >
      <p>
        Already have an account?{' '}
        <Link className="text-blue-800 underline" to={`/sign-in?next=${encodeURIComponent(nextPath())}`}>
          Sign in
        </Link>
      </p>
    </AuthForm>
  );
}

function AuthForm({ title, intro, button, pending, submit, autoComplete, usernameHint, passwordHint, children }) {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me);
  const googleProblem = useGoogleProblem();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAuthenticated || !me) return;
    // A new account made with Google chooses a username first.
    replacePath(me.needsUsername ? `/account?next=${encodeURIComponent(nextPath())}` : nextPath());
  }, [isAuthenticated, me]);

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    const result = await submit({ username, password });
    if (result.status !== 'complete') setError(describeAuthError(result.userError));
  }

  return (
    <>
      <AppHeader account={false} />
      <main className="mx-auto max-w-md px-4 py-8">
        <button type="button" className="btn" onClick={() => navigate(nextPath())}>
          <span aria-hidden="true">‹</span> Back
        </button>
        <h1 className="mt-6 text-3xl leading-tight font-semibold tracking-tight">{title}</h1>
        {intro && <p className="mt-2 text-neutral-700">{intro}</p>}
        <div className="panel mt-6">
          <GoogleButton />
          {googleProblem && (
            <p role="alert" className="mt-2 text-sm text-red-800">
              {googleProblem}
            </p>
          )}
          <p className="mt-2 text-sm text-neutral-600">
            CrowdFlow keeps only an anonymous number from Google to recognize you, never your name, email or picture.
          </p>
        </div>
        <p className="my-4 flex items-center gap-3 text-sm text-neutral-600" aria-hidden="true">
          <span className="h-px flex-1 bg-neutral-300" />
          or with a username
          <span className="h-px flex-1 bg-neutral-300" />
        </p>
        <form className="panel grid gap-4" onSubmit={onSubmit}>
          <div>
            <label htmlFor="username" className="block text-sm font-medium">
              Username
            </label>
            <input
              id="username"
              name="username"
              className="field mt-1"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              required
              aria-describedby="username-hint"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <p id="username-hint" className="mt-1 text-sm text-neutral-600">
              {usernameHint}
            </p>
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="field mt-1"
              autoComplete={autoComplete}
              required
              aria-describedby="password-hint"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p id="password-hint" className="mt-1 text-sm text-neutral-600">
              {passwordHint}
            </p>
          </div>
          <p role="alert" className="text-sm text-red-800 empty:hidden">
            {error}
          </p>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {button}
          </button>
        </form>
        <div className="mt-4">{children}</div>
      </main>
    </>
  );
}
