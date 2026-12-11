// Subtle sound and vibration cues for key interactions (synthesised with Web Audio, no audio files).
import { create } from 'zustand';

export type Cue = 'taskDone' | 'boxStart' | 'boxEnd' | 'boxDone' | 'drop' | 'error';

/** One short tone: start and end frequency (Hz), length (ms) and delay from the cue (ms). */
interface Tone {
  from: number;
  to: number;
  ms: number;
  at?: number;
}

export const SOUNDS: Record<Cue, Tone[]> = {
  taskDone: [
    { from: 660, to: 660, ms: 70 },
    { from: 990, to: 990, ms: 90, at: 70 },
  ],
  boxDone: [
    { from: 523, to: 523, ms: 60 },
    { from: 659, to: 659, ms: 60, at: 60 },
    { from: 784, to: 784, ms: 70, at: 120 },
  ],
  boxStart: [{ from: 440, to: 880, ms: 160 }],
  boxEnd: [{ from: 880, to: 440, ms: 160 }],
  drop: [{ from: 320, to: 220, ms: 60 }],
  error: [
    { from: 220, to: 220, ms: 70 },
    { from: 185, to: 185, ms: 90, at: 90 },
  ],
};

export const VIBRATIONS: Record<Cue, number | number[]> = {
  taskDone: 20,
  boxDone: 30,
  boxStart: 25,
  boxEnd: 25,
  drop: 10,
  error: [20, 60, 20],
};

const GAIN = 0.06;

export interface FeedbackPrefs {
  sound: boolean;
  vibration: boolean;
}

const KEY = 'timebly.feedback';
const readPrefs = (): FeedbackPrefs => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FeedbackPrefs>;
    return { sound: raw.sound !== false, vibration: raw.vibration !== false };
  } catch {
    return { sound: true, vibration: true };
  }
};

/** Per-device preferences (not synced: vibration on the phone, maybe not on the desktop). */
export const useFeedbackPrefs = create<FeedbackPrefs & { set: (p: Partial<FeedbackPrefs>) => void }>(
  (set, get) => ({
    ...(typeof localStorage === 'undefined' ? { sound: true, vibration: true } : readPrefs()),
    set: (p) => {
      set(p);
      const { sound, vibration } = get();
      try {
        localStorage.setItem(KEY, JSON.stringify({ sound, vibration }));
      } catch {
        /* storage unavailable */
      }
    },
  }),
);

type AudioCtor = new () => AudioContext;

export interface FeedbackEnv {
  AudioContext?: AudioCtor;
  vibrate?: (pattern: number | number[]) => boolean;
}

const browserEnv = (): FeedbackEnv => {
  const g = globalThis as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  const nav = globalThis.navigator as Navigator | undefined;
  return {
    AudioContext: g.AudioContext ?? g.webkitAudioContext,
    vibrate: typeof nav?.vibrate === 'function' ? (p) => nav.vibrate(p) : undefined,
  };
};

/** Whether this device can vibrate at all (iOS Safari can't). */
export const canVibrate = (env: FeedbackEnv = browserEnv()): boolean => env.vibrate != null;

/** Builds the cue player; `env` is injectable for tests. */
export function createFeedback(
  env: FeedbackEnv = browserEnv(),
  prefs: () => FeedbackPrefs = () => useFeedbackPrefs.getState(),
) {
  let ctx: AudioContext | null = null;
  const audio = (): AudioContext | null => {
    if (!env.AudioContext) return null;
    try {
      ctx ??= new env.AudioContext();
    } catch {
      return null;
    }
    // Browsers keep the context suspended until a user gesture; resuming before that just fails quietly.
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  };

  const play = (tones: Tone[]) => {
    const ac = audio();
    if (!ac || ac.state !== 'running') return;
    for (const t of tones) {
      const start = ac.currentTime + (t.at ?? 0) / 1000;
      const end = start + t.ms / 1000;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.from, start);
      if (t.to !== t.from) osc.frequency.exponentialRampToValueAtTime(t.to, end);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(GAIN, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(ac.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  };

  return {
    /** Fires a cue according to the current preferences; never throws. */
    cue(c: Cue): void {
      const p = prefs();
      try {
        if (p.sound) play(SOUNDS[c]);
      } catch {
        /* audio unavailable */
      }
      try {
        if (p.vibration) env.vibrate?.(VIBRATIONS[c]);
      } catch {
        /* vibration unavailable */
      }
    },
    /** Creates/resumes the audio context inside a user gesture so later cues (e.g. box start) can play. */
    unlock(): void {
      if (prefs().sound) audio();
    },
  };
}

const player = createFeedback();
export const cue = (c: Cue): void => player.cue(c);
export const unlockAudio = (): void => player.unlock();

/** The box cue crossed between two clock readings (minutes of the day): a start wins over an end. */
export function crossedCue(
  boxes: { startMin: number | null; lengthMin: number; done: boolean }[],
  prevMin: number,
  nowMin: number,
): 'boxStart' | 'boxEnd' | null {
  // A long gap (app hidden, device asleep) would replay stale cues: skip it.
  if (nowMin <= prevMin || nowMin - prevMin > 2) return null;
  const crossed = (m: number) => m > prevMin && m <= nowMin;
  let end = false;
  for (const b of boxes) {
    if (b.startMin == null || b.done) continue;
    if (crossed(b.startMin)) return 'boxStart';
    if (crossed(b.startMin + b.lengthMin)) end = true;
  }
  return end ? 'boxEnd' : null;
}
