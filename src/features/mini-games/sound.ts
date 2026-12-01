import type { ForgeOutcome, WoodenFishTone } from './types';

let sharedAudioCtx: AudioContext | null = null;
let cachedNoiseCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctor();
      cachedNoiseCtx = null;
      cachedNoiseBuffer = null;
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

/** Close shared Web Audio context on view unmount so audio resources stay zero when inactive. */
export function closeGameAudio(): void {
  cachedNoiseCtx = null;
  cachedNoiseBuffer = null;
  if (!sharedAudioCtx) return;
  const ctx = sharedAudioCtx;
  sharedAudioCtx = null;
  if (ctx.state !== 'closed') {
    void ctx.close().catch(() => undefined);
  }
}

function getWoodNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseCtx === ctx && cachedNoiseBuffer) {
    return cachedNoiseBuffer;
  }
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.08));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseCtx = ctx;
  cachedNoiseBuffer = buffer;
  return buffer;
}

function playTone(
  ctx: AudioContext,
  options: {
    startFreq: number;
    endFreq: number;
    durationSec: number;
    gainPeak: number;
    type?: OscillatorType;
    delaySec?: number;
  }
): void {
  const startAt = ctx.currentTime + (options.delaySec ?? 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(40, options.startFreq), startAt);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(40, options.endFreq),
    startAt + options.durationSec
  );

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(options.gainPeak, startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + options.durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + options.durationSec + 0.01);
}

interface WoodModalPreset {
  baseFreq: number;
  cavityDecay: number;
  cavityGain: number;
  mode1Ratio: number;
  mode1Decay: number;
  mode1Gain: number;
  mode1Type: OscillatorType;
  mode2Ratio: number;
  mode2Decay: number;
  mode2Gain: number;
  exciterFreq: number;
  exciterQ: number;
  exciterSec: number;
  exciterGain: number;
  warmthHz: number;
  reflectionSec: number;
  reflectionFilterHz: number;
  reflectionGain: number;
}

const WOOD_MODAL_PRESETS: Record<WoodenFishTone, WoodModalPreset> = {
  crisp: {
    baseFreq: 520,
    cavityDecay: 0.115,
    cavityGain: 0.3,
    mode1Ratio: 2.26,
    mode1Decay: 0.048,
    mode1Gain: 0.11,
    mode1Type: 'sine',
    mode2Ratio: 3.52,
    mode2Decay: 0.022,
    mode2Gain: 0.045,
    exciterFreq: 920,
    exciterQ: 2.2,
    exciterSec: 0.011,
    exciterGain: 0.16,
    warmthHz: 3600,
    reflectionSec: 0.018,
    reflectionFilterHz: 1200,
    reflectionGain: 0.13,
  },
  deep: {
    baseFreq: 315,
    cavityDecay: 0.165,
    cavityGain: 0.34,
    mode1Ratio: 2.18,
    mode1Decay: 0.072,
    mode1Gain: 0.115,
    mode1Type: 'sine',
    mode2Ratio: 3.38,
    mode2Decay: 0.032,
    mode2Gain: 0.04,
    exciterFreq: 560,
    exciterQ: 2.0,
    exciterSec: 0.014,
    exciterGain: 0.15,
    warmthHz: 2200,
    reflectionSec: 0.026,
    reflectionFilterHz: 950,
    reflectionGain: 0.18,
  },
  cyber: {
    baseFreq: 690,
    cavityDecay: 0.105,
    cavityGain: 0.24,
    mode1Ratio: 2.29,
    mode1Decay: 0.052,
    mode1Gain: 0.095,
    mode1Type: 'triangle',
    mode2Ratio: 4.0,
    mode2Decay: 0.09,
    mode2Gain: 0.04,
    exciterFreq: 1350,
    exciterQ: 2.5,
    exciterSec: 0.009,
    exciterGain: 0.14,
    warmthHz: 6200,
    reflectionSec: 0.014,
    reflectionFilterHz: 2200,
    reflectionGain: 0.16,
  },
};

function playModalPartial(
  ctx: AudioContext,
  dest: AudioNode,
  startAt: number,
  options: {
    freq: number;
    initialDipRatio?: number;
    attackSec: number;
    decaySec: number;
    gainPeak: number;
    type?: OscillatorType;
  }
): void {
  const safeFreq = Math.max(40, options.freq);
  const startFreq = safeFreq * (options.initialDipRatio ?? 1.035);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(startFreq, startAt);
  osc.frequency.exponentialRampToValueAtTime(safeFreq, startAt + 0.005);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(options.gainPeak, startAt + options.attackSec);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + options.decaySec);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(startAt);
  osc.stop(startAt + options.decaySec + 0.015);
}

function playMalletExciter(
  ctx: AudioContext,
  dest: AudioNode,
  startAt: number,
  options: {
    centerFreq: number;
    q: number;
    durationSec: number;
    gainPeak: number;
  }
): void {
  const buffer = getWoodNoiseBuffer(ctx);
  const maxOffset = Math.max(0, buffer.duration - options.durationSec - 0.002);
  const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(options.centerFreq, startAt);
  bp.Q.setValueAtTime(options.q, startAt);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(options.gainPeak, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + options.durationSec);

  src.connect(bp);
  bp.connect(gain);
  gain.connect(dest);
  src.start(startAt, offset, options.durationSec);
  src.stop(startAt + options.durationSec + 0.005);
}

/** Synthesize zero-asset modal acoustic wooden fish tones via Web Audio API. */
export function playWoodenFishSound(
  tone: WoodenFishTone,
  options?: { offsetRatio?: number }
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const preset = WOOD_MODAL_PRESETS[tone] ?? WOOD_MODAL_PRESETS.crisp;
  const rawOffset = options?.offsetRatio;
  const clampedOffset =
    typeof rawOffset === 'number' && Number.isFinite(rawOffset)
      ? Math.min(1, Math.max(0, rawOffset))
      : 0;

  // Natural +/-1.2% pitch jitter & +/-6% strike velocity variation + strike-position warmth shift
  const jitter = 0.988 + Math.random() * 0.024;
  const velScale = 0.94 + Math.random() * 0.12;
  const pitchScale = jitter * (1 + clampedOffset * 0.035);
  const upperBoost = 1 + clampedOffset * 0.1;
  const startAt = ctx.currentTime;

  const strikeBus = ctx.createGain();
  strikeBus.gain.setValueAtTime(1, startAt);

  const warmth = ctx.createBiquadFilter();
  warmth.type = 'lowpass';
  warmth.frequency.setValueAtTime(preset.warmthHz, startAt);
  warmth.Q.setValueAtTime(0.7, startAt);

  strikeBus.connect(warmth);
  warmth.connect(ctx.destination);

  if (typeof ctx.createDelay === 'function') {
    const delay = ctx.createDelay(0.1);
    delay.delayTime.setValueAtTime(preset.reflectionSec, startAt);

    const reflFilter = ctx.createBiquadFilter();
    reflFilter.type = 'lowpass';
    reflFilter.frequency.setValueAtTime(preset.reflectionFilterHz, startAt);

    const reflGain = ctx.createGain();
    reflGain.gain.setValueAtTime(preset.reflectionGain, startAt);

    strikeBus.connect(delay);
    delay.connect(reflFilter);
    reflFilter.connect(reflGain);
    reflGain.connect(ctx.destination);
  }

  // Mode 0: Helmholtz hollow wood chamber resonance
  playModalPartial(ctx, strikeBus, startAt, {
    freq: preset.baseFreq * pitchScale,
    attackSec: 0.002,
    decaySec: preset.cavityDecay,
    gainPeak: preset.cavityGain * velScale,
    type: 'sine',
  });

  // Mode 1: Inharmonic hollow shell harmonic
  playModalPartial(ctx, strikeBus, startAt, {
    freq: preset.baseFreq * preset.mode1Ratio * pitchScale,
    attackSec: 0.0015,
    decaySec: preset.mode1Decay,
    gainPeak: preset.mode1Gain * velScale * upperBoost,
    type: preset.mode1Type,
  });

  // Mode 2: Hardwood rim brightness / shimmer
  playModalPartial(ctx, strikeBus, startAt, {
    freq: preset.baseFreq * preset.mode2Ratio * pitchScale,
    attackSec: 0.0012,
    decaySec: preset.mode2Decay,
    gainPeak: preset.mode2Gain * velScale * upperBoost,
    type: 'sine',
  });

  // Felt-mallet-on-hardwood bandpass knock exciter
  playMalletExciter(ctx, strikeBus, startAt, {
    centerFreq: preset.exciterFreq * jitter * (1 + clampedOffset * 0.06),
    q: preset.exciterQ,
    durationSec: preset.exciterSec,
    gainPeak: preset.exciterGain * velScale,
  });
}

const PENTATONIC_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19] as const;

function clampAudioFreq(hz: number, min = 120, max = 4200): number {
  return Math.min(max, Math.max(min, hz));
}

function getLevelRegisterSemitones(level: number): number {
  if (level >= 13) return 14;
  if (level >= 10) return 12;
  if (level >= 7) return 5;
  return 0;
}

/** Synthesize level-scaled anvil strike & charge tone when enhancement starts. */
export function playForgeStrikeSound(level = 0): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const safeLv = Math.max(0, Math.floor(level));
  const tierFactor = 1 + Math.min(14, safeLv) * 0.032;

  playTone(ctx, {
    startFreq: clampAudioFreq(1220 * tierFactor),
    endFreq: clampAudioFreq(640 * tierFactor),
    durationSec: 0.095,
    gainPeak: 0.14,
    type: 'triangle',
  });

  if (safeLv >= 7) {
    playTone(ctx, {
      startFreq: clampAudioFreq(780 * tierFactor),
      endFreq: clampAudioFreq(1120 * tierFactor),
      durationSec: 0.14,
      gainPeak: 0.075,
      type: 'sine',
      delaySec: 0.025,
    });
  }
}

/** Synthesize dynamic forge outcomes: streak-climbing & tier-jumping fanfares, and snappy crisp shatter. */
export function playForgeResultSound(
  outcome: ForgeOutcome,
  options?: { level?: number; streak?: number; isGreat?: boolean }
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const level = Math.max(0, Math.floor(options?.level ?? 0));
  const streak = Math.max(1, Math.floor(options?.streak ?? 1));

  if (outcome === 'success') {
    const streakIdx = Math.min(streak - 1, PENTATONIC_SEMITONES.length - 1);
    const totalSemis = PENTATONIC_SEMITONES[streakIdx] + getLevelRegisterSemitones(level);
    const rootHz = clampAudioFreq(523.25 * Math.pow(2, totalSemis / 12), 260, 2600);

    playTone(ctx, {
      startFreq: rootHz,
      endFreq: rootHz,
      durationSec: 0.085,
      gainPeak: 0.14,
      type: 'triangle',
    });
    playTone(ctx, {
      startFreq: clampAudioFreq(rootHz * 1.25),
      endFreq: clampAudioFreq(rootHz * 1.25),
      durationSec: level >= 7 ? 0.11 : 0.14,
      gainPeak: 0.14,
      type: 'triangle',
      delaySec: 0.05,
    });

    if (level >= 13) {
      playTone(ctx, {
        startFreq: clampAudioFreq(rootHz * 1.5),
        endFreq: clampAudioFreq(rootHz * 1.5),
        durationSec: 0.13,
        gainPeak: 0.15,
        type: 'sine',
        delaySec: 0.095,
      });
      playTone(ctx, {
        startFreq: clampAudioFreq(rootHz * 2),
        endFreq: clampAudioFreq(rootHz * 2),
        durationSec: 0.22,
        gainPeak: 0.16,
        type: 'sine',
        delaySec: 0.14,
      });
    } else if (level >= 10) {
      playTone(ctx, {
        startFreq: clampAudioFreq(rootHz * 1.5),
        endFreq: clampAudioFreq(rootHz * 1.5),
        durationSec: 0.11,
        gainPeak: 0.14,
        type: 'sine',
        delaySec: 0.095,
      });
      playTone(ctx, {
        startFreq: clampAudioFreq(rootHz * 2),
        endFreq: clampAudioFreq(rootHz * 2),
        durationSec: 0.18,
        gainPeak: 0.15,
        type: 'sine',
        delaySec: 0.14,
      });
    } else if (level >= 7) {
      playTone(ctx, {
        startFreq: clampAudioFreq(rootHz * 1.5),
        endFreq: clampAudioFreq(rootHz * 1.5),
        durationSec: 0.15,
        gainPeak: 0.14,
        type: 'sine',
        delaySec: 0.095,
      });
    }

    if (options?.isGreat) {
      // High-harmonic triumphant flourish + crisp firework burst crackles
      playTone(ctx, {
        startFreq: clampAudioFreq(rootHz * 2.5),
        endFreq: clampAudioFreq(rootHz * 2.5),
        durationSec: 0.24,
        gainPeak: 0.14,
        type: 'sine',
        delaySec: 0.17,
      });
      playTone(ctx, {
        startFreq: clampAudioFreq(rootHz * 3),
        endFreq: clampAudioFreq(rootHz * 3),
        durationSec: 0.28,
        gainPeak: 0.15,
        type: 'sine',
        delaySec: 0.23,
      });

      const buffer = getWoodNoiseBuffer(ctx);
      const bursts = [
        { delaySec: 0.06, freq: 1700, durationSec: 0.055, gainPeak: 0.14 },
        { delaySec: 0.16, freq: 2400, durationSec: 0.065, gainPeak: 0.13 },
      ];
      for (const burst of bursts) {
        const startAt = ctx.currentTime + burst.delaySec;
        const src = ctx.createBufferSource();
        src.buffer = buffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(burst.freq, startAt);
        bp.Q.setValueAtTime(1.4, startAt);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(burst.gainPeak, startAt);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + burst.durationSec);

        src.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);
        src.start(startAt, 0, burst.durationSec);
        src.stop(startAt + burst.durationSec + 0.01);
      }
    }
    return;
  }

  if (outcome === 'protected') {
    playTone(ctx, { startFreq: 440, endFreq: 587, durationSec: 0.11, gainPeak: 0.14, type: 'sine' });
    playTone(ctx, {
      startFreq: 587,
      endFreq: 880,
      durationSec: 0.15,
      gainPeak: 0.12,
      type: 'sine',
      delaySec: 0.06,
    });
    return;
  }

  if (outcome === 'shattered') {
    // Crisp, short (<130ms) crystalline/metallic shatter crack + flying shard pings
    const startAt = ctx.currentTime;
    const buffer = getWoodNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(2800, startAt);
    crackFilter.Q.setValueAtTime(1.6, startAt);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.24, startAt);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.024);

    src.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(ctx.destination);
    src.start(startAt, 0, 0.025);
    src.stop(startAt + 0.03);

    playTone(ctx, { startFreq: 260, endFreq: 110, durationSec: 0.065, gainPeak: 0.16, type: 'triangle' });
    playTone(ctx, { startFreq: 3100, endFreq: 2650, durationSec: 0.04, gainPeak: 0.12, type: 'triangle' });
    playTone(ctx, {
      startFreq: 2280,
      endFreq: 1920,
      durationSec: 0.045,
      gainPeak: 0.1,
      type: 'sine',
      delaySec: 0.024,
    });
    playTone(ctx, {
      startFreq: 3650,
      endFreq: 3100,
      durationSec: 0.055,
      gainPeak: 0.09,
      type: 'sine',
      delaySec: 0.048,
    });
    return;
  }

  // 'downgrade'
  playTone(ctx, { startFreq: 420, endFreq: 210, durationSec: 0.16, gainPeak: 0.15, type: 'triangle' });
}

/** Synthesize ascending crystalline chime as Gold Mines safe tiles are uncovered. */
export function playMinesRevealSound(safeCount: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const idx = Math.max(0, Math.min(PENTATONIC_SEMITONES.length - 1, safeCount - 1));
  const rootHz = clampAudioFreq(523.25 * Math.pow(2, PENTATONIC_SEMITONES[idx] / 12), 400, 2800);

  playTone(ctx, { startFreq: rootHz, endFreq: rootHz, durationSec: 0.095, gainPeak: 0.13, type: 'sine' });
  playTone(ctx, {
    startFreq: clampAudioFreq(rootHz * 1.5),
    endFreq: clampAudioFreq(rootHz * 1.5),
    durationSec: 0.12,
    gainPeak: 0.09,
    type: 'sine',
    delaySec: 0.03,
  });
}

/** Synthesize cascading treasure coin arpeggio on Gold Mines cash-out or clear. */
export function playMinesCashoutSound(multiplier: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const highShift = multiplier >= 2 ? 1.25 : 1;
  const notes = [587.33, 739.99, 880, 1174.66];
  notes.forEach((hz, idx) => {
    const f = clampAudioFreq(hz * highShift, 440, 3200);
    playTone(ctx, {
      startFreq: f,
      endFreq: f,
      durationSec: 0.15,
      gainPeak: 0.12,
      type: idx % 2 === 0 ? 'triangle' : 'sine',
      delaySec: idx * 0.045,
    });
  });
}

/** Synthesize snappy low-thud + noise crack when uncovering a mine. */
export function playMinesBoomSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const startAt = ctx.currentTime;
  const buffer = getWoodNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1400, startAt);
  lp.Q.setValueAtTime(1.1, startAt);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.24, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.075);

  src.connect(lp);
  lp.connect(gain);
  gain.connect(ctx.destination);
  src.start(startAt, 0, 0.08);
  src.stop(startAt + 0.085);

  playTone(ctx, { startFreq: 140, endFreq: 42, durationSec: 0.14, gainPeak: 0.2, type: 'triangle' });
}

/** Synthesize distinct Gold Mines random event cues (lucky / unlucky / CRUD utility). */
export function playMinesEventSound(kind: 'lucky' | 'unlucky' | 'utility'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (kind === 'lucky') {
    const notes = [659.25, 830.61, 987.77, 1318.51];
    notes.forEach((hz, idx) => {
      playTone(ctx, {
        startFreq: hz,
        endFreq: hz,
        durationSec: 0.16,
        gainPeak: 0.13,
        type: idx % 2 === 0 ? 'sine' : 'triangle',
        delaySec: idx * 0.04,
      });
    });
    return;
  }

  if (kind === 'unlucky') {
    playTone(ctx, { startFreq: 311.13, endFreq: 220, durationSec: 0.15, gainPeak: 0.16, type: 'sawtooth' });
    playTone(ctx, {
      startFreq: 207.65,
      endFreq: 138.59,
      durationSec: 0.19,
      gainPeak: 0.15,
      type: 'triangle',
      delaySec: 0.07,
    });
    return;
  }

  // 'utility'
  playTone(ctx, { startFreq: 880, endFreq: 1174.66, durationSec: 0.09, gainPeak: 0.11, type: 'sine' });
  playTone(ctx, {
    startFreq: 1174.66,
    endFreq: 1567.98,
    durationSec: 0.11,
    gainPeak: 0.1,
    type: 'sine',
    delaySec: 0.05,
  });
}
