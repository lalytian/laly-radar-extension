import React, { useCallback, useEffect, useRef } from 'react';
import type { ForgeFireworkBurstSpec, ForgeFireworkStyle } from './forgeEngine';
import type { ForgeSuccessGrade } from './types';

interface ForgeFireworksCanvasProps {
  triggerKey: number;
  bursts: readonly ForgeFireworkBurstSpec[];
  grade: ForgeSuccessGrade;
}

const PYRO_PALETTES: readonly (readonly [string, string, string])[] = [
  ['#e11d48', '#f59e0b', '#fb7185'],
  ['#d97706', '#ea580c', '#dc2626'],
  ['#7c3aed', '#db2777', '#a855f7'],
  ['#0284c7', '#2563eb', '#0d9488'],
  ['#059669', '#0d9488', '#d97706'],
];

const MAX_LIVE_SPARKS = 420;
const COMET_RISE_SEC = 0.105;

interface TrailPoint {
  x: number;
  y: number;
}

interface LiveSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  lineWidth: number;
  tipRadius: number;
  color: string;
  twinkle: boolean;
  twinklePhase: number;
  life: number;
  maxLife: number;
  trail: TrailPoint[];
  maxTrail: number;
}

interface LiveFlash {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface PendingShell {
  spec: ForgeFireworkBurstSpec;
  fireAtMs: number;
  cometStartMs: number;
  x: number;
  y: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getStylePhysics(
  style: ForgeFireworkStyle,
  isLarge: boolean,
  reduced: boolean
): {
  speedScale: number;
  gravity: number;
  drag: number;
  maxLifeBase: number;
  maxTrail: number;
  twinkle: boolean;
} {
  if (reduced) {
    return {
      speedScale: 1.5,
      gravity: 90,
      drag: 0.93,
      maxLifeBase: 0.45,
      maxTrail: 3,
      twinkle: false,
    };
  }
  switch (style) {
    case 'willow':
      return {
        speedScale: isLarge ? 1.85 : 1.75,
        gravity: 195,
        drag: 0.962,
        maxLifeBase: isLarge ? 1.05 : 0.85,
        maxTrail: isLarge ? 8 : 6,
        twinkle: false,
      };
    case 'peony':
      return {
        speedScale: isLarge ? 2.25 : 2.1,
        gravity: 145,
        drag: 0.942,
        maxLifeBase: isLarge ? 0.88 : 0.72,
        maxTrail: isLarge ? 6 : 5,
        twinkle: true,
      };
    default: // chrysanthemum
      return {
        speedScale: isLarge ? 2.15 : 2.0,
        gravity: 135,
        drag: 0.954,
        maxLifeBase: isLarge ? 0.96 : 0.78,
        maxTrail: isLarge ? 7 : 5,
        twinkle: false,
      };
  }
}

/** GPU-friendly Canvas 2D ballistic fireworks renderer with zero idle RAF loops. */
export const ForgeFireworksCanvas: React.FC<ForgeFireworksCanvasProps> = ({
  triggerKey,
  bursts,
  grade,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparksRef = useRef<LiveSpark[]>([]);
  const flashesRef = useRef<LiveFlash[]>([]);
  const pendingRef = useRef<PendingShell[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = null;
    lastTsRef.current = 0;
  }, []);

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
    return { canvas, w, h, dpr };
  }, []);

  const detonateShell = useCallback((shell: PendingShell, reduced: boolean) => {
    const { spec, x, y } = shell;
    const palette = PYRO_PALETTES[spec.paletteIndex % PYRO_PALETTES.length];
    const isLarge = spec.size === 'large';
    const phys = getStylePhysics(spec.style, isLarge, reduced);

    flashesRef.current.push({
      x,
      y,
      radius: spec.radiusPx * (isLarge ? 0.42 : 0.36),
      color: palette[1],
      life: 0,
      maxLife: reduced ? 0.09 : 0.14,
    });

    const outerCount = reduced ? Math.min(10, spec.sparkCount) : spec.sparkCount;
    const innerCount = reduced ? 0 : Math.max(6, Math.round(outerCount * 0.35));
    const room = Math.max(0, MAX_LIVE_SPARKS - sparksRef.current.length);
    if (room <= 0) return;

    const totalWanted = outerCount + innerCount;
    const ratio = totalWanted > room ? room / totalWanted : 1;
    const actualOuter = Math.max(4, Math.floor(outerCount * ratio));
    const actualInner = Math.max(0, Math.floor(innerCount * ratio));

    const angleOffset = Math.random() * Math.PI * 2;
    for (let i = 0; i < actualOuter; i += 1) {
      const baseAngle = angleOffset + (i / actualOuter) * Math.PI * 2;
      const angle = baseAngle + (Math.random() - 0.5) * 0.24;
      const speed = spec.radiusPx * phys.speedScale * (0.72 + Math.random() * 0.46);
      sparksRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isLarge ? 14 : 8),
        gravity: phys.gravity * (0.9 + Math.random() * 0.2),
        drag: phys.drag,
        lineWidth: isLarge ? 2.6 + Math.random() * 0.8 : 1.9 + Math.random() * 0.5,
        tipRadius: isLarge ? 1.8 : 1.3,
        color: palette[i % palette.length],
        twinkle: phys.twinkle || (isLarge && i % 4 === 0),
        twinklePhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: phys.maxLifeBase * (0.84 + Math.random() * 0.28),
        trail: [{ x, y }],
        maxTrail: phys.maxTrail,
      });
    }

    for (let i = 0; i < actualInner; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = spec.radiusPx * phys.speedScale * (0.34 + Math.random() * 0.3);
      sparksRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 6,
        gravity: phys.gravity * 0.8,
        drag: 0.935,
        lineWidth: isLarge ? 2.0 : 1.5,
        tipRadius: 1.2,
        color: i % 2 === 0 ? '#f59e0b' : palette[(i + 1) % palette.length],
        twinkle: true,
        twinklePhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: phys.maxLifeBase * 0.72,
        trail: [{ x, y }],
        maxTrail: Math.max(3, phys.maxTrail - 2),
      });
    }
  }, []);

  const ensureLoop = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') return;
    if (rafIdRef.current !== null) return;

    const info = syncCanvasSize();
    if (!info) return;
    const reduced = prefersReducedMotion();
    lastTsRef.current = performance.now();

    const tick = (now: number) => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
        return;
      }

      const sized = syncCanvasSize();
      const ctx = sized?.canvas.getContext('2d');
      if (!sized || !ctx) {
        stopLoop();
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - (lastTsRef.current || now)) / 1000));
      lastTsRef.current = now;

      ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
      ctx.clearRect(0, 0, sized.w, sized.h);

      // Process pending launch comets & detonations
      const nextPending: PendingShell[] = [];
      for (const shell of pendingRef.current) {
        if (now >= shell.fireAtMs) {
          detonateShell(shell, reduced);
          continue;
        }
        nextPending.push(shell);
        if (!reduced && now >= shell.cometStartMs) {
          const cometProg = Math.min(
            1,
            (now - shell.cometStartMs) / Math.max(1, shell.fireAtMs - shell.cometStartMs)
          );
          const startY = shell.y + (shell.spec.size === 'large' ? 42 : 28);
          const headY = startY + (shell.y - startY) * cometProg;
          const tailY = startY + (shell.y - startY) * Math.max(0, cometProg - 0.35);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = shell.spec.size === 'large' ? 2.4 : 1.7;
          ctx.globalAlpha = 0.88 * (1 - cometProg * 0.25);
          ctx.beginPath();
          ctx.moveTo(shell.x, tailY);
          ctx.lineTo(shell.x, headY);
          ctx.stroke();
          ctx.restore();
        }
      }
      pendingRef.current = nextPending;

      // Draw soft radial ignition flashes (never flat solid discs or outer rings)
      const nextFlashes: LiveFlash[] = [];
      for (const fl of flashesRef.current) {
        fl.life += dt;
        if (fl.life >= fl.maxLife) continue;
        nextFlashes.push(fl);
        const progress = fl.life / fl.maxLife;
        const alpha = (1 - progress) * (grade === 'great' ? 0.52 : 0.38);
        const grad = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.radius);
        grad.addColorStop(0, '#fffbeb');
        grad.addColorStop(0.45, fl.color);
        grad.addColorStop(1, 'rgba(255, 251, 235, 0)');
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      flashesRef.current = nextFlashes;

      // Update & draw ballistic spark trails with gravity droop
      const nextSparks: LiveSpark[] = [];
      const frameDragPow = dt * 60;
      for (const sp of sparksRef.current) {
        sp.life += dt;
        if (sp.life >= sp.maxLife) continue;

        const damp = Math.pow(sp.drag, frameDragPow);
        sp.vx *= damp;
        sp.vy = sp.vy * damp + sp.gravity * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.trail.push({ x: sp.x, y: sp.y });
        if (sp.trail.length > sp.maxTrail) {
          sp.trail.shift();
        }
        nextSparks.push(sp);

        const t = sp.life / sp.maxLife;
        let alpha = t < 0.65 ? 0.96 : Math.max(0, (1 - t) / 0.35);
        if (sp.twinkle && t > 0.45) {
          alpha *= 0.45 + 0.55 * Math.abs(Math.sin(sp.life * 28 + sp.twinklePhase));
        }

        if (sp.trail.length >= 2) {
          ctx.lineCap = 'round';
          for (let j = 1; j < sp.trail.length; j += 1) {
            const frac = j / (sp.trail.length - 1);
            ctx.globalAlpha = alpha * frac * 0.9;
            ctx.strokeStyle = sp.color;
            ctx.lineWidth = sp.lineWidth * (0.35 + frac * 0.65);
            ctx.beginPath();
            ctx.moveTo(sp.trail[j - 1].x, sp.trail[j - 1].y);
            ctx.lineTo(sp.trail[j].x, sp.trail[j].y);
            ctx.stroke();
          }
        }

        // Bright hot ember head for spark contrast against cream background
        ctx.globalAlpha = Math.min(1, alpha * 1.05);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.tipRadius, 0, Math.PI * 2);
        ctx.fill();

        if (t < 0.72) {
          ctx.globalAlpha = alpha * 0.85;
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, Math.max(0.8, sp.tipRadius * 0.52), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      sparksRef.current = nextSparks;
      ctx.globalAlpha = 1;

      if (
        pendingRef.current.length === 0 &&
        flashesRef.current.length === 0 &&
        sparksRef.current.length === 0
      ) {
        ctx.clearRect(0, 0, sized.w, sized.h);
        stopLoop();
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [detonateShell, grade, stopLoop, syncCanvasSize]);

  useEffect(() => {
    if (bursts.length === 0 || typeof window === 'undefined') return;
    const now = performance.now();
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    for (const spec of bursts) {
      const fireAtMs = now + spec.delayMs;
      pendingRef.current.push({
        spec,
        fireAtMs,
        cometStartMs:
          spec.delayMs >= 80 ? fireAtMs - COMET_RISE_SEC * 1000 : fireAtMs + 1000,
        x: spec.xRatio * w,
        y: spec.yRatio * h,
      });
    }
    ensureLoop();
  }, [bursts, ensureLoop, triggerKey]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
      } else if (
        pendingRef.current.length > 0 ||
        flashesRef.current.length > 0 ||
        sparksRef.current.length > 0
      ) {
        ensureLoop();
      }
    };
    const onResize = () => {
      syncCanvasSize();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
      stopLoop();
      pendingRef.current = [];
      flashesRef.current = [];
      sparksRef.current = [];
    };
  }, [ensureLoop, stopLoop, syncCanvasSize]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="forge-fireworks-canvas"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
};
