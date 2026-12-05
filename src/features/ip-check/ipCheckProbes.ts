import { storageGet, storageSet } from '../../lib/cache';
import { fetchIpEcho, isPrivateOrLoopbackIp } from './ipCheckClient';
import { extractProbeGeoAndNetwork } from './ipCheckEnrich';
import type {
  AiSitePingResult,
  CustomCorsIpSource,
  SplitRouteProbeResult,
  WebRtcLeakResult,
} from './types';

export { extractProbeGeoAndNetwork };

export const IP_CHECK_CUSTOM_SOURCES_KEY = 'laly_radar_ip_check_sources_v1';

export interface BuiltinSplitProbeMeta {
  id: string;
  label: { zh: string; en: string };
  url: string;
  ipPath: string;
  countryPath?: string;
  orgPath?: string;
}

export const BUILTIN_SPLIT_PROBES: readonly BuiltinSplitProbeMeta[] = [
  { id: 'laly-echo', label: { zh: 'Laly CF 出口', en: 'Laly CF Exit' }, url: 'echo', ipPath: 'ip', countryPath: 'countryCode' },
  { id: 'ipify-v4', label: { zh: 'ipify IPv4', en: 'ipify IPv4' }, url: 'https://api.ipify.org?format=json', ipPath: 'ip' },
  { id: 'ipify-v64', label: { zh: 'ipify 双栈', en: 'ipify v4/v6' }, url: 'https://api64.ipify.org?format=json', ipPath: 'ip' },
  { id: 'ipwho', label: { zh: 'ipwho.is 海外', en: 'ipwho.is Intl' }, url: 'https://ipwho.is/', ipPath: 'ip', countryPath: 'country_code', orgPath: 'connection.org' },
  { id: 'ipsb', label: { zh: 'ip.sb 海外', en: 'ip.sb Intl' }, url: 'https://api.ip.sb/geoip', ipPath: 'ip', countryPath: 'country_code', orgPath: 'organization' },
  { id: 'ipinfo', label: { zh: 'ipinfo.io 免Key', en: 'ipinfo.io Free' }, url: 'https://ipinfo.io/json', ipPath: 'ip', countryPath: 'country', orgPath: 'org' },
  { id: 'geojs', label: { zh: 'GeoJS 海外', en: 'GeoJS Intl' }, url: 'https://get.geojs.io/v1/ip/geo.json', ipPath: 'ip', countryPath: 'country_code', orgPath: 'organization_name' },
  { id: 'ipip-cn', label: { zh: 'ipip.net 国内直连', en: 'ipip.net CN Direct' }, url: 'https://myip.ipip.net/json', ipPath: 'data.ip' },
];

export const AI_PING_TARGETS: readonly { id: string; label: string; url: string }[] = [
  { id: 'openai', label: 'OpenAI', url: 'https://chatgpt.com/favicon.ico' },
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/favicon.ico' },
  { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/favicon.ico' },
  { id: 'grok', label: 'Grok', url: 'https://grok.com/favicon.ico' },
  { id: 'github', label: 'GitHub', url: 'https://github.com/favicon.ico' },
  { id: 'cloudflare', label: 'Cloudflare', url: 'https://www.cloudflare.com/favicon.ico' },
];

export function extractDotPath(obj: unknown, dotPath: string): string {
  const parts = dotPath.split('.').map((p) => p.trim()).filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object') return '';
    cur = (cur as Record<string, unknown>)[part];
  }
  return typeof cur === 'string' || typeof cur === 'number' ? String(cur).trim() : '';
}

export function sanitizeCustomIpSources(raw: unknown): CustomCorsIpSource[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomCorsIpSource[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const url = typeof s.url === 'string' ? s.url.trim() : '';
    if (!url.startsWith('https://')) continue;
    out.push({
      id: typeof s.id === 'string' && s.id ? s.id : `custom-${out.length + 1}`,
      name: typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 32) : 'Custom CORS',
      url,
      ipPath: typeof s.ipPath === 'string' && s.ipPath.trim() ? s.ipPath.trim() : 'ip',
      countryPath: typeof s.countryPath === 'string' ? s.countryPath.trim() : undefined,
      orgPath: typeof s.orgPath === 'string' ? s.orgPath.trim() : undefined,
      authHeaderName: typeof s.authHeaderName === 'string' ? s.authHeaderName.trim() : undefined,
      authHeaderValue: typeof s.authHeaderValue === 'string' ? s.authHeaderValue.trim() : undefined,
      enabled: s.enabled !== false,
    });
  }
  return out;
}

export async function loadCustomIpSources(): Promise<CustomCorsIpSource[]> {
  return sanitizeCustomIpSources(await storageGet<unknown>(IP_CHECK_CUSTOM_SOURCES_KEY));
}

export async function saveCustomIpSources(sources: CustomCorsIpSource[]): Promise<CustomCorsIpSource[]> {
  const sanitized = sanitizeCustomIpSources(sources);
  await storageSet(IP_CHECK_CUSTOM_SOURCES_KEY, sanitized);
  return sanitized;
}

function linkAbort(parent: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('timeout'), timeoutMs);
  const onParent = () => ctrl.abort('parent');
  parent?.addEventListener('abort', onParent, { once: true });
  return {
    signal: ctrl.signal,
    cleanup: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', onParent);
    },
  };
}

export async function runWebRtcLeakProbe(exitIp: string | null, signal?: AbortSignal): Promise<WebRtcLeakResult> {
  const checkedAt = new Date().toISOString();
  if (typeof RTCPeerConnection === 'undefined') {
    return {
      status: 'unsupported',
      localIps: [],
      publicIps: [],
      publicIpv6: [],
      localIpv6: [],
      mdnsHosts: [],
      srflxMismatch: false,
      checkedAt,
    };
  }
  return new Promise<WebRtcLeakResult>((resolve) => {
    const localSet = new Set<string>();
    const publicSet = new Set<string>();
    const publicV6Set = new Set<string>();
    const localV6Set = new Set<string>();
    const mdnsSet = new Set<string>();
    let pc: RTCPeerConnection | null = null;
    let settled = false;

    const finish = (statusOverride?: WebRtcLeakResult['status']) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      try {
        pc?.close();
      } catch {
        // ignore close errors
      }
      pc = null;
      const localIps = [...localSet];
      const publicIps = [...publicSet];
      const publicIpv6 = [...publicV6Set];
      const localIpv6 = [...localV6Set];
      const mdnsHosts = [...mdnsSet];
      const srflxMismatch = Boolean(
        exitIp && [...publicIps, ...publicIpv6].some((p) => p !== exitIp)
      );
      const status =
        statusOverride ?? (srflxMismatch || localIps.length > 0 || localIpv6.length > 0 ? 'leak' : 'clean');
      resolve({ status, localIps, publicIps, publicIpv6, localIpv6, mdnsHosts, srflxMismatch, checkedAt });
    };

    const onAbort = () => finish('timeout');
    const timer = setTimeout(() => finish(), 2400);
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      pc.createDataChannel('laly-rtc-probe');
      pc.onicecandidate = (ev) => {
        if (!ev.candidate?.candidate) {
          finish();
          return;
        }
        const cand = ev.candidate.candidate;
        const mdnsMatches = cand.match(/[a-z0-9-]+\.local\b/gi) ?? [];
        for (const host of mdnsMatches) mdnsSet.add(host.toLowerCase());
        const matches = cand.match(/(?:\d{1,3}\.){3}\d{1,3}|[0-9a-f:]{6,}:[0-9a-f:]+/gi) ?? [];
        for (const ip of matches) {
          const isV6 = ip.includes(':');
          if (isPrivateOrLoopbackIp(ip)) {
            if (isV6) localV6Set.add(ip);
            else localSet.add(ip);
          } else if (ip.includes('.') || isV6) {
            if (isV6) publicV6Set.add(ip);
            else publicSet.add(ip);
          }
        }
      };
      void pc
        .createOffer()
        .then((offer) => pc?.setLocalDescription(offer))
        .catch(() => finish('error'));
    } catch {
      finish('error');
    }
  });
}

export async function runAiConnectivityProbes(signal?: AbortSignal): Promise<AiSitePingResult[]> {
  return Promise.all(
    AI_PING_TARGETS.map(async (target): Promise<AiSitePingResult> => {
      const { signal: localSig, cleanup } = linkAbort(signal, 4000);
      const started = performance.now();
      try {
        await fetch(target.url, { mode: 'no-cors', cache: 'no-store', signal: localSig });
        return {
          id: target.id,
          label: target.label,
          url: target.url,
          status: 'ok',
          latencyMs: Math.max(1, Math.round(performance.now() - started)),
        };
      } catch {
        return {
          id: target.id,
          label: target.label,
          url: target.url,
          status: localSig.aborted ? 'timeout' : 'error',
          latencyMs: null,
        };
      } finally {
        cleanup();
      }
    })
  );
}

async function probeJsonEndpoint(
  cfg: {
    id: string;
    label: string;
    origin: SplitRouteProbeResult['origin'];
    url: string;
    ipPath: string;
    countryPath?: string;
    orgPath?: string;
    headers?: Record<string, string>;
  },
  signal?: AbortSignal
): Promise<SplitRouteProbeResult> {
  const { signal: localSig, cleanup } = linkAbort(signal, 4500);
  const started = performance.now();
  try {
    const res = await fetch(cfg.url, { method: 'GET', cache: 'no-store', headers: cfg.headers, signal: localSig });
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    if (!res.ok) {
      return { id: cfg.id, label: cfg.label, origin: cfg.origin, status: 'error', ip: '', latencyMs, errorText: `HTTP ${res.status}` };
    }
    const json = await res.json();
    const ip = extractDotPath(json, cfg.ipPath);
    if (!ip) {
      return { id: cfg.id, label: cfg.label, origin: cfg.origin, status: 'error', ip: '', latencyMs, errorText: 'No IP field' };
    }
    const extra = cfg.origin === 'builtin_cors' ? extractProbeGeoAndNetwork(cfg.id, json) : {};
    const countryCode =
      (cfg.countryPath ? extractDotPath(json, cfg.countryPath) : '') || extra.geo?.country_code || undefined;
    const ispOrOrg =
      (cfg.orgPath ? extractDotPath(json, cfg.orgPath) : '') || extra.network?.isp || extra.network?.org || undefined;
    return {
      id: cfg.id,
      label: cfg.label,
      origin: cfg.origin,
      status: 'ok',
      ip,
      countryCode,
      ispOrOrg,
      geo: extra.geo,
      network: extra.network,
      latencyMs,
    };
  } catch (err) {
    return {
      id: cfg.id,
      label: cfg.label,
      origin: cfg.origin,
      status: localSig.aborted ? 'timeout' : 'error',
      ip: '',
      latencyMs: null,
      errorText: err instanceof Error ? err.message : 'CORS / Network failed',
    };
  } finally {
    cleanup();
  }
}

export async function runSplitRouteProbes(opts: {
  lang: 'zh' | 'en';
  enabledBuiltins: Record<string, boolean>;
  customSources: CustomCorsIpSource[];
  signal?: AbortSignal;
}): Promise<SplitRouteProbeResult[]> {
  const tasks: Promise<SplitRouteProbeResult>[] = [];
  for (const b of BUILTIN_SPLIT_PROBES) {
    if (opts.enabledBuiltins[b.id] === false) continue;
    if (b.id === 'laly-echo') {
      tasks.push(
        fetchIpEcho(opts.signal)
          .then((r) => ({
            id: b.id,
            label: b.label[opts.lang],
            origin: 'backend_echo' as const,
            status: 'ok' as const,
            ip: r.ip,
            countryCode: r.countryCode,
            echoHeaders: r.headers,
            latencyMs: r.latencyMs,
          }))
          .catch((e) => ({ id: b.id, label: b.label[opts.lang], origin: 'backend_echo' as const, status: 'error' as const, ip: '', latencyMs: null, errorText: e instanceof Error ? e.message : 'Failed' }))
      );
    } else {
      tasks.push(
        probeJsonEndpoint({ id: b.id, label: b.label[opts.lang], origin: 'builtin_cors', url: b.url, ipPath: b.ipPath, countryPath: b.countryPath, orgPath: b.orgPath }, opts.signal)
      );
    }
  }
  for (const c of opts.customSources) {
    if (!c.enabled) continue;
    const headers = c.authHeaderName && c.authHeaderValue ? { [c.authHeaderName]: c.authHeaderValue } : undefined;
    tasks.push(
      probeJsonEndpoint({ id: c.id, label: c.name, origin: 'custom_cors', url: c.url, ipPath: c.ipPath, countryPath: c.countryPath, orgPath: c.orgPath, headers }, opts.signal)
    );
  }
  return Promise.all(tasks);
}

export async function testCustomIpSource(src: CustomCorsIpSource, signal?: AbortSignal): Promise<SplitRouteProbeResult> {
  const headers = src.authHeaderName && src.authHeaderValue ? { [src.authHeaderName]: src.authHeaderValue } : undefined;
  return probeJsonEndpoint({ id: src.id, label: src.name, origin: 'custom_cors', url: src.url, ipPath: src.ipPath, countryPath: src.countryPath, orgPath: src.orgPath, headers }, signal);
}
