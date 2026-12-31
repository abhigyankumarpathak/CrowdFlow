import { describe, expect, test } from 'vitest';
import { createHistory, MERGE_MS, mergeKey } from './history';

describe('undo and redo', () => {
  test('undo puts back what a change replaced, and redo applies it again', () => {
    const history = createHistory();
    let plan = { name: 'A', venue: { w: 1 }, settings: { s: 1 } };
    const change = (changes, at) => {
      history.record(plan, changes, at);
      plan = { ...plan, ...changes };
    };
    change({ venue: { w: 2 } }, 0);
    change({ settings: { s: 2 } }, 5000);
    expect(history.canUndo).toBe(true);
    plan = { ...plan, ...history.undo(plan) };
    expect(plan.settings).toEqual({ s: 1 });
    expect(plan.venue).toEqual({ w: 2 });
    plan = { ...plan, ...history.undo(plan) };
    expect(plan.venue).toEqual({ w: 1 });
    expect(history.undo(plan)).toBe(null);
    plan = { ...plan, ...history.redo(plan) };
    expect(plan.venue).toEqual({ w: 2 });
    plan = { ...plan, ...history.redo(plan) };
    expect(plan.settings).toEqual({ s: 2 });
    expect(history.canRedo).toBe(false);
  });

  test('quick changes to the same part are one step; a new change clears redo', () => {
    const history = createHistory();
    let plan = { name: 'A' };
    for (const [name, at] of [['Ab', 0], ['Abc', 200], ['Abcd', 400]]) {
      history.record(plan, { name }, at, 'name');
      plan = { ...plan, name };
    }
    plan = { ...plan, ...history.undo(plan) };
    expect(plan.name).toBe('A');
    history.redo(plan);
    history.undo(plan);
    history.record(plan, { name: 'Z' }, 10 + MERGE_MS * 5, 'name');
    expect(history.canRedo).toBe(false);
  });

  test('a change after an undo starts a new step even if quick', () => {
    const history = createHistory();
    let plan = { name: 'A' };
    history.record(plan, { name: 'B' }, 0, 'name');
    plan = { name: 'B' };
    plan = { ...plan, ...history.undo(plan) };
    history.record(plan, { name: 'C' }, 100, 'name');
    plan = { name: 'C' };
    plan = { ...plan, ...history.undo(plan) };
    expect(plan.name).toBe('A');
  });
});

describe('which edits merge', () => {
  const a = { id: 'a', x: 1, y: 1, w: 2, h: 1 };
  const b = { id: 'b', x: 5, y: 1, w: 1, h: 1 };
  const plan = { name: 'P', venue: { width: 20, height: 10, objects: [a, b] } };
  const venueWith = (objects) => ({ venue: { ...plan.venue, objects } });

  test('typing and moving one object merge; resizing, turning and adding do not', () => {
    expect(mergeKey(plan, { name: 'Q' })).toBe('name');
    expect(mergeKey(plan, venueWith([{ ...a, x: 2 }, b]))).toBe('move:a');
    expect(mergeKey(plan, venueWith([{ ...a, w: 3 }, b]))).toBe(null);
    expect(mergeKey(plan, venueWith([a, b, { id: 'c', x: 0, y: 0, w: 1, h: 1 }]))).toBe(null);
    expect(mergeKey(plan, { settings: {}, venue: plan.venue })).toBe(null);
  });

  test('a resize then a quick turn are two steps', () => {
    const history = createHistory();
    let current = plan;
    for (const [changes, at] of [[venueWith([{ ...a, w: 3 }, b]), 0], [venueWith([{ ...a, w: 1, h: 3 }, b]), 300]]) {
      history.record(current, changes, at, mergeKey(current, changes));
      current = { ...current, ...changes };
    }
    current = { ...current, ...history.undo(current) };
    expect(current.venue.objects[0].w).toBe(3);
  });
});
