import type { WoodenFishTone } from './types';

export interface WoodOutputBus {
  strikeBus: GainNode;
  warmth: BiquadFilterNode;
  delay?: DelayNode;
  reflFilter?: BiquadFilterNode;
  reflGain?: GainNode;
}

let sharedAudioCtx: AudioContext | null = null;
let cachedNoiseCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let cachedWoodBusCtx: AudioContext | null = null;
const cachedWoodBuses = new Map<WoodenFishTone, WoodOutputBus>();

export const PENTATONIC_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19] as const;

export function safeDisconnect(node: { disconnect?: () => void } | null | undefined): void {
  if (!node || typeof node.disconnect !== 'function') return;
  try {
    node.disconnect();
  } catch {
    // Ignore already-disconnected nodes
  }
}

export function clearCachedWoodBuses(): void {
  for (const bus of cachedWoodBuses.values()) {
    safeDisconnect(bus.strikeBus);
    safeDisconnect(bus.warmth);
    safeDisconnect(bus.delay);
    safeDisconnect(bus.reflFilter);
    safeDisconnect(bus.reflGain);
  }
  cachedWoodBuses.clear();
  cachedWoodBusCtx = null;
}

export function getAudioContext(options?: { isAuto?: boolean }): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (options?.isAuto) {
    // Auto-tap timers lack a user gesture: never create/resume or schedule into a suspended context.
    return sharedAudioCtx && sharedAudioCtx.state === 'running' ? sharedAudioCtx : null;
  }
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctor();
      cachedNoiseCtx = null;
      cachedNoiseBuffer = null;
      clearCachedWoodBuses();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
    return null;
  }
  return sharedAudioCtx.state === 'running' ? sharedAudioCtx : null;
}

/** Unlock or resume the shared AudioContext during an explicit user gesture. */
export function unlockGameAudio(): void {
  try {
    getAudioContext({ isAuto: false });
  } catch {
    // Ignore audio initialization failures in headless/restricted environments
  }
}

/** Close shared Web Audio context on view unmount so audio resources stay zero when inactive. */
export function closeGameAudio(): void {
  cachedNoiseCtx = null;
  cachedNoiseBuffer = null;
  clearCachedWoodBuses();
  if (!sharedAudioCtx) return;
  const ctx = sharedAudioCtx;
  sharedAudioCtx = null;
  if (ctx.state !== 'closed') {
    void ctx.close().catch(() => undefined);
  }
}

export function getWoodNoiseBuffer(ctx: AudioContext): AudioBuffer {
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

export function playTone(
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

  osc.onended = () => {
    safeDisconnect(osc);
    safeDisconnect(gain);
  };
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + options.durationSec + 0.01);
}

export interface WoodModalPreset {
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

export const WOOD_MODAL_PRESETS: Record<WoodenFishTone, WoodModalPreset> = {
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

export function playModalPartial(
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

  osc.onended = () => {
    safeDisconnect(osc);
    safeDisconnect(gain);
  };
  osc.connect(gain);
  gain.connect(dest);
  osc.start(startAt);
  osc.stop(startAt + options.decaySec + 0.015);
}

export function playMalletExciter(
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

  src.onended = () => {
    safeDisconnect(src);
    safeDisconnect(bp);
    safeDisconnect(gain);
  };
  src.connect(bp);
  bp.connect(gain);
  gain.connect(dest);
  src.start(startAt, offset, options.durationSec);
  src.stop(startAt + options.durationSec + 0.005);
}

export function getWoodOutputBus(
  ctx: AudioContext,
  tone: WoodenFishTone,
  preset: WoodModalPreset
): WoodOutputBus {
  if (cachedWoodBusCtx !== ctx) {
    clearCachedWoodBuses();
    cachedWoodBusCtx = ctx;
  }
  const existing = cachedWoodBuses.get(tone);
  if (existing) {
    return existing;
  }

  const startAt = ctx.currentTime;
  const strikeBus = ctx.createGain();
  strikeBus.gain.setValueAtTime(1, startAt);

  const warmth = ctx.createBiquadFilter();
  warmth.type = 'lowpass';
  warmth.frequency.setValueAtTime(preset.warmthHz, startAt);
  warmth.Q.setValueAtTime(0.7, startAt);

  strikeBus.connect(warmth);
  warmth.connect(ctx.destination);

  const bus: WoodOutputBus = { strikeBus, warmth };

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

    bus.delay = delay;
    bus.reflFilter = reflFilter;
    bus.reflGain = reflGain;
  }

  cachedWoodBuses.set(tone, bus);
  return bus;
}

export function clampAudioFreq(hz: number, min = 120, max = 4200): number {
  return Math.min(max, Math.max(min, hz));
}

export function getLevelRegisterSemitones(level: number): number {
  if (level >= 13) return 14;
  if (level >= 10) return 12;
  if (level >= 7) return 5;
  return 0;
}
