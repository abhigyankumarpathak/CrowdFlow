import { setupGoogle } from '@convex-dev/auth/methods/google/server';
import { setupUsernamePassword } from '@convex-dev/auth/methods/username-password/server';
import { setupConvexAuth } from '@convex-dev/auth/server';
import { components, internal } from './_generated/api';

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

export const { signUpWithUsernamePassword, signInWithUsernamePassword, changePassword } = setupUsernamePassword(auth, {
  component: components.authPassword,
  usernameComponent: components.authUsername,
}).attachUserCallbacks({ createUser: internal.users.createUser });

// Where Google may send people back to: the live site, and this computer while testing.
const SITES = [
  'https://crowdflow-wil6.onrender.com',
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
];

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
  component: components.authGoogle,
  allowedRedirectOrigins: SITES,
}).attachUserCallbacks({ createUser: internal.users.createGoogleUser });
