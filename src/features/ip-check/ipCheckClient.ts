import { PROVIDER_DISPLAY_NAMES, formatAsn } from './ipCheckLocalize';
import type {
  EchoHeadersSnapshot,
  IpCheckApiError,
  IpCheckData,
  IpCheckErrorCode,
  IpCheckMeta,
  IpCheckMode,
  IpCheckProviderItem,
  IpCheckQuota,
  IpCheckRisk,
  IpProviderStatus,
  IpRiskGrade,
} from './types';

export { formatAsn };

export const IP_CHECK_ECHO_URL = 'https://lalyvip.com/deal/api/ip-check/echo';
export const IP_CHECK_API_URL = 'https://lalyvip.com/deal/api/ip-check';

const PROVIDER_STATUSES = new Set<IpProviderStatus>([
  'ok',
  'budget_capped',
  'skipped',
  'timeout',
  'unconfigured',
  'rate_limited',
  'error',
]);

const RISK_GRADES = new Set<IpRiskGrade>(['clean', 'low', 'medium', 'high', 'unknown']);

const TOP_LEVEL_RISK_FLAGS = [
  'is_vpn',
  'is_proxy',
  'is_tor',
  'is_datacenter',
  'is_hosting',
  'is_mobile',
  'is_abuser',
  'is_bogon',
  'is_crawler',
  'is_relay',
] as const;

function asRecord(val: unknown): Record<string, unknown> { return val && typeof val === 'object' ? (val as Record<string, unknown>) : {}; }
function asStr(val: unknown, fallback = ''): string { return typeof val === 'string' ? val : fallback; }
function asNumOrNull(val: unknown): number | null { return typeof val === 'number' && Number.isFinite(val) ? val : null; }

function normalizeFlags(rawFlags: unknown): string[] {
  if (Array.isArray(rawFlags)) {
    return rawFlags.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  }
  if (rawFlags && typeof rawFlags === 'object') {
    return Object.entries(rawFlags as Record<string, unknown>)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([key]) => key);
  }
  return [];
}

function toProviderStatus(val: unknown, fallback: IpProviderStatus = 'error'): IpProviderStatus {
  const s = asStr(val) as IpProviderStatus;
  return PROVIDER_STATUSES.has(s) ? s : fallback;
}

function sanitizeWeights(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRisk(rawRisk: unknown, providers: IpCheckProviderItem[]): IpCheckRisk | null {
  if (!rawRisk || typeof rawRisk !== 'object') return null;
  const r = asRecord(rawRisk);
  const rawGrade = (asStr(r.grade) || asStr(r.risk_level) || 'unknown') as IpRiskGrade;
  const grade = RISK_GRADES.has(rawGrade) ? rawGrade : 'unknown';
  const hints = Array.isArray(r.ai_risk_hints)
    ? r.ai_risk_hints.filter((item): item is string => typeof item === 'string')
    : [];
  const rawConfidence = r.confidence;
  const confidence =
    typeof rawConfidence === 'number' || typeof rawConfidence === 'string' ? rawConfidence : null;

  const flagSet = new Set<string>(normalizeFlags(r.flags));
  for (const key of TOP_LEVEL_RISK_FLAGS) {
    if (r[key] === true) flagSet.add(key);
  }

  let abuseReports = asNumOrNull(r.abuse_reports);
  if (abuseReports === null) {
    const abuseProvider = providers.find((p) => p.id === 'abuseipdb');
    abuseReports = asNumOrNull(abuseProvider?.summary?.total_reports);
  }

  return {
    score: asNumOrNull(r.score) ?? asNumOrNull(r.risk_score),
    purity_score: asNumOrNull(r.purity_score),
    grade,
    confidence,
    sources_used: asNumOrNull(r.sources_used),
    weights_applied: sanitizeWeights(r.weights_applied),
    flags: [...flagSet],
    abuse_reports: abuseReports,
    ai_risk_hints: hints,
  };
}

function asObjOrUndef(val: unknown): Record<string, unknown> | undefined {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : undefined;
}

function sanitizeProviders(rawSources: unknown, rawProviders: unknown): IpCheckProviderItem[] {
  const providerMap: Record<string, Record<string, unknown>> = {};
  if (rawProviders && typeof rawProviders === 'object' && !Array.isArray(rawProviders)) {
    for (const [k, v] of Object.entries(rawProviders as Record<string, unknown>)) {
      if (v && typeof v === 'object') providerMap[k] = asRecord(v);
    }
  }

  const list =
    Array.isArray(rawSources) && rawSources.length > 0
      ? rawSources
      : Array.isArray(rawProviders)
        ? rawProviders
        : null;

  if (list) {
    return list.map((entry, idx) => {
      const p = asRecord(entry);
      const id = asStr(p.provider) || asStr(p.id) || `provider-${idx}`;
      const mapped = providerMap[id];
      const status = toProviderStatus(
        p.detail_status,
        toProviderStatus(mapped?.status, toProviderStatus(p.status))
      );
      return {
        id,
        name: asStr(p.name) || PROVIDER_DISPLAY_NAMES[id] || undefined,
        status,
        cached: typeof p.cached === 'boolean' ? p.cached : undefined,
        latency_ms: asNumOrNull(p.latency_ms) ?? asNumOrNull(p.elapsed_ms) ?? asNumOrNull(mapped?.elapsed_ms),
        score: asNumOrNull(p.score) ?? asNumOrNull(mapped?.score),
        detail: asStr(p.error) || asStr(p.detail) || asStr(mapped?.detail) || asStr(p.reason) || undefined,
        summary: asObjOrUndef(p.summary) ?? asObjOrUndef(mapped?.detail) ?? asObjOrUndef(p.detail),
      };
    });
  }

  return Object.entries(providerMap).map(([id, p]) => ({
    id,
    name: asStr(p.name) || PROVIDER_DISPLAY_NAMES[id] || undefined,
    status: toProviderStatus(p.status),
    cached: typeof p.cached === 'boolean' ? p.cached : undefined,
    latency_ms: asNumOrNull(p.latency_ms) ?? asNumOrNull(p.elapsed_ms),
    score: asNumOrNull(p.score),
    detail: asStr(p.error) || asStr(p.detail) || asStr(p.reason) || undefined,
    summary: asObjOrUndef(p.summary) ?? asObjOrUndef(p.detail),
  }));
}

function sanitizeQuota(rawQuota: unknown): IpCheckQuota | null {
  if (!rawQuota || typeof rawQuota !== 'object') return null;
  const q = asRecord(rawQuota);
  const remaining = asNumOrNull(q.remaining);
  const limit = asNumOrNull(q.limit);
  if (remaining === null || limit === null) return null;
  return { tier: asStr(q.tier, 'guest'), remaining, limit, window: asStr(q.window, 'day') };
}

function sanitizeMeta(rawMeta: unknown, parsedProviders: IpCheckProviderItem[]): IpCheckMeta | null {
  if (!rawMeta || typeof rawMeta !== 'object') return null;
  const m = asRecord(rawMeta);
  const okCount = parsedProviders.filter((p) => p.status === 'ok').length;
  const providers_ok = asNumOrNull(m.providers_ok) ?? okCount;
  const providers_total = asNumOrNull(m.providers_total) ?? parsedProviders.length;
  const degraded =
    typeof m.degraded === 'boolean'
      ? m.degraded
      : parsedProviders.length > 0 && providers_ok < parsedProviders.length;
  return {
    providers_ok,
    providers_total,
    degraded,
    elapsed_ms: asNumOrNull(m.elapsed_ms) ?? 0,
    quota: sanitizeQuota(m.quota),
  };
}

function pickNetworkType(...candidates: unknown[]): string {
  for (const c of candidates) {
    const s = asStr(c).trim();
    if (s && s.toLowerCase() !== 'unknown') return s;
  }
  return 'unknown';
}

function sanitizeData(rawData: unknown, rawMeta?: unknown): IpCheckData | null {
  if (!rawData || typeof rawData !== 'object') return null;
  const d = asRecord(rawData);
  const ip = asStr(d.ip);
  if (!ip) return null;
  const net = asRecord(d.network);
  const asnObj = asRecord(d.asn);
  const geo = asRecord(d.geo);
  const metaRec = asRecord(rawMeta);
  const quotaRec = asRecord(metaRec.quota);
  const rawCache = d.cache && typeof d.cache === 'object' ? asRecord(d.cache) : null;
  const cache = rawCache
    ? { hit: Boolean(rawCache.hit), ttl_sec: asNumOrNull(rawCache.ttl_sec) ?? undefined }
    : typeof d.cached === 'boolean' || typeof metaRec.cached === 'boolean'
      ? {
          hit: Boolean(d.cached ?? metaRec.cached),
          ttl_sec: asNumOrNull(quotaRec.cache_ttl_seconds) ?? undefined,
        }
      : null;

  const providers = sanitizeProviders(d.sources, d.providers);

  return {
    ip,
    ip_version: d.ip_version === 6 ? 6 : 4,
    is_self: d.is_self !== false,
    mode: d.mode === 'deep' ? 'deep' : 'basic',
    checked_at: asStr(d.checked_at, new Date().toISOString()),
    rdns: asStr(d.rdns) || null,
    cache,
    network: {
      asn: formatAsn(net.asn) || formatAsn(asnObj.asn),
      org: asStr(asnObj.org) || asStr(net.as_name) || asStr(net.org),
      isp: asStr(net.isp) || asStr(asnObj.isp),
      domain: asStr(net.as_domain) || asStr(asnObj.domain) || asStr(net.domain) || undefined,
      route: asStr(asnObj.route) || asStr(net.route) || undefined,
      type: pickNetworkType(asnObj.network_type, net.usage_type, net.type),
      usage_type: asStr(net.usage_type) || undefined,
    },
    geo: {
      country_code: asStr(geo.country_code),
      country: asStr(geo.country),
      continent: asStr(geo.continent) || undefined,
      region: asStr(geo.region),
      city: asStr(geo.city),
      postal: asStr(geo.postal) || undefined,
      timezone: asStr(geo.timezone),
      latitude: asNumOrNull(geo.latitude),
      longitude: asNumOrNull(geo.longitude),
    },
    risk: sanitizeRisk(d.risk, providers),
    providers,
  };
}

function mapErrorCode(httpStatus: number, rawCode: string): IpCheckErrorCode {
  if (rawCode === 'INVALID_IP_TARGET' || httpStatus === 400) return 'INVALID_IP_TARGET';
  if (rawCode === 'UNAUTHORIZED' || httpStatus === 401) return 'UNAUTHORIZED';
  if (rawCode === 'QUOTA_EXCEEDED') return 'QUOTA_EXCEEDED';
  if (rawCode === 'RATE_LIMITED' || httpStatus === 429) return 'RATE_LIMITED';
  if (httpStatus >= 500) return 'SERVER_ERROR';
  return 'UNKNOWN';
}

export type ParsedIpCheckResponse =
  | { ok: true; data: IpCheckData; meta: IpCheckMeta | null }
  | { ok: false; error: IpCheckApiError };

export function parseIpCheckEnvelope(httpStatus: number, raw: unknown): ParsedIpCheckResponse {
  const env = asRecord(raw);
  if (httpStatus >= 200 && httpStatus < 300 && env.ok === true) {
    const data = sanitizeData(env.data, env.meta);
    if (data) {
      return { ok: true, data, meta: sanitizeMeta(env.meta, data.providers) };
    }
  }
  const errObj = asRecord(env.error);
  const rawCode = asStr(errObj.code);
  const retryAfter = asNumOrNull(errObj.retry_after) ?? undefined;
  return {
    ok: false,
    error: {
      code: mapErrorCode(httpStatus, rawCode),
      message: asStr(errObj.message) || `HTTP ${httpStatus}`,
      retry_after: retryAfter,
      httpStatus,
    },
  };
}

export async function fetchIpEcho(signal?: AbortSignal): Promise<{
  ip: string;
  countryCode?: string;
  headers?: EchoHeadersSnapshot;
  latencyMs: number;
}> {
  const started = performance.now();
  const res = await fetch(IP_CHECK_ECHO_URL, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const body = asRecord(await res.json());
  const payload = body.ok === true && body.data ? asRecord(body.data) : body;
  const ip = asStr(payload.ip);
  if (!ip) throw new Error('Missing ip in echo payload');
  const rawH = payload.headers && typeof payload.headers === 'object' ? asRecord(payload.headers) : null;
  const headers: EchoHeadersSnapshot | undefined = rawH
    ? {
        user_agent: asStr(rawH.user_agent) || undefined,
        sec_ch_ua: asStr(rawH.sec_ch_ua) || undefined,
        sec_ch_ua_platform: asStr(rawH.sec_ch_ua_platform) || undefined,
        accept_language: asStr(rawH.accept_language) || undefined,
        forwarded: asStr(rawH.forwarded) || undefined,
        via: asStr(rawH.via) || undefined,
      }
    : undefined;
  return {
    ip,
    countryCode: asStr(payload.country_code) || undefined,
    headers,
    latencyMs,
  };
}

export async function fetchIpCheck(opts: {
  mode: IpCheckMode;
  ip?: string;
  accessToken?: string;
  signal?: AbortSignal;
}): Promise<ParsedIpCheckResponse> {
  const params = new URLSearchParams();
  params.set('mode', opts.mode);
  const trimmedIp = opts.ip?.trim();
  if (trimmedIp) {
    params.set('ip', trimmedIp);
  }
  const headers: Record<string, string> = {};
  if (opts.accessToken) {
    headers.Authorization = `Bearer ${opts.accessToken}`;
  }
  try {
    const res = await fetch(`${IP_CHECK_API_URL}?${params.toString()}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: opts.signal,
    });
    const json = await res.json().catch(() => null);
    return parseIpCheckEnvelope(res.status, json);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      ok: false,
      error: {
        code: 'NETWORK_ERROR',
        message: err instanceof Error ? err.message : 'Network error',
      },
    };
  }
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const s = ip.trim().toLowerCase();
  if (!s) return false;
  if (s === '::1' || s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe80:')) {
    return true;
  }
  const m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}
