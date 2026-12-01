let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  startFreq: number,
  endFreq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.06,
  delaySec = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio context autoplay/hardware failures
  }
}

/** Crisp bubbly slime bounce/boost tone. */
export function playBounceSound(boosted: boolean, muted: boolean): void {
  if (muted) return;
  if (boosted) {
    playTone(460, 880, 0.11, 'triangle', 0.065);
    playTone(720, 1120, 0.09, 'sine', 0.045, 0.05);
  } else {
    playTone(360, 690, 0.11, 'sine', 0.06);
  }
}

/** Playful surprised squeak on right-click or context interrupt. */
export function playStartleSound(muted: boolean): void {
  if (muted) return;
  playTone(620, 960, 0.07, 'triangle', 0.055);
  playTone(540, 320, 0.09, 'sine', 0.05, 0.06);
}

/** Cheerful chime on Archive drop-off or celebration. */
export function playDropOffSound(muted: boolean): void {
  if (muted) return;
  playTone(587, 620, 0.08, 'sine', 0.05);
  playTone(880, 930, 0.14, 'triangle', 0.055, 0.065);
}

/** Soft jelly thud after drag-and-drop landing. */
export function playLandSound(muted: boolean): void {
  if (muted) return;
  playTone(240, 110, 0.09, 'sine', 0.055);
}

/** Cute descending whimper when crying after a fall. */
export function playCrySound(muted: boolean): void {
  if (muted) return;
  playTone(520, 380, 0.14, 'sine', 0.045);
  playTone(440, 300, 0.18, 'sine', 0.04, 0.14);
}

/** Playful rising flip whistle scaled by combo count. */
export function playBackflipSound(combo: number, muted: boolean): void {
  if (muted) return;
  const safeCombo = Number.isFinite(combo) ? Math.max(1, Math.floor(combo)) : 1;
  const pitchBoost = Math.min(6, safeCombo - 1) * 55;
  playTone(440 + pitchBoost, 840 + pitchBoost, 0.1, 'triangle', 0.055);
  playTone(680 + pitchBoost, 1140 + pitchBoost, 0.09, 'sine', 0.045, 0.055);
}

/** Soft double-chew + happy chime when feeding a snack. */
export function playFeedSound(muted: boolean): void {
  if (muted) return;
  playTone(320, 420, 0.06, 'sine', 0.045);
  playTone(360, 480, 0.06, 'sine', 0.045, 0.11);
  playTone(660, 990, 0.12, 'triangle', 0.05, 0.22);
}
