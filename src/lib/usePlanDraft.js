import { useMutation } from 'convex/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../convex/_generated/api';

const SAVE_DELAY = 500;

/** Edit a plan locally and save changes shortly after they stop. */
export function usePlanDraft(workspaceId, plan) {
  const [draft, setDraft] = useState({ name: plan.name, settings: plan.settings, venue: plan.venue });
  const [status, setStatus] = useState('saved');
  const save = useMutation(api.plans.update);
  const pending = useRef(null);
  const timer = useRef(null);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const changes = pending.current;
    if (!changes) return;
    pending.current = null;
    try {
      await save({ workspaceId, planId: plan._id, ...changes });
      if (!pending.current) setStatus('saved');
    } catch {
      // Keep the unsaved work so the next edit or retry sends it again.
      pending.current = { ...changes, ...pending.current };
      setStatus('error');
    }
  }, [plan._id, save, workspaceId]);

  const change = useCallback(
    (changes) => {
      setDraft((current) => ({ ...current, ...changes }));
      pending.current = { ...pending.current, ...changes };
      setStatus('saving');
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (event) => {
      if (!pending.current) return;
      flush();
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      flush();
    };
  }, [flush]);

  return { draft, change, status, retry: flush };
}
