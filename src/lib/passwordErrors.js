/** Plain-language messages for the errors the sign-in methods return. */
export function describeAuthError(error, passwordLabel = 'Your password') {
  switch (error.error) {
    case 'USERNAME_TAKEN':
      return 'That username is already taken.';
    case 'USERNAME_TOO_SHORT':
      return 'Enter a username.';
    case 'USERNAME_TOO_LONG':
      return `Your username can have up to ${error.maximumLength} characters.`;
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE':
      return 'Your username can’t start or end with a space.';
    case 'USERNAME_HAS_INVALID_CHARACTERS':
      return 'Your username has characters that can’t be used.';
    case 'PASSWORD_TOO_SHORT':
      return `${passwordLabel} must have at least ${error.minimumLength} characters.`;
    case 'PASSWORD_TOO_LONG':
      return `${passwordLabel} can have up to ${error.maximumLength} characters.`;
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE':
      return `${passwordLabel} can’t start or end with a space.`;
    case 'PASSWORD_TOO_COMMON':
      return `${passwordLabel} is too easy to guess. Choose a different one.`;
    case 'USER_NOT_FOUND':
    case 'INVALID_CREDENTIALS':
      return 'The username or password is incorrect.';
    case 'RATE_LIMITED':
      return `Too many tries. Wait ${Math.ceil(error.retryAfterMs / 1000)} seconds and try again.`;
    case 'NOT_LOGGED_IN':
      return 'You’ve been signed out. Sign in again.';
    default:
      return 'Something went wrong. Check your connection and try again.';
  }
}
