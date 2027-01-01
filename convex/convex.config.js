import auth from '@convex-dev/auth/convex.config.js';
import authGoogle from '@convex-dev/auth/components/google/convex.config.js';
import authPassword from '@convex-dev/auth/components/password/convex.config.js';
import authUsername from '@convex-dev/auth/components/username/convex.config.js';
import { defineApp } from 'convex/server';
import { v } from 'convex/values';

const app = defineApp({
  env: {
    // From the Google OAuth client. Set in the Convex dashboard, never in the code.
    AUTH_GOOGLE_CLIENT_ID: v.string(),
    AUTH_GOOGLE_CLIENT_SECRET: v.string(),
  },
});
app.use(auth);
app.use(authPassword);
app.use(authUsername);
// Google sends people back to <deployment>.convex.site/oauth/google/callback.
app.use(authGoogle, {
  httpPrefix: '/oauth/google',
  env: { CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID, CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET },
});

export default app;
