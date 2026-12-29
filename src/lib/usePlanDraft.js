import { useMutation } from 'convex/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../convex/_generated/api';
import { same } from './same';
import { useStable } from './useStable';

const SAVE_DELAY = 500;

/**
 * Edit a plan locally and save shortly after changes stop. Parts without
 * unsaved changes follow the database, so other people's edits appear live.
 */
export function usePlanDraft(workspaceId, plan) {
  const [unsaved, setUnsaved] = useState({});
  const [failed, setFailed] = useState(false);
  const save = useMutation(api.plans.update);
  const latest = useRef({});
  const timer = useRef(null);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const sent = latest.current;
    if (!Object.keys(sent).length) return;
    try {
      await save({ workspaceId, planId: plan._id, ...sent });
      // Keep anything that changed again while this save was on its way.
      const rest = Object.entries(latest.current).filter(([key, value]) => !same(value, sent[key]));
      latest.current = Object.fromEntries(rest);
      setUnsaved(latest.current);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [plan._id, save, workspaceId]);

  const change = useCallback(
    (changes) => {
      latest.current = { ...latest.current, ...changes };
      setUnsaved(latest.current);
      setFailed(false);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (event) => {
      if (!Object.keys(latest.current).length) return;
      flush();
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      flush();
    };
  }, [flush]);

  const settings = useStable(unsaved.settings ?? plan.settings);
  const venue = useStable(unsaved.venue ?? plan.venue);
  const saving = Object.keys(unsaved).length > 0;
  return {
    draft: { name: unsaved.name ?? plan.name, settings, venue },
    change,
    status: failed ? 'error' : saving ? 'saving' : 'saved',
    retry: flush,
  };
}
