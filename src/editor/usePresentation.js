import { useCallback, useEffect, useRef, useState } from 'react';

/** Seconds without moving the pointer or pressing a key before the controls fade while playing. */
const IDLE_MS = 2500;

const typing = (target) => target instanceof Element && target.closest('button, input, select, textarea, a, [role="slider"]');

/**
 * Presentation mode: the view fills the screen, with play controls that fade
 * away while the event plays and come back when the pointer moves or a key is
 * pressed. Uses the browser's full screen where it can; where it can't (such as
 * on an iPhone), the view still covers the page.
 *
 * Escape leaves. Space plays and pauses, unless a button or field has focus.
 * `stage` is the element that fills the screen; `back` gets focus on leaving.
 */
export function usePresentation({ stage, back, playing, onTogglePlay }) {
  const [presenting, setPresenting] = useState(false);
  const [idle, setIdle] = useState(false);
  const timer = useRef(null);
  const toggle = useRef(onTogglePlay);
  useEffect(() => {
    toggle.current = onTogglePlay;
  });

  const start = useCallback(() => {
    setPresenting(true);
    setIdle(false);
    const element = stage.current;
    // Must be asked for while handling the click.
    if (element?.requestFullscreen && !document.fullscreenElement) element.requestFullscreen().catch(() => {});
  }, [stage]);

  const stop = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setPresenting(false);
    setIdle(false);
  }, []);

  // While presenting: keys, leaving full screen with the browser's own Escape, and fading the controls.
  useEffect(() => {
    if (!presenting) return undefined;
    const element = stage.current;
    const returnTo = back.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element?.focus({ preventScroll: true });

    const wake = () => {
      setIdle(false);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        // Keyboard users keep the controls while one of them has focus.
        if (!element?.querySelector('[data-present-controls]')?.contains(document.activeElement)) setIdle(true);
      }, IDLE_MS);
    };
    const onKey = (event) => {
      wake();
      if (event.key === 'Escape') {
        event.preventDefault();
        stop();
      } else if (event.key === ' ' && !typing(event.target)) {
        event.preventDefault();
        toggle.current?.();
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) stop();
    };
    wake();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.body.style.overflow = overflow;
      returnTo?.focus({ preventScroll: true });
    };
  }, [presenting, stage, back, stop]);

  // Controls fade only while the event plays; paused, they always show.
  return { presenting, start, stop, controlsHidden: presenting && idle && playing };
}
