/**
 * Lightweight Web Audio synthesizer for Kurioz micro-interaction sound effects.
 * - Zero external licensed files (100% synthesized on the fly)
 * - Low master volume (~40%)
 * - Default ON, user toggle persisted in localStorage
 * - Sets navigator.audioSession.type = 'ambient' on iOS Safari so silent switch is respected
 * - AudioContext is created/resumed strictly AFTER the first user interaction
 * - NEVER called for scroll, swipe, or ordinary taps
 */

const SOUND_PREF_KEY = 'kurioz_sound_enabled_v1';
const MASTER_VOLUME = 0.4;

let audioCtx: AudioContext | null = null;
let unlocked = false;
let listenersBound = false;
const subscribers = new Set<(enabled: boolean) => void>();

function readStoredSoundEnabled(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true; // default ON
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

let soundEnabledCache: boolean = readStoredSoundEnabled();

export function isSoundEnabled(): boolean {
  return soundEnabledCache;
}

export function setSoundEnabled(enabled: boolean): void {
  soundEnabledCache = Boolean(enabled);
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, soundEnabledCache ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  subscribers.forEach((cb) => cb(soundEnabledCache));
}

export function subscribeSoundEnabled(cb: (enabled: boolean) => void): () => void {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

function configureIosAudioSession(): void {
  try {
    const nav = navigator as Navigator & { audioSession?: { type?: string } };
    if (nav && nav.audioSession && typeof nav.audioSession === 'object') {
      nav.audioSession.type = 'ambient';
    }
  } catch {
    // ignore unsupported browsers
  }
}

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !unlocked) return null;
  try {
    configureIosAudioSession();
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function unlockAudioOnFirstGesture(): void {
  unlocked = true;
  ensureAudioContext();
}

export function initSoundUnlock(): () => void {
  if (typeof window === 'undefined' || listenersBound) {
    return () => {};
  }
  listenersBound = true;
  const onFirstInteraction = () => {
    unlockAudioOnFirstGesture();
    window.removeEventListener('pointerdown', onFirstInteraction);
    window.removeEventListener('touchend', onFirstInteraction);
    window.removeEventListener('keydown', onFirstInteraction);
  };
  window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
  window.addEventListener('touchend', onFirstInteraction, { passive: true });
  window.addEventListener('keydown', onFirstInteraction, { passive: true });

  return () => {
    window.removeEventListener('pointerdown', onFirstInteraction);
    window.removeEventListener('touchend', onFirstInteraction);
    window.removeEventListener('keydown', onFirstInteraction);
    listenersBound = false;
  };
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    type?: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    gain: number;
  }
): void {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.startFreq, opts.startTime);
  if (opts.endFreq && opts.endFreq !== opts.startFreq) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, opts.startTime + opts.duration);
  }

  const peak = Math.max(0.0001, opts.gain * MASTER_VOLUME);
  amp.gain.setValueAtTime(0.0001, opts.startTime);
  amp.gain.exponentialRampToValueAtTime(peak, opts.startTime + Math.min(0.014, opts.duration * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.015);
}

/** 1. "pop" — tactile soft bubble pop when tapping a vote option */
export function playVotePop(): void {
  if (!soundEnabledCache) return;
  unlocked = true;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  scheduleTone(ctx, {
    type: 'sine',
    startFreq: 310,
    endFreq: 560,
    startTime: t,
    duration: 0.085,
    gain: 0.48,
  });
}

/** 2. "ding" — warm rising interval when vote results reveal */
export function playResultDing(): void {
  if (!soundEnabledCache) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  scheduleTone(ctx, {
    type: 'triangle',
    startFreq: 587.33, // D5
    startTime: t,
    duration: 0.14,
    gain: 0.34,
  });
  scheduleTone(ctx, {
    type: 'sine',
    startFreq: 880, // A5
    startTime: t + 0.075,
    duration: 0.24,
    gain: 0.38,
  });
}

/** 3. "tick" — crisp subtle click when saving a card */
export function playSaveTick(): void {
  if (!soundEnabledCache) return;
  unlocked = true;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  scheduleTone(ctx, {
    type: 'triangle',
    startFreq: 980,
    endFreq: 620,
    startTime: t,
    duration: 0.05,
    gain: 0.36,
  });
}

/** 4. "chime" — gentle airy sparkle when points are awarded (+5, +10, +20, etc.) */
export function playPointsChime(): void {
  if (!soundEnabledCache) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  scheduleTone(ctx, {
    type: 'sine',
    startFreq: 783.99, // G5
    startTime: t,
    duration: 0.15,
    gain: 0.28,
  });
  scheduleTone(ctx, {
    type: 'sine',
    startFreq: 1046.5, // C6
    startTime: t + 0.07,
    duration: 0.22,
    gain: 0.3,
  });
}

/** 5. "fanfare" — short uplifting chord arpeggio on level-up or first streak of session */
export function playLevelFanfare(): void {
  if (!soundEnabledCache) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, idx) => {
    scheduleTone(ctx, {
      type: idx === notes.length - 1 ? 'triangle' : 'sine',
      startFreq: freq,
      startTime: t + idx * 0.08,
      duration: idx === notes.length - 1 ? 0.34 : 0.16,
      gain: idx === notes.length - 1 ? 0.42 : 0.32,
    });
  });
}

/** 6. "card unlock chime" — warm gentle chord when a Warga Kurioz card reveals */
export function playCardUnlockChime(isGold = false): void {
  if (!soundEnabledCache) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = isGold
    ? [587.33, 739.99, 880, 1174.66] // D5 F#5 A5 D6
    : [523.25, 659.25, 783.99]; // C5 E5 G5
  notes.forEach((freq, idx) => {
    scheduleTone(ctx, {
      type: idx === notes.length - 1 ? 'triangle' : 'sine',
      startFreq: freq,
      startTime: t + idx * 0.075,
      duration: idx === notes.length - 1 ? 0.32 : 0.16,
      gain: idx === notes.length - 1 ? 0.36 : 0.26,
    });
  });
}
