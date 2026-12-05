import type { BrowserEnvSnapshotData } from './types';

const CN_FONTS = [
  'SimSun',
  'SimHei',
  'Microsoft YaHei',
  'Microsoft JhengHei',
  'PingFang SC',
  'STHeiti',
  'FangSong',
  'KaiTi',
] as const;

const MAC_ONLY_FONTS = ['PingFang SC', 'PingFang TC', 'Helvetica Neue', 'Optima', 'Brush Script MT'] as const;
const LINUX_ONLY_FONTS = ['Ubuntu', 'DejaVu Sans', 'Liberation Sans', 'Noto Sans CJK SC'] as const;

function fnv1aHex(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function detectInstalledFonts(candidates: readonly string[]): string[] {
  if (typeof document === 'undefined') return [];
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    const sample = 'mmmmmmmmmmlli1WW你好';
    const bases = ['monospace', 'sans-serif', 'serif'] as const;
    const baseWidths = bases.map((b) => {
      ctx.font = `72px ${b}`;
      return ctx.measureText(sample).width;
    });
    return candidates.filter((font) =>
      bases.some((b, idx) => {
        ctx.font = `72px "${font}", ${b}`;
        return Math.abs(ctx.measureText(sample).width - baseWidths[idx]) > 0.2;
      })
    );
  } catch {
    return [];
  }
}

function probeCanvasHashes(): { hashes: string[]; stable: boolean } {
  if (typeof document === 'undefined') return { hashes: [], stable: true };
  try {
    const hashes: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const c = document.createElement('canvas');
      c.width = 220;
      c.height = 44;
      const ctx = c.getContext('2d');
      if (!ctx) return { hashes: [], stable: true };
      ctx.fillStyle = '#f4ede2';
      ctx.fillRect(0, 0, 220, 44);
      ctx.fillStyle = '#285a40';
      ctx.font = '14px sans-serif';
      ctx.fillText('LalyRadar-FP-Check-2026', 8, 22);
      ctx.beginPath();
      ctx.arc(180, 22, 12, 0, Math.PI * 1.5);
      ctx.strokeStyle = '#c8603a';
      ctx.stroke();
      hashes.push(fnv1aHex(c.toDataURL()));
    }
    const stable = hashes.length > 0 && hashes.every((h) => h === hashes[0]);
    return { hashes, stable };
  } catch {
    return { hashes: [], stable: true };
  }
}

function probeWebGlInfo(): { vendor: string; renderer: string } {
  if (typeof document === 'undefined') return { vendor: '', renderer: '' };
  try {
    const c = document.createElement('canvas');
    const gl =
      (c.getContext('webgl') as WebGLRenderingContext | null) ||
      (c.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return { vendor: '', renderer: '' };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '') : String(gl.getParameter(gl.VENDOR) || '');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { vendor, renderer };
  } catch {
    return { vendor: '', renderer: '' };
  }
}

async function probeAudioCheck(): Promise<{ supported: boolean; stable: boolean }> {
  if (typeof window === 'undefined') return { supported: false, stable: true };
  const OfflineCtx =
    (window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!OfflineCtx) {
    return { supported: typeof AudioContext !== 'undefined', stable: true };
  }
  try {
    const runOnce = () =>
      new Promise<string>((resolve) => {
        const timer = setTimeout(() => resolve('timeout'), 400);
        try {
          const ctx = new OfflineCtx(1, 2048, 44100);
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = 1000;
          osc.connect(ctx.destination);
          osc.start(0);
          void ctx.startRendering().then((buf) => {
            clearTimeout(timer);
            const ch = buf.getChannelData(0);
            let acc = 0;
            for (let i = 500; i < Math.min(ch.length, 600); i += 1) acc += Math.abs(ch[i]);
            resolve(acc.toFixed(6));
          });
        } catch {
          clearTimeout(timer);
          resolve('err');
        }
      });
    const [a, b] = await Promise.all([runOnce(), runOnce()]);
    if (a === 'timeout' || a === 'err') return { supported: true, stable: true };
    return { supported: true, stable: a === b };
  } catch {
    return { supported: false, stable: true };
  }
}

function measureRafInterval(): Promise<number | null> {
  if (typeof requestAnimationFrame === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const stamps: number[] = [];
    const safety = setTimeout(() => resolve(null), 450);
    const step = (ts: number) => {
      stamps.push(ts);
      if (stamps.length >= 7) {
        clearTimeout(safety);
        const deltas: number[] = [];
        for (let i = 1; i < stamps.length; i += 1) {
          deltas.push(stamps[i] - stamps[i - 1]);
        }
        deltas.sort((x, y) => x - y);
        const median = deltas[Math.floor(deltas.length / 2)] ?? null;
        resolve(median !== null ? Math.round(median * 100) / 100 : null);
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function parseUaInfo(ua: string): {
  browser: BrowserEnvSnapshotData['uaBrowser'];
  major: number | null;
} {
  if (/Edg\/(\d+)/i.test(ua)) {
    return { browser: 'edge', major: Number(ua.match(/Edg\/(\d+)/i)?.[1]) || null };
  }
  if (/Firefox\/(\d+)/i.test(ua)) {
    return { browser: 'firefox', major: Number(ua.match(/Firefox\/(\d+)/i)?.[1]) || null };
  }
  if (/Chrome\/(\d+)/i.test(ua)) {
    return { browser: 'chrome', major: Number(ua.match(/Chrome\/(\d+)/i)?.[1]) || null };
  }
  if (/Safari\/(\d+)/i.test(ua) && /Version\/(\d+)/i.test(ua)) {
    return { browser: 'safari', major: Number(ua.match(/Version\/(\d+)/i)?.[1]) || null };
  }
  return { browser: 'unknown', major: null };
}

function probeModernApis(): { supported: number; total: number; missing: string[]; inferredMinMajor: number | null } {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as Record<string, unknown>) : {};
  const g = globalThis as unknown as Record<string, unknown>;
  const checks: [string, boolean][] = [
    ['WebAuthn', typeof PublicKeyCredential !== 'undefined'],
    ['Credentials', 'credentials' in nav],
    ['WakeLock', 'wakeLock' in nav],
    ['Permissions', 'permissions' in nav],
    ['Clipboard', 'clipboard' in nav],
    ['BroadcastChannel', typeof BroadcastChannel !== 'undefined'],
    ['SharedWorker', typeof SharedWorker !== 'undefined'],
    ['WebAssembly', typeof WebAssembly !== 'undefined'],
    ['WebGPU', 'gpu' in nav],
    ['CompressionStream', typeof CompressionStream !== 'undefined'],
    ['randomUUID', typeof g.crypto === 'object' && g.crypto !== null && typeof (g.crypto as Crypto).randomUUID === 'function'],
    ['structuredClone', typeof structuredClone === 'function'],
    ['AbortSignal.timeout', typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'],
    ['AbortSignal.any', typeof AbortSignal !== 'undefined' && typeof (AbortSignal as unknown as Record<string, unknown>).any === 'function'],
    ['Promise.withResolvers', typeof (Promise as unknown as Record<string, unknown>).withResolvers === 'function'],
    ['Array.toSorted', typeof (Array.prototype as unknown as Record<string, unknown>).toSorted === 'function'],
    ['Object.groupBy', typeof (Object as unknown as Record<string, unknown>).groupBy === 'function'],
    ['Set.intersection', typeof (Set.prototype as unknown as Record<string, unknown>).intersection === 'function'],
    ['URL.canParse', typeof URL !== 'undefined' && typeof (URL as unknown as Record<string, unknown>).canParse === 'function'],
    ['IndexedDB', typeof indexedDB !== 'undefined'],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);

  let inferredMinMajor: number | null = null;
  const milestones: [boolean, number][] = [
    [checks[17][1], 122],
    [checks[18][1], 120],
    [checks[14][1], 119],
    [checks[16][1], 117],
    [checks[13][1], 116],
    [checks[15][1], 110],
    [checks[12][1], 103],
  ];
  for (const [ok, ver] of milestones) {
    if (ok) {
      inferredMinMajor = ver;
      break;
    }
  }
  return { supported: checks.length - missing.length, total: checks.length, missing, inferredMinMajor };
}

function collectVoiceProfile(): {
  count: number;
  top: string | null;
  distribution: Record<string, number>;
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { count: 0, top: null, distribution: {} };
  }
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    const dist: Record<string, number> = {};
    for (const v of voices) {
      const parts = String(v.lang || '').split(/[-_]/);
      const region = parts.length >= 2 && /^[a-z]{2}$/i.test(parts[1]) ? parts[1].toUpperCase() : '';
      if (region) dist[region] = (dist[region] ?? 0) + 1;
    }
    const sorted = Object.entries(dist).sort((a, b) => b[1] - a[1]);
    return { count: voices.length, top: sorted[0]?.[0] ?? null, distribution: dist };
  } catch {
    return { count: 0, top: null, distribution: {} };
  }
}

function detectAutomationGlobals(): string[] {
  if (typeof window === 'undefined') return [];
  const hits: string[] = [];
  const winRec = window as unknown as Record<string, unknown>;
  for (const key of ['__playwright', '__puppeteer', '__webdriver_evaluate', '__selenium_unwrapped', 'callPhantom']) {
    if (key in winRec) hits.push(key);
  }
  for (const key of Object.keys(winRec)) {
    if (key.startsWith('cdc_') || key.startsWith('$cdc_')) hits.push(key);
  }
  return hits.slice(0, 6);
}

/** Collect a comprehensive zero-permission browser fingerprint snapshot on user demand. */
export async function collectBrowserEnvSnapshot(): Promise<BrowserEnvSnapshotData> {
  const nav = typeof navigator !== 'undefined' ? navigator : ({} as Partial<Navigator>);
  const ua = nav.userAgent || '';
  const uaInfo = parseUaInfo(ua);
  const intlOpts =
    typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions() : ({} as Intl.ResolvedDateTimeFormatOptions);
  const timeZone = intlOpts.timeZone || 'UTC';
  const tzOffsetMin = new Date().getTimezoneOffset();
  const languages =
    Array.isArray(nav.languages) && nav.languages.length > 0
      ? [...nav.languages]
      : nav.language
        ? [nav.language]
        : ['en-US'];

  let currencySample = '';
  try {
    currencySample = new Intl.NumberFormat(intlOpts.locale || languages[0], {
      style: 'currency',
      currency: languages[0]?.toLowerCase().startsWith('zh') ? 'CNY' : 'USD',
    }).format(1234.5);
  } catch {
    currencySample = '1,234.50';
  }

  const voices = collectVoiceProfile();
  const webgl = probeWebGlInfo();
  const canvas = probeCanvasHashes();
  const apis = probeModernApis();
  const [audio, rafIntervalMs, est] = await Promise.all([
    probeAudioCheck(),
    measureRafInterval(),
    nav.storage?.estimate ? nav.storage.estimate().catch(() => null) : Promise.resolve(null),
  ]);

  const scr = typeof screen !== 'undefined' ? screen : null;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  return {
    collectedAt: new Date().toISOString(),
    ua,
    platform: nav.platform || '',
    uaBrowser: uaInfo.browser,
    uaMajorVersion: uaInfo.major,
    inferredMinChromeMajor: apis.inferredMinMajor,
    timeZone,
    tzOffsetMin,
    languages,
    intlLocale: intlOpts.locale || languages[0] || '',
    calendar: intlOpts.calendar || 'gregory',
    numberingSystem: intlOpts.numberingSystem || 'latn',
    currencySample,
    voiceCount: voices.count,
    voiceTop: voices.top,
    voiceDistribution: voices.distribution,
    cnFontsDetected: detectInstalledFonts(CN_FONTS),
    macFontsDetected: detectInstalledFonts(MAC_ONLY_FONTS),
    linuxFontsDetected: detectInstalledFonts(LINUX_ONLY_FONTS),
    screenText: scr ? `${scr.width}x${scr.height}@${dpr}x${scr.colorDepth}` : '--',
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    memoryGb: typeof (nav as unknown as { deviceMemory?: number }).deviceMemory === 'number'
      ? (nav as unknown as { deviceMemory: number }).deviceMemory
      : null,
    maxTouchPoints: typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0,
    webglVendor: webgl.vendor,
    webglRenderer: webgl.renderer,
    webgpuSupported: 'gpu' in nav,
    canvasHashes: canvas.hashes,
    canvasStable: canvas.stable,
    audioSupported: audio.supported,
    audioStable: audio.stable,
    webdriver: Boolean(nav.webdriver),
    hasWindowChrome: typeof window !== 'undefined' && 'chrome' in window,
    automationGlobals: detectAutomationGlobals(),
    rafIntervalMs,
    apiSupportedCount: apis.supported,
    apiTotalCount: apis.total,
    missingApis: apis.missing,
    storageQuotaMb: est?.quota ? Math.round(est.quota / (1024 * 1024)) : null,
    cookieEnabled: nav.cookieEnabled !== false,
    indexedDb: typeof indexedDB !== 'undefined',
    serviceWorker: 'serviceWorker' in nav,
    pdfViewerEnabled: Boolean((nav as unknown as { pdfViewerEnabled?: boolean }).pdfViewerEnabled),
  };
}
