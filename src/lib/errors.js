/** The message our server functions wrote for people, or a general one. */
export const messageOf = (error, fallback = 'Something went wrong. Check your connection and try again.') =>
  typeof error?.data === 'string' ? error.data : fallback;
