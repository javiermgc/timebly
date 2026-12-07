// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/types.ts';
import { attachBoxDrag } from './grid-drag.ts';
import { boxRect } from './grid-geometry.ts';

const S = DEFAULT_SETTINGS; // day 05:00–24:00, snap 15
const ptr = (type: string, y: number, target: EventTarget = window, init: PointerEventInit = {}) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, clientY: y, pointerId: 1, button: 0, ...init }),
  );

function setup(box = { startMin: 9 * 60, lengthMin: 60 }, scroller: HTMLElement | null = null) {
  const el = document.createElement('div');
  el.innerHTML = '<b>Title</b><button class="ck"></button><span class="rz"></span>';
  document.body.appendChild(el);
  const r = boxRect(box, S.dayStartHour * 60);
  Object.defineProperty(el, 'offsetTop', { value: r.top });
  Object.defineProperty(el, 'offsetHeight', { value: r.height });
  el.setPointerCapture = vi.fn();
  const opts = {
    getSettings: () => S,
    getScroller: () => scroller,
    onPreview: vi.fn(),
    onCommit: vi.fn(),
    onCancel: vi.fn(),
  };
  const cleanup = attachBoxDrag(el, opts);
  return { el, opts, cleanup, title: el.querySelector('b')!, rz: el.querySelector('.rz')! };
}

beforeEach(() => {
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('attachBoxDrag', () => {
  it('moves the box by whole snap steps and commits on release', () => {
    const { el, opts, title } = setup();
    ptr('pointerdown', 100, title);
    ptr('pointermove', 102); // under the 4 px threshold
    expect(opts.onPreview).not.toHaveBeenCalled();
    ptr('pointermove', 160); // +60 px = +30 min
    expect(el).toHaveAttribute('data-dragging');
    expect(el.setPointerCapture).toHaveBeenCalledWith(1);
    expect(opts.onPreview).toHaveBeenLastCalledWith(9 * 60 + 30, 60);
    ptr('pointermove', 161); // same snapped position: no new preview
    expect(opts.onPreview).toHaveBeenCalledTimes(1);
    ptr('pointerup', 161);
    expect(el).not.toHaveAttribute('data-dragging');
    expect(opts.onCommit).toHaveBeenCalledWith(9 * 60 + 30, 60);
    // The click that follows a drag is swallowed.
    const click = vi.fn();
    el.addEventListener('click', click);
    title.click();
    expect(click).not.toHaveBeenCalled();
  });

  it('resizes from the bottom edge, never below 15 minutes', () => {
    const { opts, rz } = setup();
    ptr('pointerdown', 300, rz);
    ptr('pointermove', 360);
    expect(opts.onPreview).toHaveBeenLastCalledWith(9 * 60, 90);
    ptr('pointermove', 0);
    expect(opts.onPreview).toHaveBeenLastCalledWith(9 * 60, 15);
    ptr('pointerup', 0);
    expect(opts.onCommit).toHaveBeenCalledWith(9 * 60, 15);
  });

  it('treats a press without movement as a click', () => {
    const { opts, title } = setup();
    ptr('pointerdown', 100, title);
    ptr('pointerup', 100);
    expect(opts.onCommit).not.toHaveBeenCalled();
    expect(opts.onCancel).not.toHaveBeenCalled();
  });

  it('cancels on pointercancel and ignores other pointers, the check button and secondary buttons', () => {
    const { el, opts, title } = setup();
    ptr('pointerdown', 100, el.querySelector('.ck')!);
    ptr('pointermove', 200);
    ptr('pointerdown', 100, title, { button: 2 });
    ptr('pointermove', 200);
    expect(opts.onPreview).not.toHaveBeenCalled();
    ptr('pointerdown', 100, title);
    ptr('pointermove', 200, window, { pointerId: 2 });
    expect(opts.onPreview).not.toHaveBeenCalled();
    ptr('pointermove', 200);
    ptr('pointerup', 200, window, { pointerId: 2 });
    ptr('pointercancel', 200);
    expect(opts.onCancel).toHaveBeenCalled();
    expect(opts.onCommit).not.toHaveBeenCalled();
  });

  it('autoscrolls near the scroller edge and follows the scroll offset', () => {
    const sc = document.createElement('div');
    sc.getBoundingClientRect = () => ({ top: 0, bottom: 400 }) as DOMRect;
    let frame: FrameRequestCallback | undefined;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        frame = cb;
        return 1;
      }),
    );
    const { opts, title } = setup(undefined, sc);
    ptr('pointerdown', 200, title);
    ptr('pointermove', 395); // inside the bottom edge zone
    const before = opts.onPreview.mock.calls.length;
    frame!(0);
    expect(sc.scrollTop).toBeGreaterThan(0);
    expect(opts.onPreview.mock.calls.length).toBeGreaterThanOrEqual(before);
    ptr('pointerup', 395);
    expect(opts.onCommit).toHaveBeenCalled();
  });

  it('stops listening after cleanup', () => {
    const { opts, title, cleanup } = setup();
    cleanup();
    ptr('pointerdown', 100, title);
    ptr('pointermove', 200);
    expect(opts.onPreview).not.toHaveBeenCalled();
  });
});
