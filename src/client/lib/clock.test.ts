import { afterEach, describe, expect, it, vi } from 'vitest';
import { onDateChange, tickClock, useClock } from './clock.ts';
import { useUi } from './ui-store.ts';

afterEach(() => vi.useRealTimers());

describe('clock', () => {
  it('fires once when the local date rolls over and follows "today"', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 1, 23, 59, 50));
    tickClock();
    useUi.getState().selectDay('2026-12-01');
    const cb = vi.fn();
    const off = onDateChange(cb);
    vi.setSystemTime(new Date(2026, 11, 1, 23, 59, 55));
    tickClock();
    expect(cb).not.toHaveBeenCalled();
    vi.setSystemTime(new Date(2026, 11, 2, 0, 0, 5));
    tickClock();
    tickClock();
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith('2026-12-02', '2026-12-01');
    expect(useClock.getState()).toMatchObject({ today: '2026-12-02', nowMin: 0 });
    expect(useUi.getState().selected).toBe('2026-12-02');
    off();
  });
});
