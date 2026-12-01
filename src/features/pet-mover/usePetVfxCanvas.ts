import { useCallback, useEffect, useRef } from 'react';

export type SparkShape = 'star' | 'heart' | 'dot';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  rotation: number;
  vr: number;
  life: number;
  maxLife: number;
  color: string;
  shape: SparkShape | 'dust' | 'tear';
  ellipseRatio?: number;
}

interface FloatingWord {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface ShockRing {
  x: number;
  y: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface SparkOptions {
  count?: number;
  colors?: string[];
  shapes?: SparkShape[];
}

export function usePetVfxCanvas(enabled: boolean) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const wordsRef = useRef<FloatingWord[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(0);

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTsRef.current = 0;
  }, []);

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext('2d');
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }, []);

  const ensureLoop = useCallback(() => {
    if (!enabled || document.visibilityState === 'hidden') return;
    if (rafIdRef.current !== null) return;
    syncCanvasSize();
    lastFrameTsRef.current = performance.now();

    const tick = (now: number) => {
      if (!enabled || document.visibilityState === 'hidden') {
        rafIdRef.current = null;
        return;
      }
      const rawDt = (now - (lastFrameTsRef.current || now)) / 1000;
      lastFrameTsRef.current = now;
      const dt = Math.min(Math.max(0, rawDt), 0.05);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        rafIdRef.current = null;
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      // Update & draw shock rings
      const nextRings: ShockRing[] = [];
      for (const r of ringsRef.current) {
        r.life += dt;
        if (r.life >= r.maxLife) continue;
        nextRings.push(r);
        const t = r.life / r.maxLife;
        const alpha = 1 - t;
        ctx.save();
        ctx.globalAlpha = alpha * 0.7;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.rx * (0.4 + t * 1.15), r.ry * (0.4 + t * 0.7), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ringsRef.current = nextRings;

      // Update & draw particles
      const nextParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.life += dt;
        if (p.life >= p.maxLife) continue;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vr * dt;
        nextParticles.push(p);

        const t = p.life / p.maxLife;
        const alpha = Math.max(0, 1 - t);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'dust') {
          const r = p.size * (0.6 + t * 0.8);
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'tear') {
          const r = p.size * 0.55;
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.45);
          ctx.bezierCurveTo(r * 1.1, -r * 0.2, r * 1.05, r * 1.1, 0, r * 1.15);
          ctx.bezierCurveTo(-r * 1.05, r * 1.1, -r * 1.1, -r * 0.2, 0, -r * 1.45);
          ctx.closePath();
          ctx.fill();
        } else if (p.shape === 'heart') {
          const s = p.size * 0.75;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.35);
          ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.5, -s * 1.1, 0, -s * 0.35);
          ctx.bezierCurveTo(s * 0.5, -s * 1.1, s, -s * 0.4, 0, s * 0.35);
          ctx.fill();
        } else if (p.shape === 'star') {
          const s = p.size;
          ctx.beginPath();
          for (let i = 0; i < 8; i += 1) {
            const rad = i % 2 === 0 ? s : s * 0.4;
            const ang = (Math.PI / 4) * i;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      particlesRef.current = nextParticles;

      // Update & draw manga floating words
      const nextWords: FloatingWord[] = [];
      for (const w of wordsRef.current) {
        w.life += dt;
        if (w.life >= w.maxLife) continue;
        w.y += w.vy * dt;
        nextWords.push(w);

        const t = w.life / w.maxLife;
        const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
        const popScale = t < 0.15 ? 0.75 + (t / 0.15) * 0.35 : 1.0;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(w.x, w.y);
        ctx.scale(popScale, popScale);
        ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(w.text, 0, 0);
        ctx.fillStyle = w.color;
        ctx.fillText(w.text, 0, 0);
        ctx.restore();
      }
      wordsRef.current = nextWords;

      if (
        particlesRef.current.length > 0 ||
        wordsRef.current.length > 0 ||
        ringsRef.current.length > 0
      ) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [enabled, syncCanvasSize]);

  useEffect(() => {
    if (!enabled) {
      particlesRef.current = [];
      wordsRef.current = [];
      ringsRef.current = [];
      stopLoop();
      return;
    }
    syncCanvasSize();
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
    ro?.observe(document.documentElement);
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        stopLoop();
      } else if (
        particlesRef.current.length > 0 ||
        wordsRef.current.length > 0 ||
        ringsRef.current.length > 0
      ) {
        ensureLoop();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      stopLoop();
    };
  }, [enabled, ensureLoop, stopLoop, syncCanvasSize]);

  const burstSpark = useCallback(
    (x: number, y: number, opts: SparkOptions = {}) => {
      if (!enabled) return;
      const count = opts.count ?? 10;
      const colors = opts.colors ?? ['#34d399', '#fbbf24', '#60a5fa', '#f472b6'];
      const shapes = opts.shapes ?? ['star', 'heart', 'dot'];
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI + Math.random() * Math.PI * 2;
        const speed = 55 + Math.random() * 115;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 45,
          gravity: 260,
          size: 4.5 + Math.random() * 3.5,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 8,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.3,
          color: colors[i % colors.length],
          shape: shapes[i % shapes.length],
        });
      }
      ensureLoop();
    },
    [enabled, ensureLoop]
  );

  const puffDust = useCallback(
    (x: number, y: number, dir: number, count = 4) => {
      if (!enabled) return;
      for (let i = 0; i < count; i += 1) {
        particlesRef.current.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 4,
          vx: -dir * (25 + Math.random() * 35) + (Math.random() - 0.5) * 20,
          vy: -12 - Math.random() * 24,
          gravity: -15,
          size: 4 + Math.random() * 4,
          rotation: 0,
          vr: 0,
          life: 0,
          maxLife: 0.32 + Math.random() * 0.16,
          color: 'rgba(180, 198, 185, 0.85)',
          shape: 'dust',
        });
      }
      ensureLoop();
    },
    [enabled, ensureLoop]
  );

  const landingRing = useCallback(
    (x: number, y: number, color = '#6fd396') => {
      if (!enabled) return;
      ringsRef.current.push({
        x,
        y,
        rx: 28,
        ry: 9,
        life: 0,
        maxLife: 0.34,
        color,
      });
      puffDust(x, y, 0, 5);
      ensureLoop();
    },
    [enabled, ensureLoop, puffDust]
  );

  const floatText = useCallback(
    (x: number, y: number, text: string, color = '#1f5a3d') => {
      if (!enabled || !text) return;
      wordsRef.current.push({
        x,
        y,
        vy: -36,
        text,
        color,
        life: 0,
        maxLife: 0.9,
      });
      ensureLoop();
    },
    [enabled, ensureLoop]
  );

  const shedTears = useCallback(
    (x: number, y: number) => {
      if (!enabled) return;
      for (const dir of [-1, 1] as const) {
        particlesRef.current.push({
          x: x + dir * 7,
          y: y - 2,
          vx: dir * (44 + Math.random() * 24),
          vy: -55 - Math.random() * 25,
          gravity: 340,
          size: 4.8 + Math.random() * 1.4,
          rotation: dir * 0.25,
          vr: dir * 1.4,
          life: 0,
          maxLife: 0.52 + Math.random() * 0.15,
          color: '#60a5fa',
          shape: 'tear',
        });
      }
      ensureLoop();
    },
    [enabled, ensureLoop]
  );

  return {
    canvasRef,
    burstSpark,
    puffDust,
    landingRing,
    floatText,
    shedTears,
  };
}
