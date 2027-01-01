import { useOauth } from '@convex-dev/auth/methods/google/react';

const FLOW_ERRORS = {
  ACCESS_DENIED: 'Google sign-in was cancelled.',
  EXPIRED: 'Google sign-in took too long. Try again.',
  INVALID_FLOW: 'Google sign-in couldn’t finish here. Try again.',
  OTHER_ERROR: 'Google sign-in didn’t work. Check your connection and try again.',
};

/** The message for a Google sign-in that failed after coming back from Google, or null. */
export function useGoogleProblem() {
  const { flowError } = useOauth();
  return flowError ? (FLOW_ERRORS[flowError.error] ?? FLOW_ERRORS.OTHER_ERROR) : null;
}
