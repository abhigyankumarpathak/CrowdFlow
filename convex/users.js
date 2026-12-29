import { v } from 'convex/values';
import { internalMutation, query } from './_generated/server';
import { currentUserId, usernameOf } from './access';

/** Called once for each new account. The auth components keep the username and password. */
export const createUser = internalMutation({
  args: { method: v.object({ name: v.literal('usernamePassword'), profile: v.object({}) }) },
  returns: v.id('users'),
  handler: (ctx) => ctx.db.insert('users', {}),
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await currentUserId(ctx);
    return userId && { username: await usernameOf(ctx, userId) };
  },
});
