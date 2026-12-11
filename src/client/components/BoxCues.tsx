import { useEffect, useRef } from 'react';
import { useClock } from '../lib/clock.ts';
import { crossedCue, cue, unlockAudio } from '../lib/feedback.ts';
import { useDayTasks } from '../lib/hooks.ts';

/** Plays the box start/end cues while the app is open and visible (push notices cover the rest). */
export function BoxCues() {
  const today = useClock((s) => s.today);
  const nowMin = useClock((s) => s.nowMin);
  const tasks = useDayTasks(today);
  const prev = useRef({ today, nowMin });

  useEffect(() => {
    const p = prev.current;
    prev.current = { today, nowMin };
    if (p.today !== today || document.visibilityState !== 'visible') return;
    const c = crossedCue(tasks, p.nowMin, nowMin);
    if (c) cue(c);
    // Only clock ticks should fire cues, not task edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, nowMin]);

  // Audio can only start after a user gesture: keep it warm on each one so timed cues can play.
  useEffect(() => {
    const opts = { capture: true } as const;
    addEventListener('pointerdown', unlockAudio, opts);
    addEventListener('keydown', unlockAudio, opts);
    return () => {
      removeEventListener('pointerdown', unlockAudio, opts);
      removeEventListener('keydown', unlockAudio, opts);
    };
  }, []);

  return null;
}
