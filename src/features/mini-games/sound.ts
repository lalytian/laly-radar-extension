import type { ForgeOutcome, WoodenFishTone } from './types';
import {
  PENTATONIC_SEMITONES,
  WOOD_MODAL_PRESETS,
  clampAudioFreq,
  closeGameAudio,
  getAudioContext,
  getLevelRegisterSemitones,
  getWoodNoiseBuffer,
  getWoodOutputBus,
  playMalletExciter,
  playModalPartial,
  playTone,
  unlockGameAudio,
} from './soundSynth';

export { closeGameAudio, unlockGameAudio };

/** Synthesize zero-asset modal acoustic wooden fish tones via Web Audio API. */
export function playWoodenFishSound(
  tone: WoodenFishTone,
  options?: { offsetRatio?: number; isAuto?: boolean }
): void {
  const ctx = getAudioContext({ isAuto: Boolean(options?.isAuto) });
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
  const bus = getWoodOutputBus(ctx, tone, preset);

  // Mode 0: Helmholtz hollow wood chamber resonance
  playModalPartial(ctx, bus.strikeBus, startAt, {
    freq: preset.baseFreq * pitchScale,
    attackSec: 0.002,
    decaySec: preset.cavityDecay,
    gainPeak: preset.cavityGain * velScale,
    type: 'sine',
  });

  // Mode 1: Inharmonic hollow shell harmonic
  playModalPartial(ctx, bus.strikeBus, startAt, {
    freq: preset.baseFreq * preset.mode1Ratio * pitchScale,
    attackSec: 0.0015,
    decaySec: preset.mode1Decay,
    gainPeak: preset.mode1Gain * velScale * upperBoost,
    type: preset.mode1Type,
  });

  // Mode 2: Hardwood rim brightness / shimmer
  playModalPartial(ctx, bus.strikeBus, startAt, {
    freq: preset.baseFreq * preset.mode2Ratio * pitchScale,
    attackSec: 0.0012,
    decaySec: preset.mode2Decay,
    gainPeak: preset.mode2Gain * velScale * upperBoost,
    type: 'sine',
  });

  // Felt-mallet-on-hardwood bandpass knock exciter
  playMalletExciter(ctx, bus.strikeBus, startAt, {
    centerFreq: preset.exciterFreq * jitter * (1 + clampedOffset * 0.06),
    q: preset.exciterQ,
    durationSec: preset.exciterSec,
    gainPeak: preset.exciterGain * velScale,
  });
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
