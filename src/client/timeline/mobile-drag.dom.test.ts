// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Task } from '../../shared/types.ts';
import { attachLongPress } from './mobile-drag.ts';

const task = (id: string, startMin: number, lengthMin = 60): Task =>
  ({
    id,
    title: id,
    date: '2026-12-04',
    startMin,
    lengthMin,
    color: 'coral',
    done: false,
    top: false,
  }) as Task;

const rect = (top: number, bottom: number) => () => ({ top, bottom, height: bottom - top }) as DOMRect;
const ptr = (type: string, x: number, y: number, target: EventTarget = window, button = 0) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button }),
  );

/** Timeline: 09:00–10:00 row at 0–100 px, free gap 10:00–12:00 at 100–300 px, 12:00–13:00 row at 300–400 px. */
function setup() {
  document.body.innerHTML = `
    <div class="tl">
      <div class="row" data-s="540" data-e="600"><span class="tm"></span><small></small><button class="ck"></button></div>
      <div class="gap" data-s="600" data-e="720"><span class="tm"></span>
        <i class="sl2" data-m="630"></i><i class="sl2" data-m="660"></i>
      </div>
      <div class="row" data-s="720" data-e="780"><span class="tm"></span><small></small></div>
    </div>`;
  const tl = document.querySelector<HTMLElement>('.tl')!;
  const [row, gap, other] = [...tl.children] as HTMLElement[];
  tl.getBoundingClientRect = rect(0, 400);
  row!.getBoundingClientRect = rect(0, 100);
  gap!.getBoundingClientRect = rect(100, 300);
  gap!.querySelector<HTMLElement>('.tm')!.getBoundingClientRect = rect(110, 130);
  const [s1, s2] = gap!.querySelectorAll<HTMLElement>('.sl2');
  s1!.getBoundingClientRect = rect(160, 180);
  s2!.getBoundingClientRect = rect(220, 240);
  other!.getBoundingClientRect = rect(300, 400);
  const tasks = [task('a', 540), task('b', 720)];
  const opts = {
    getTask: () => tasks[0]!,
    getTasks: () => tasks,
    getSettings: () => DEFAULT_SETTINGS,
    onStart: vi.fn(),
    onDrop: vi.fn(),
  };
  const cleanup = attachLongPress(row!, opts);
  return { tl, row: row!, opts, cleanup };
}

let frames: FrameRequestCallback[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('scrollBy', vi.fn());
  Object.defineProperty(navigator, 'vibrate', { value: vi.fn(), configurable: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('attachLongPress', () => {
  it('drags a row after a long press and drops it on a free slot', () => {
    const { tl, row, opts } = setup();
    ptr('pointerdown', 10, 50, row);
    expect(row).toHaveClass('press');
    vi.advanceTimersByTime(460);
    expect(opts.onStart).toHaveBeenCalled();
    const fly = tl.querySelector<HTMLElement>('.fly')!;
    expect(fly).not.toBeNull();
    // Grabbed at 50 px inside the row; pointer at 220 → row top at 170 → the 10:30 slot (y 170).
    ptr('pointermove', 10, 220);
    expect(fly.querySelector('.tm')!.textContent).toBe('10:30');
    expect(fly).not.toHaveClass('bad');
    frames.shift()?.(0); // one animation frame while the gaps open
    ptr('pointerup', 10, 220);
    expect(tl.querySelector('.fly')).toBeNull();
    expect(opts.onDrop).toHaveBeenCalledWith(630, undefined, expect.any(Number));
  });

  it('flags a drop that would overlap another box', () => {
    const { tl, row, opts } = setup();
    ptr('pointerdown', 10, 50, row);
    vi.advanceTimersByTime(460);
    ptr('pointermove', 10, 380);
    expect(tl.querySelector('.fly')).toHaveClass('bad');
    ptr('pointerup', 10, 380);
    expect(opts.onDrop.mock.calls[0]![1]).toMatchObject({ id: 'b' });
  });

  it('cancels the press when the finger moves before the delay', () => {
    const { row, opts } = setup();
    ptr('pointerdown', 10, 50, row);
    ptr('pointermove', 10, 70);
    expect(row).not.toHaveClass('press');
    vi.advanceTimersByTime(500);
    ptr('pointerup', 10, 70);
    expect(opts.onStart).not.toHaveBeenCalled();
    expect(opts.onDrop).not.toHaveBeenCalled();
  });

  it('ignores the check button and secondary buttons, and blocks the context menu', () => {
    const { row, opts } = setup();
    ptr('pointerdown', 10, 50, row.querySelector('.ck')!);
    ptr('pointerdown', 10, 50, row, 2);
    vi.advanceTimersByTime(500);
    expect(opts.onStart).not.toHaveBeenCalled();
    const menu = new Event('contextmenu', { cancelable: true });
    row.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it('cleans up a drag in progress', () => {
    const { tl, row, opts, cleanup } = setup();
    ptr('pointerdown', 10, 50, row);
    vi.advanceTimersByTime(460);
    cleanup();
    expect(tl.querySelector('.fly')).toBeNull();
    ptr('pointerup', 10, 50);
    expect(opts.onDrop).not.toHaveBeenCalled();
  });
});
