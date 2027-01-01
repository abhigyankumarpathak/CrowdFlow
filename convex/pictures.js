import Anthropic from '@anthropic-ai/sdk';
import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import { action, internalMutation, query } from './_generated/server';
import { currentUserId } from './access';
import { checkWorkspaceId } from './checks';
import {
  PICTURE_LIMITS,
  PICTURE_MODELS,
  PICTURE_PROMPT,
  PICTURE_SCHEMA,
  costCents,
  dayAndMonth,
  fileFromReply,
  pictureRequest,
  stopProblem,
} from '../src/lib/pictureRead.js';
import { VENUE_FILE } from '../src/lib/venueFile.js';

/*
 * Reading a venue picture with Claude. The picture is sent to Anthropic for
 * this one reading and never stored here: only a count per person per day and
 * the month's spending are kept, so a shared link can't run up the bill.
 */

const NOT_SET_UP = 'Reading pictures isn’t set up on this copy of CrowdFlow. Use your own AI chat instead.';
const keySet = () => Boolean(process.env.ANTHROPIC_API_KEY);

async function who(ctx, workspaceId) {
  checkWorkspaceId(workspaceId);
  const userId = await currentUserId(ctx);
  return userId ? `user:${userId}` : `browser:${workspaceId}`;
}

const countFor = (ctx, whom, day) =>
  ctx.db
    .query('pictureReads')
    .withIndex('by_who_day', (q) => q.eq('who', whom).eq('day', day))
    .unique();

const spendFor = (ctx, month) =>
  ctx.db
    .query('aiSpend')
    .withIndex('by_month', (q) => q.eq('month', month))
    .unique();

/** Whether reading a picture is possible right now, and how many readings are left today. */
export const status = query({
  args: { workspaceId: v.string(), day: v.string() },
  handler: async (ctx, { workspaceId, day }) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new ConvexError('Invalid day.');
    const perDay = PICTURE_LIMITS.perDay;
    if (!keySet()) return { ready: false, reason: NOT_SET_UP, left: 0, perDay };
    const [mine, all, spend] = await Promise.all([
      countFor(ctx, await who(ctx, workspaceId), day),
      countFor(ctx, 'all', day),
      spendFor(ctx, day.slice(0, 7)),
    ]);
    if ((spend?.cents ?? 0) >= PICTURE_LIMITS.monthCents || (all?.count ?? 0) >= PICTURE_LIMITS.allPerDay) {
      return { ready: false, reason: 'Reading pictures has reached its limit for now. Use your own AI chat instead.', left: 0, perDay };
    }
    return { ready: true, reason: null, left: Math.max(0, perDay - (mine?.count ?? 0)), perDay };
  },
});

/** Take one reading from today's allowance, or refuse with the reason. */
export const claim = internalMutation({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const whom = await who(ctx, workspaceId);
    const { day, month } = dayAndMonth(new Date());
    const spend = await spendFor(ctx, month);
    if ((spend?.cents ?? 0) >= PICTURE_LIMITS.monthCents) {
      throw new ConvexError('Reading pictures has reached this month’s limit. Use your own AI chat instead.');
    }
    const [mine, all] = await Promise.all([countFor(ctx, whom, day), countFor(ctx, 'all', day)]);
    if ((all?.count ?? 0) >= PICTURE_LIMITS.allPerDay) {
      throw new ConvexError('Reading pictures has reached today’s limit for everyone. Try tomorrow, or use your own AI chat.');
    }
    if ((mine?.count ?? 0) >= PICTURE_LIMITS.perDay) {
      throw new ConvexError(`You’ve read ${PICTURE_LIMITS.perDay} pictures today, the most for one day. Try tomorrow, or use your own AI chat.`);
    }
    for (const [row, key] of [
      [mine, whom],
      [all, 'all'],
    ]) {
      if (row) await ctx.db.patch('pictureReads', row._id, { count: row.count + 1 });
      else await ctx.db.insert('pictureReads', { who: key, day, count: 1 });
    }
    return { who: whom, day, month };
  },
});

/** Give a reading back when it failed before the AI could answer. */
export const refund = internalMutation({
  args: { who: v.string(), day: v.string() },
  handler: async (ctx, { who: whom, day }) => {
    for (const key of [whom, 'all']) {
      const row = await countFor(ctx, key, day);
      if (row && row.count > 0) await ctx.db.patch('pictureReads', row._id, { count: row.count - 1 });
    }
  },
});

/** Add what a reading cost to the month's spending. */
export const spent = internalMutation({
  args: { month: v.string(), cents: v.number() },
  handler: async (ctx, { month, cents }) => {
    if (!Number.isFinite(cents) || cents < 0) return;
    const row = await spendFor(ctx, month);
    if (row) await ctx.db.patch('aiSpend', row._id, { cents: row.cents + cents });
    else await ctx.db.insert('aiSpend', { month, cents });
  },
});

/**
 * Read a venue picture. Returns `{ ok: true, text, model }` with venue file
 * text for the browser to check and preview, or `{ ok: false, problem }`.
 */
export const read = action({
  args: {
    workspaceId: v.string(),
    image: v.string(),
    mediaType: v.union(v.literal('image/jpeg'), v.literal('image/png'), v.literal('image/webp')),
    width: v.optional(v.number()),
    careful: v.boolean(),
  },
  handler: async (ctx, { workspaceId, image, mediaType, width, careful }) => {
    if (!keySet()) throw new ConvexError(NOT_SET_UP);
    if (image.length > PICTURE_LIMITS.maxChars || !/^[A-Za-z0-9+/]+=*$/.test(image)) {
      throw new ConvexError('That picture is too large or isn’t a picture. Choose a JPG or PNG.');
    }
    const [minSize, maxSize] = VENUE_FILE.size;
    if (width !== undefined && !(Number.isFinite(width) && width >= minSize && width <= maxSize)) {
      throw new ConvexError(`The real width must be from ${minSize} to ${maxSize} meters.`);
    }

    let ticket;
    try {
      ticket = await ctx.runMutation(internal.pictures.claim, { workspaceId });
    } catch (error) {
      // Over a limit: say so plainly, as an answer rather than an error.
      if (error instanceof ConvexError) return { ok: false, problem: error.data };
      throw error;
    }
    const { model, effort } = careful ? PICTURE_MODELS.careful : PICTURE_MODELS.standard;
    const client = new Anthropic();
    let response;
    try {
      response = await client.beta.messages.create({
        model,
        max_tokens: PICTURE_LIMITS.maxTokens,
        // If a safety check declines, the API retries on the model Anthropic recommends.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort, format: { type: 'json_schema', schema: PICTURE_SCHEMA } },
        system: PICTURE_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
              { type: 'text', text: pictureRequest({ width }) },
            ],
          },
        ],
      });
    } catch (error) {
      // Logged for the owner to see in the Convex dashboard. The picture is never logged.
      console.error('Picture reading failed:', error?.status ?? '', error?.error?.error?.type ?? '', error?.message ?? error);
      await ctx.runMutation(internal.pictures.refund, { who: ticket.who, day: ticket.day });
      return { ok: false, problem: apiProblem(error) };
    }

    await ctx.runMutation(internal.pictures.spent, { month: ticket.month, cents: costCents(response.model, response.usage) });
    if (response.stop_reason !== 'end_turn') return { ok: false, problem: stopProblem(response.stop_reason) };
    const text = response.content.filter((block) => block.type === 'text').at(-1)?.text;
    let reply;
    try {
      reply = JSON.parse(text ?? '');
    } catch {
      return { ok: false, problem: stopProblem('schema_enforcement_failed') };
    }
    const result = fileFromReply(reply);
    return result.ok ? { ok: true, text: result.text, model: response.model } : result;
  },
});

/** A failed call, in plain words. Never passes on the API's own message, which can name internals. */
function apiProblem(error) {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return 'Reading pictures isn’t working on this copy of CrowdFlow right now. Use your own AI chat instead.';
  }
  if (error instanceof Anthropic.RateLimitError) return 'The AI is busy. Wait a minute and try again.';
  if (error instanceof Anthropic.BadRequestError) {
    return 'The AI couldn’t take this picture. Try a JPG or PNG under 5 MB, or use your own AI chat.';
  }
  if (error instanceof Anthropic.APIError) return 'The AI didn’t answer. Try again in a minute.';
  return 'The AI couldn’t be reached. Check your connection and try again.';
}
