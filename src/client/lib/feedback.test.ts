// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  canVibrate,
  createFeedback,
  crossedCue,
  SOUNDS,
  useFeedbackPrefs,
  VIBRATIONS,
  type Cue,
} from './feedback.ts';

/** Minimal Web Audio stand-in that records every oscillator it starts. */
function fakeAudio(state: AudioContextState = 'running') {
  const started: { type: string; freq: number }[] = [];
  const resume = vi.fn(() => Promise.resolve());
  class Ctx {
    state = state;
    currentTime = 0;
    destination = {};
    resume = resume;
    createGain() {
      const node = {
        gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: (n: unknown) => n,
      };
      return node;
    }
    createOscillator() {
      const osc = {
        type: '',
        freq: 0,
        frequency: {
          setValueAtTime: (f: number) => (osc.freq = f),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: (n: unknown) => n,
        start: () => started.push({ type: osc.type, freq: osc.freq }),
        stop: vi.fn(),
      };
      return osc;
    }
  }
  return { AudioContext: Ctx as unknown as new () => AudioContext, started, resume };
}

const prefs = (sound: boolean, vibration: boolean) => () => ({ sound, vibration });

describe('feedback cues', () => {
  it('plays the cue tones and vibration pattern when both are on', () => {
    const audio = fakeAudio();
    const vibrate = vi.fn(() => true);
    const fb = createFeedback({ AudioContext: audio.AudioContext, vibrate }, prefs(true, true));
    fb.cue('error');
    expect(audio.started.map((s) => s.freq)).toEqual(SOUNDS.error.map((t) => t.from));
    expect(vibrate).toHaveBeenCalledWith([20, 60, 20]);
  });

  it('gives every cue its own short tone and a short vibration', () => {
    const cues = Object.keys(SOUNDS) as Cue[];
    const sigs = cues.map((c) => JSON.stringify(SOUNDS[c]));
    expect(new Set(sigs).size).toBe(cues.length);
    for (const c of cues) {
      const end = Math.max(...SOUNDS[c].map((t) => (t.at ?? 0) + t.ms));
      expect(end).toBeLessThanOrEqual(200);
      const v = VIBRATIONS[c];
      for (const ms of Array.isArray(v) ? v.filter((_, i) => i % 2 === 0) : [v]) {
        expect(ms).toBeGreaterThanOrEqual(10);
        expect(ms).toBeLessThanOrEqual(30);
      }
    }
  });

  it('respects each preference separately', () => {
    const audio = fakeAudio();
    const vibrate = vi.fn(() => true);
    createFeedback({ AudioContext: audio.AudioContext, vibrate }, prefs(false, true)).cue('taskDone');
    expect(audio.started).toHaveLength(0);
    expect(vibrate).toHaveBeenCalledWith(20);
    vibrate.mockClear();
    createFeedback({ AudioContext: audio.AudioContext, vibrate }, prefs(true, false)).cue('taskDone');
    expect(audio.started).toHaveLength(2);
    expect(vibrate).not.toHaveBeenCalled();
    audio.started.length = 0;
    createFeedback({ AudioContext: audio.AudioContext, vibrate }, prefs(false, false)).cue('drop');
    expect(audio.started).toHaveLength(0);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('stays silent until audio is allowed, and resumes it on unlock', () => {
    const audio = fakeAudio('suspended');
    const fb = createFeedback({ AudioContext: audio.AudioContext }, prefs(true, true));
    fb.cue('boxStart');
    expect(audio.started).toHaveLength(0);
    fb.unlock();
    expect(audio.resume).toHaveBeenCalled();
  });

  it('never throws without Web Audio or vibration, or when they fail', () => {
    expect(() => createFeedback({}, prefs(true, true)).cue('boxDone')).not.toThrow();
    expect(canVibrate({})).toBe(false);
    expect(canVibrate({ vibrate: () => true })).toBe(true);
    const Broken = class {
      constructor() {
        throw new Error('no audio');
      }
    } as unknown as new () => AudioContext;
    const vibrate = vi.fn(() => {
      throw new Error('blocked');
    });
    const fb = createFeedback({ AudioContext: Broken, vibrate }, prefs(true, true));
    expect(() => fb.cue('drop')).not.toThrow();
    expect(() => fb.unlock()).not.toThrow();
  });
});

describe('feedback preferences', () => {
  it('default to on and persist on this device', () => {
    expect(useFeedbackPrefs.getState()).toMatchObject({ sound: true, vibration: true });
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    useFeedbackPrefs.getState().set({ vibration: false });
    expect(useFeedbackPrefs.getState()).toMatchObject({ sound: true, vibration: false });
    expect(setItem).toHaveBeenCalledWith('timebly.feedback', '{"sound":true,"vibration":false}');
    useFeedbackPrefs.getState().set({ vibration: true });
  });
});

describe('crossedCue', () => {
  const boxes = [
    { startMin: 600, lengthMin: 60, done: false },
    { startMin: 720, lengthMin: 30, done: false },
    { startMin: 800, lengthMin: 30, done: true },
    { startMin: null, lengthMin: 30, done: false },
  ];
  it('fires when the clock crosses a start or an end', () => {
    expect(crossedCue(boxes, 599, 600)).toBe('boxStart');
    expect(crossedCue(boxes, 659, 660)).toBe('boxEnd');
    expect(crossedCue(boxes, 600, 601)).toBeNull();
  });
  it('prefers the start when one box ends as the next begins', () => {
    expect(crossedCue([...boxes, { startMin: 660, lengthMin: 30, done: false }], 659, 660)).toBe('boxStart');
  });
  it('ignores done boxes, stale gaps and backwards clocks', () => {
    expect(crossedCue(boxes, 799, 800)).toBeNull();
    expect(crossedCue(boxes, 500, 610)).toBeNull();
    expect(crossedCue(boxes, 601, 599)).toBeNull();
  });
});
