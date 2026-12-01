import { create } from 'zustand';
import { localToday, minutesOfDay } from '../../shared/time.ts';
import { useUi } from './ui-store.ts';

interface ClockState {
  today: string;
  nowMin: number;
}

export const useClock = create<ClockState>(() => {
  const d = new Date();
  return { today: localToday(d), nowMin: minutesOfDay(d) };
});

type Listener = (today: string, previous: string) => void;
const listeners = new Set<Listener>();

export const onDateChange = (cb: Listener): (() => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Re-reads the wall clock; fires date-change listeners when the local date rolled over. */
export function tickClock(): void {
  const d = new Date();
  const today = localToday(d);
  const prev = useClock.getState().today;
  useClock.setState({ today, nowMin: minutesOfDay(d) });
  if (today !== prev) {
    const ui = useUi.getState();
    if (ui.selected === prev) ui.selectDay(today);
    for (const l of listeners) l(today, prev);
  }
}

export function startClock(intervalMs = 15_000): () => void {
  tickClock();
  const id = setInterval(tickClock, intervalMs);
  const onVis = () => tickClock();
  globalThis.document?.addEventListener('visibilitychange', onVis);
  return () => {
    clearInterval(id);
    globalThis.document?.removeEventListener('visibilitychange', onVis);
  };
}
