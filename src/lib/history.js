/** Changes with the same merge key within this long count as one step to undo, such as typing a name. */
export const MERGE_MS = 1000;
const LIMIT = 100;

/**
 * Undo and redo for a plan, as plain data so it can be tested. Each step
 * holds the values of the parts a change replaced (name, settings or venue),
 * so undoing puts back exactly those parts.
 */
export function createHistory() {
  let past = [];
  let future = [];
  let last = { keys: null, at: -Infinity };

  const take = (current, keys) => Object.fromEntries(keys.map((k) => [k, current[k]]));

  return {
    /**
     * Remember what `changes` will replace in `current`, before applying them.
     * Changes with the same `merge` key in quick succession are one step;
     * leave it out for a change that should always be its own step.
     */
    record(current, changes, at = Date.now(), merge = null) {
      const keys = Object.keys(changes).sort();
      const signature = merge === null ? null : `${keys.join()}|${merge}`;
      if (!(signature !== null && signature === last.keys && at - last.at < MERGE_MS && past.length)) {
        past.push(take(current, keys));
        if (past.length > LIMIT) past = past.slice(-LIMIT);
      }
      last = { keys: signature, at };
      future = [];
    },
    /** The changes that undo the last step, or null. */
    undo(current) {
      const step = past.pop();
      if (!step) return null;
      future.push(take(current, Object.keys(step)));
      last = { keys: null, at: -Infinity };
      return step;
    },
    redo(current) {
      const step = future.pop();
      if (!step) return null;
      past.push(take(current, Object.keys(step)));
      last = { keys: null, at: -Infinity };
      return step;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
  };
}

/**
 * Which edits are one step when they come quickly: typing in the same part
 * of the plan, or moving the same object again (arrow keys). Anything else
 * (adding, deleting, resizing, turning) is always its own step.
 */
export function mergeKey(current, changes) {
  const keys = Object.keys(changes);
  if (keys.length !== 1) return null;
  if (keys[0] === 'name' || keys[0] === 'settings') return keys[0];
  if (keys[0] !== 'venue') return null;
  const before = current.venue;
  const after = changes.venue;
  if (!before || before.width !== after.width || before.height !== after.height) return null;
  if (before.objects.length !== after.objects.length) return null;
  const changed = after.objects.filter((o, i) => o !== before.objects[i]);
  if (changed.length !== 1) return null;
  const old = before.objects.find((o) => o.id === changed[0].id);
  const moved = old && old.w === changed[0].w && old.h === changed[0].h;
  return moved ? `move:${changed[0].id}` : null;
}
