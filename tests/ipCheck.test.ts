import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const mocked = {
    ...actual,
    useSyncExternalStore: <T>(_sub: unknown, getSnapshot: () => T) => getSnapshot(),
  };
  return { ...mocked, default: mocked };
});

import { KEEP_ALIVE_TAB_IDS } from '../src/store/workspaceSlice';
import {
  IP_CHECK_API_URL,
  fetchIpCheck,
  isPrivateOrLoopbackIp,
  parseIpCheckEnvelope,
} from '../src/features/ip-check/ipCheckClient';
import { evaluateAiEnvAudit } from '../src/features/ip-check/envAuditEngine';
import { evaluateEnvFingerprintReport } from '../src/features/ip-check/envScoreEngine';
import { enrichIpCheckData } from '../src/features/ip-check/ipCheckEnrich';
import {
  extractDotPath,
  extractProbeGeoAndNetwork,
  sanitizeCustomIpSources,
} from '../src/features/ip-check/ipCheckProbes';
import {
  DEFAULT_IP_CHECK_SITES,
  cloneDefaultIpCheckSites,
  normalizeSiteUrl,
  sanitizeIpCheckSites,
} from '../src/features/ip-check/ipCheckSitesStore';
import { resetIpCheckStoreForTest, useIpCheckStore } from '../src/features/ip-check/useIpCheckStore';
import { IpCheckView } from '../src/features/ip-check/IpCheckView';
import type { BrowserEnvSnapshotData, IpCheckData, SplitRouteProbeResult } from '../src/features/ip-check/types';

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const FEATURE_DIR = path.join(SRC_DIR, 'features', 'ip-check');

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

describe('ip-check static architecture & privacy guardrails', () => {
  it('enforces selector discipline, zero persist, <400 line modules, and zero background polling', () => {
    const files = walkFiles(FEATURE_DIR, ['.ts', '.tsx']);
    expect(files.length).toBeGreaterThanOrEqual(9);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/\buseIpCheckStore\s*\(\s*\)/);
      expect(content).not.toMatch(/zustand\/middleware/);
      expect(content).not.toMatch(/\bpersist\s*\(/);
      const lines = content.split(/\r?\n/).length;
      expect(lines, `${path.relative(ROOT_DIR, file)} exceeds 400 lines (${lines})`).toBeLessThan(400);
    }

    expect(new Set<string>(KEEP_ALIVE_TAB_IDS).has('ip-check')).toBe(false);

    const bgFiles = [
      path.join(SRC_DIR, 'background.ts'),
      ...walkFiles(path.join(SRC_DIR, 'background'), ['.ts', '.tsx']),
    ].filter((f) => fs.existsSync(f));
    for (const bg of bgFiles) {
      const text = fs.readFileSync(bg, 'utf8');
      expect(text).not.toMatch(/ip-check/);
    }
  });
});

describe('ip-check client contract, errors, AI audit & in-memory cache reuse', () => {
  beforeEach(() => {
    resetIpCheckStoreForTest();
  });

  afterEach(() => {
    resetIpCheckStoreForTest();
    vi.unstubAllGlobals();
  });

  it('parses frozen basic & deep envelopes cleanly and handles all provider statuses', () => {
    const parsed = parseIpCheckEnvelope(200, {
      ok: true,
      data: {
        ip: '203.0.113.9',
        ip_version: 4,
        is_self: true,
        mode: 'deep',
        checked_at: '2026-12-05T11:00:00Z',
        cache: { hit: true, ttl_sec: 1200 },
        network: { asn: 'AS17676', org: 'SoftBank', isp: 'SoftBank', type: 'residential' },
        geo: { country_code: 'JP', country: 'Japan', region: 'Tokyo', city: 'Tokyo', timezone: 'Asia/Tokyo' },
        risk: {
          score: 8,
          purity_score: 92,
          grade: 'clean',
          confidence: 0.95,
          flags: { proxy: false, isp: true },
          abuse_reports: 0,
          ai_risk_hints: ['Clean residential exit'],
        },
        providers: [
          { id: 'ipapi_is', status: 'ok', latency_ms: 140 },
          { id: 'scamalytics', status: 'budget_capped', detail: 'monthly threshold' },
          { id: 'ipregistry', status: 'skipped' },
          { id: 'proxycheck', status: 'timeout' },
          { id: 'abuseipdb', status: 'unconfigured' },
        ],
      },
      meta: {
        providers_ok: 1,
        providers_total: 5,
        degraded: true,
        elapsed_ms: 210,
        quota: { tier: 'guest', remaining: 2, limit: 3, window: 'day' },
      },
      error: null,
    });

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.ip).toBe('203.0.113.9');
      expect(parsed.data.risk?.purity_score).toBe(92);
      expect(parsed.data.risk?.flags).toEqual(['isp']);
      expect(parsed.data.providers.map((p) => p.status)).toEqual([
        'ok',
        'budget_capped',
        'skipped',
        'timeout',
        'unconfigured',
      ]);
      expect(parsed.meta?.quota).toEqual({ tier: 'guest', remaining: 2, limit: 3, window: 'day' });
    }
  });

  it('handles 400 INVALID_IP_TARGET, 401 UNAUTHORIZED, 429 QUOTA_EXCEEDED and RATE_LIMITED cleanly', async () => {
    const err400 = parseIpCheckEnvelope(400, { ok: false, data: null, error: { code: 'INVALID_IP_TARGET', message: 'private ip' } });
    expect(err400.ok).toBe(false);
    if (!err400.ok) expect(err400.error.code).toBe('INVALID_IP_TARGET');

    const err401 = parseIpCheckEnvelope(401, { ok: false, data: null, error: { code: 'UNAUTHORIZED', message: 'login required' } });
    if (!err401.ok) expect(err401.error.code).toBe('UNAUTHORIZED');

    const errQuota = parseIpCheckEnvelope(429, { ok: false, data: null, error: { code: 'QUOTA_EXCEEDED', message: 'guest exhausted' } });
    if (!errQuota.ok) expect(errQuota.error.code).toBe('QUOTA_EXCEEDED');

    const errRate = parseIpCheckEnvelope(429, { ok: false, data: null, error: { code: 'RATE_LIMITED', message: 'slow down', retry_after: 42 } });
    if (!errRate.ok) {
      expect(errRate.error.code).toBe('RATE_LIMITED');
      expect(errRate.error.retry_after).toBe(42);
    }

    const fetchMock = vi.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        ok: true,
        data: { ip: '1.1.1.1', ip_version: 4, is_self: true, mode: 'basic', network: {}, geo: {} },
        meta: null,
        error: null,
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await fetchIpCheck({ mode: 'deep', ip: '8.8.8.8', accessToken: 'jwt-123' });
    expect(fetchMock).toHaveBeenCalledWith(
      `${IP_CHECK_API_URL}?mode=deep&ip=8.8.8.8`,
      expect.objectContaining({
        cache: 'no-store',
        headers: { Authorization: 'Bearer jwt-123' },
      })
    );

    expect(isPrivateOrLoopbackIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrLoopbackIp('100.64.1.2')).toBe(true);
    expect(isPrivateOrLoopbackIp('8.8.8.8')).toBe(false);
  });

  it('evaluates AI anti-risk environment consistency accurately', () => {
    const sampleData: IpCheckData = {
      ip: '198.51.100.2',
      ip_version: 4,
      is_self: true,
      mode: 'deep',
      checked_at: '2026-12-05T11:00:00Z',
      cache: null,
      network: { asn: 'AS15169', org: 'Example ISP', isp: 'Example ISP', type: 'residential' },
      geo: { country_code: 'US', country: 'US', region: 'CA', city: 'LA', timezone: 'America/Los_Angeles' },
      risk: { score: 10, purity_score: 90, grade: 'clean', confidence: 0.9, flags: [], abuse_reports: 0, ai_risk_hints: [] },
      providers: [],
    };

    const mismatch = evaluateAiEnvAudit(
      sampleData,
      { status: 'leak', localIps: [], publicIps: ['203.0.113.99'], srflxMismatch: true, checkedAt: '' },
      [{ id: 'echo', label: 'Echo', origin: 'backend_echo', status: 'ok', ip: '198.51.100.2', latencyMs: 10 }],
      { timeZone: 'Asia/Shanghai', languages: ['zh-CN'] }
    );
    expect(mismatch.overall).toBe('risk');
    expect(mismatch.items.find((i) => i.id === 'timezone')?.status).toBe('fail');
    expect(mismatch.items.find((i) => i.id === 'webrtc')?.status).toBe('fail');

    const aligned = evaluateAiEnvAudit(
      sampleData,
      { status: 'clean', localIps: [], publicIps: [], srflxMismatch: false, checkedAt: '' },
      [{ id: 'echo', label: 'Echo', origin: 'backend_echo', status: 'ok', ip: '198.51.100.2', latencyMs: 10 }],
      { timeZone: 'America/Los_Angeles', languages: ['en-US'] }
    );
    expect(aligned.overall).toBe('good');
  });

  it('sanitizes custom HTTPS CORS sources and retains cached result in memory store', () => {
    const sanitized = sanitizeCustomIpSources([
      { id: 'bad', name: 'HTTP', url: 'http://insecure.example.com', ipPath: 'ip' },
      { id: 'ok', name: 'Worker', url: 'https://ip.example.com/json', ipPath: 'data.ip', enabled: true },
    ]);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0].id).toBe('ok');
    expect(extractDotPath({ data: { ip: '9.9.9.9' } }, 'data.ip')).toBe('9.9.9.9');

    useIpCheckStore.getState().setLastResult(
      {
        ip: '8.8.4.4',
        ip_version: 4,
        is_self: true,
        mode: 'basic',
        checked_at: '2026-12-05T11:00:00Z',
        cache: { hit: false },
        network: { asn: 'AS15169', org: 'Google', isp: 'Google', type: 'hosting' },
        geo: { country_code: 'US', country: 'US', region: 'CA', city: 'Mountain View', timezone: 'America/Los_Angeles' },
        risk: null,
        providers: [],
      },
      { providers_ok: 1, providers_total: 1, degraded: false, elapsed_ms: 12, quota: null }
    );

    const html = renderToStaticMarkup(
      React.createElement(IpCheckView, {
        lang: 'zh',
        signedIn: false,
        getAccessToken: async () => undefined,
      })
    );
    expect(html).toContain('data-testid="ip-check-view"');
    expect(html).toContain('8.8.4.4');
    expect(html).toContain('AS15169');
  });

  it('parses live lalyvip.com deep schema, enriches geo/ASN via CORS probes, and renders diagnostic banner', () => {
    const livePayload = {
      ok: true,
      data: {
        schema_version: '1.0',
        mode: 'deep',
        ip: '198.51.100.42',
        ip_version: 4,
        is_self: true,
        checked_at: '2026-12-05T03:18:24Z',
        cached: true,
        rdns: null,
        geo: {
          country_code: null,
          country: null,
          continent: null,
          region: null,
          city: null,
          postal: null,
          timezone: null,
          latitude: null,
          longitude: null,
        },
        asn: { asn: null, org: null, isp: null, route: null, domain: null, network_type: 'unknown' },
        network: { asn: null, as_name: null, as_domain: null, isp: null, usage_type: null },
        risk: {
          score: null,
          purity_score: null,
          grade: 'unknown',
          risk_score: null,
          risk_level: 'unknown',
          confidence: 0,
          sources_used: 0,
          flags: { is_vpn: false, is_proxy: false },
          is_hosting: false,
          abuse_reports: null,
        },
        sources: [
          { provider: 'ipinfo_lite', status: 'skipped', detail_status: 'unconfigured', latency_ms: 0, cached: true, error: null },
          { provider: 'ipapi_is', status: 'skipped', detail_status: 'unconfigured', latency_ms: 0, cached: true, error: null },
          { provider: 'proxycheck', status: 'skipped', detail_status: 'unconfigured', latency_ms: 0, cached: true, error: null },
          { provider: 'abuseipdb', status: 'skipped', detail_status: 'unconfigured', latency_ms: 0, cached: true, error: null },
          { provider: 'scamalytics', status: 'skipped', detail_status: 'unconfigured', latency_ms: 0, cached: true, error: null },
          { provider: 'ipregistry', status: 'skipped', detail_status: 'skipped', latency_ms: 0, cached: true, error: null },
        ],
        providers: {
          ipinfo_lite: { status: 'unconfigured', elapsed_ms: 0 },
          ipapi_is: { status: 'unconfigured', elapsed_ms: 0 },
          proxycheck: { status: 'unconfigured', elapsed_ms: 0 },
          abuseipdb: { status: 'unconfigured', elapsed_ms: 0 },
          scamalytics: { status: 'unconfigured', elapsed_ms: 0 },
          ipregistry: { status: 'skipped', elapsed_ms: 0 },
        },
      },
      meta: {
        mode: 'deep',
        cached: true,
        elapsed_ms: 0,
        quota: {
          mode: 'deep',
          tier: 'guest',
          limit: 3,
          used: 3,
          remaining: 0,
          window: '1d',
          cache_ttl_seconds: 21600,
        },
      },
      error: null,
    };

    const parsed = parseIpCheckEnvelope(200, livePayload);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data.providers).toHaveLength(6);
    expect(parsed.data.providers.map((p) => p.status)).toEqual([
      'unconfigured',
      'unconfigured',
      'unconfigured',
      'unconfigured',
      'unconfigured',
      'skipped',
    ]);
    expect(parsed.data.cache).toEqual({ hit: true, ttl_sec: 21600 });
    expect(parsed.meta?.providers_ok).toBe(0);
    expect(parsed.meta?.providers_total).toBe(6);
    expect(parsed.meta?.degraded).toBe(true);
    expect(parsed.meta?.quota?.remaining).toBe(0);

    const ipsbExtra = extractProbeGeoAndNetwork('ipsb', {
      ip: '198.51.100.42',
      country: 'Germany',
      country_code: 'DE',
      region: 'Hesse',
      city: 'Frankfurt am Main',
      postal_code: '60326',
      timezone: 'Europe/Berlin',
      latitude: 50.1049,
      longitude: 8.6295,
      asn: 979,
      organization: 'NetLab Global',
      asn_organization: 'NetLab Global',
      isp: 'NetLab Global',
    });
    const ipinfoExtra = extractProbeGeoAndNetwork('ipinfo', {
      ip: '198.51.100.42',
      city: 'Frankfurt am Main',
      region: 'Hesse',
      country: 'DE',
      loc: '50.1025,8.6299',
      org: 'AS979 NetLab Global',
      postal: '60326',
      timezone: 'Europe/Berlin',
    });
    expect(ipinfoExtra.network?.asn).toBe('AS979');
    expect(ipinfoExtra.geo?.latitude).toBeCloseTo(50.1025, 4);

    const probes: SplitRouteProbeResult[] = [
      {
        id: 'ipsb',
        label: 'ip.sb 海外',
        origin: 'builtin_cors',
        status: 'ok',
        ip: '198.51.100.42',
        countryCode: 'DE',
        ispOrOrg: 'NetLab Global',
        geo: ipsbExtra.geo,
        network: ipsbExtra.network,
        latencyMs: 112,
      },
    ];

    const { data: enriched, enrichedBy } = enrichIpCheckData(parsed.data, probes);
    expect(enrichedBy).toBe('ip.sb 海外');
    expect(enriched?.geo.country).toBe('Germany');
    expect(enriched?.geo.city).toBe('Frankfurt am Main');
    expect(enriched?.geo.timezone).toBe('Europe/Berlin');
    expect(enriched?.network.asn).toBe('AS979');
    expect(enriched?.network.org).toBe('NetLab Global');

    const nonSelf = enrichIpCheckData({ ...parsed.data, is_self: false }, probes);
    expect(nonSelf.enrichedBy).toBeNull();
    expect(nonSelf.data?.geo.city).toBe('');

    const audit = evaluateAiEnvAudit(
      enriched,
      { status: 'clean', localIps: [], publicIps: [], srflxMismatch: false, checkedAt: '' },
      probes,
      { timeZone: 'Asia/Shanghai', languages: ['zh-CN'] }
    );
    expect(audit.items.find((i) => i.id === 'timezone')?.status).toBe('fail');
    expect(audit.items.find((i) => i.id === 'language')?.id).toBe('language');
    expect(audit.items.find((i) => i.id === 'ip-purity')?.status).toBe('warn');

    useIpCheckStore.getState().setLastResult(parsed.data, parsed.meta);
    useIpCheckStore.getState().setFrontendProbeResults({ splitRoutes: probes });

    const html = renderToStaticMarkup(
      React.createElement(IpCheckView, {
        lang: 'zh',
        signedIn: false,
        getAccessToken: async () => undefined,
      })
    );
    expect(html).toContain('data-testid="ip-check-enriched-pill"');
    expect(html).toContain('data-testid="ip-check-backend-unconfigured"');
    expect(html).toContain('Frankfurt am Main');
    expect(html).toContain('AS979 NetLab Global');
    expect(html).toContain('overflow-x-hidden');
    expect(html).toContain('ip-check-subtab-network');
    expect(html).toContain('ip-check-subtab-env');
    expect(html).toContain('ip-check-subtab-sites');
  });

  it('extracts CN direct & geojs probes, scores Ping0-style anomalies, and manages curated check sites', () => {
    const cnExtra = extractProbeGeoAndNetwork('ipip-cn', {
      ret: 'ok',
      data: { ip: '203.0.113.54', location: ['中国', '北京', '北京', '', '电信'] },
    });
    expect(cnExtra.geo?.country_code).toBe('CN');
    expect(cnExtra.geo?.city).toBe('北京');
    expect(cnExtra.network?.isp).toBe('电信');

    const geojsExtra = extractProbeGeoAndNetwork('geojs', {
      ip: '198.51.100.42',
      country: 'Germany',
      country_code: 'DE',
      region: 'Hesse',
      city: 'Frankfurt am Main',
      timezone: 'Europe/Berlin',
      latitude: '50.1049',
      longitude: '8.6295',
      asn: 979,
      organization_name: 'NetLab Global',
    });
    expect(geojsExtra.network?.asn).toBe('AS979');
    expect(geojsExtra.geo?.latitude).toBeCloseTo(50.1049, 4);

    const mixedRoutes: SplitRouteProbeResult[] = [
      { id: 'geojs', label: 'GeoJS', origin: 'builtin_cors', status: 'ok', ip: '198.51.100.42', countryCode: 'DE', latencyMs: 120 },
      { id: 'ipip-cn', label: 'ipip.net', origin: 'builtin_cors', status: 'ok', ip: '203.0.113.54', countryCode: 'CN', latencyMs: 40 },
    ];
    const ipData: IpCheckData = {
      ip: '198.51.100.42',
      ip_version: 4,
      is_self: true,
      mode: 'deep',
      checked_at: '2026-12-05T11:30:00Z',
      cache: null,
      network: { asn: 'AS979', org: 'NetLab Global', isp: 'NetLab Global', type: 'hosting' },
      geo: { country_code: 'DE', country: 'Germany', region: 'Hesse', city: 'Frankfurt', timezone: 'Europe/Berlin' },
      risk: { score: 35, purity_score: 65, grade: 'medium', confidence: 0.9, flags: ['is_datacenter'], abuse_reports: 0, ai_risk_hints: [] },
      providers: [],
    };
    const envAuditSplit = evaluateAiEnvAudit(ipData, null, mixedRoutes);
    expect(envAuditSplit.items.find((i) => i.id === 'split-route')?.status).toBe('fail');

    const badSnapshot: BrowserEnvSnapshotData = {
      collectedAt: '2026-12-05T11:30:00Z',
      ua: 'Mozilla/5.0 Chrome/158.0.0.0 Safari/537.36',
      platform: 'Win32',
      uaBrowser: 'chrome',
      uaMajorVersion: 158,
      inferredMinChromeMajor: 122,
      timeZone: 'Asia/Shanghai',
      tzOffsetMin: -480,
      languages: ['zh-CN'],
      intlLocale: 'zh-CN',
      calendar: 'gregory',
      numberingSystem: 'latn',
      currencySample: '¥1,234.50',
      voiceCount: 5,
      voiceTop: 'CN',
      voiceDistribution: { CN: 4, DE: 1 },
      cnFontsDetected: ['SimSun', 'Microsoft YaHei'],
      macFontsDetected: [],
      linuxFontsDetected: [],
      screenText: '1920x1080@1x24',
      cores: 8,
      memoryGb: 32,
      maxTouchPoints: 0,
      webglVendor: 'Google Inc.',
      webglRenderer: 'ANGLE (NVIDIA, GTX 1660 Ti Direct3D11)',
      webgpuSupported: true,
      canvasHashes: ['aaa11111', 'bbb22222', 'aaa11111'],
      canvasStable: false,
      audioSupported: true,
      audioStable: true,
      webdriver: true,
      hasWindowChrome: true,
      automationGlobals: ['cdc_abc'],
      rafIntervalMs: 16.67,
      apiSupportedCount: 20,
      apiTotalCount: 20,
      missingApis: [],
      storageQuotaMb: 2048,
      cookieEnabled: true,
      indexedDb: true,
      serviceWorker: true,
      pdfViewerEnabled: true,
    };

    const badReport = evaluateEnvFingerprintReport(
      badSnapshot,
      ipData,
      { status: 'leak', localIps: [], publicIps: ['203.0.113.54'], srflxMismatch: true, checkedAt: '' },
      mixedRoutes,
      { user_agent: 'DifferentUA/1.0', forwarded: '1.2.3.4' }
    );
    expect(badReport.score).toBeLessThan(35);
    expect(badReport.grade).toBe('critical');
    expect(badReport.anomalies.some((a) => a.id === 'split-country')).toBe(true);
    expect(badReport.anomalies.some((a) => a.id === 'ip-voices')).toBe(true);
    expect(badReport.anomalies.some((a) => a.id === 'canvas-stability')).toBe(true);
    expect(badReport.anomalies.some((a) => a.id === 'stealth-webdriver')).toBe(true);
    expect(badReport.anomalies.some((a) => a.id === 'http-headers')).toBe(true);

    const cleanSnapshot: BrowserEnvSnapshotData = {
      ...badSnapshot,
      timeZone: 'Europe/Berlin',
      tzOffsetMin: -60,
      languages: ['de-DE', 'en-US'],
      voiceTop: 'DE',
      cnFontsDetected: [],
      canvasHashes: ['227e4e08', '227e4e08', '227e4e08'],
      canvasStable: true,
      webdriver: false,
      automationGlobals: [],
    };
    const cleanReport = evaluateEnvFingerprintReport(
      cleanSnapshot,
      { ...ipData, network: { ...ipData.network, type: 'residential' }, risk: { ...ipData.risk!, grade: 'clean', flags: [] } },
      { status: 'clean', localIps: [], publicIps: ['198.51.100.42'], srflxMismatch: false, checkedAt: '' },
      [{ id: 'geojs', label: 'GeoJS', origin: 'builtin_cors', status: 'ok', ip: '198.51.100.42', countryCode: 'DE', latencyMs: 100 }],
      null
    );
    expect(cleanReport.score).toBe(100);
    expect(cleanReport.grade).toBe('clean');
    expect(cleanReport.crossChecks.find((c) => c.id === 'http-headers')?.status).toBe('pending');

    const caddyViaReport = evaluateEnvFingerprintReport(
      cleanSnapshot,
      { ...ipData, network: { ...ipData.network, type: 'residential' }, risk: { ...ipData.risk!, grade: 'clean', flags: [] } },
      { status: 'clean', localIps: [], publicIps: ['198.51.100.42'], srflxMismatch: false, checkedAt: '' },
      [{ id: 'geojs', label: 'GeoJS', origin: 'builtin_cors', status: 'ok', ip: '198.51.100.42', countryCode: 'DE', latencyMs: 100 }],
      { user_agent: cleanSnapshot.ua, via: '1.1 Caddy' }
    );
    expect(caddyViaReport.score).toBe(100);
    expect(caddyViaReport.grade).toBe('clean');
    expect(caddyViaReport.crossChecks.find((c) => c.id === 'http-headers')?.status).toBe('pass');

    const externalViaReport = evaluateEnvFingerprintReport(
      cleanSnapshot,
      { ...ipData, network: { ...ipData.network, type: 'residential' }, risk: { ...ipData.risk!, grade: 'clean', flags: [] } },
      { status: 'clean', localIps: [], publicIps: ['198.51.100.42'], srflxMismatch: false, checkedAt: '' },
      [{ id: 'geojs', label: 'GeoJS', origin: 'builtin_cors', status: 'ok', ip: '198.51.100.42', countryCode: 'DE', latencyMs: 100 }],
      { user_agent: cleanSnapshot.ua, via: '1.1 squid-proxy, 1.1 Caddy' }
    );
    expect(externalViaReport.crossChecks.find((c) => c.id === 'http-headers')?.status).toBe('warn');
    const viaAnomaly = externalViaReport.anomalies.find((a) => a.id === 'http-headers');
    expect(viaAnomaly?.measured).toContain('1.1 squid-proxy');
    expect(viaAnomaly?.measured).not.toContain('Caddy');

    // Curated check sites CRUD & URL normalization
    expect(normalizeSiteUrl('https://ping0.cc//')).toBe('https://ping0.cc/');
    expect(normalizeSiteUrl('ftp://invalid.test')).toBeNull();
    expect(DEFAULT_IP_CHECK_SITES.some((s) => s.url === 'https://ippure.com/')).toBe(true);
    expect(DEFAULT_IP_CHECK_SITES.some((s) => s.url === 'https://browserleaks.com/dns')).toBe(true);
    const sanitized = sanitizeIpCheckSites([
      { id: '1', name: 'Ping0', url: 'https://ping0.cc//', category: 'overall' },
      { id: 'dup', name: 'Dup', url: 'https://ping0.cc/', category: 'overall' },
      { id: 'bad', name: 'Bad', url: 'javascript:alert(1)', category: 'custom' },
    ]);
    expect(sanitized).toHaveLength(1);
    expect(cloneDefaultIpCheckSites()).toHaveLength(DEFAULT_IP_CHECK_SITES.length);

    useIpCheckStore.getState().setActiveSubTab('env');
    useIpCheckStore.getState().setEnvReport(cleanReport);
    const envHtml = renderToStaticMarkup(
      React.createElement(IpCheckView, { lang: 'zh', signedIn: false, getAccessToken: async () => undefined })
    );
    expect(envHtml).toContain('data-testid="ip-env-panel"');
    expect(envHtml).toContain('data-testid="ip-env-score-card"');

    useIpCheckStore.getState().setActiveSubTab('sites');
    useIpCheckStore.getState().setSites(cloneDefaultIpCheckSites(), true);
    const sitesHtml = renderToStaticMarkup(
      React.createElement(IpCheckView, { lang: 'zh', signedIn: false, getAccessToken: async () => undefined })
    );
    expect(sitesHtml).toContain('data-testid="ip-sites-panel"');
    expect(sitesHtml).toContain('https://ping0.cc/');
    expect(sitesHtml).toContain('https://browserleaks.com/dns');
  });

  it('parses full live deep provider scores/details/weights, respects signedIn state, and fully localizes zh/en', () => {
    const liveDeepPayload = {
      ok: true,
      data: {
        schema_version: '1.0',
        mode: 'deep',
        ip: '198.51.100.42',
        ip_version: 4,
        is_self: true,
        checked_at: '2026-12-05T03:40:34Z',
        cached: false,
        geo: {
          country_code: 'DE',
          country: 'Germany',
          continent: 'Europe',
          region: 'Hesse',
          city: 'Frankfurt am Main',
          timezone: 'Europe/Berlin',
        },
        asn: { asn: 'AS979', org: 'NetLab Global', isp: 'NetLab Global - EMEA', domain: 'as979.net', network_type: 'vpn' },
        network: { asn: 'AS979', as_name: 'NetLab Global', as_domain: 'as979.net', isp: 'NetLab Global - EMEA', usage_type: 'business' },
        risk: {
          score: 29,
          purity_score: 71,
          grade: 'low',
          confidence: 1.0,
          sources_used: 4,
          flags: { is_vpn: true, is_proxy: false, is_datacenter: true },
          weights_applied: { ipapi_is: 0.3, proxycheck: 0.25, abuseipdb: 0.25, scamalytics: 0.2 },
          is_vpn: true,
          is_datacenter: true,
          is_hosting: true,
          abuse_reports: null,
        },
        sources: [
          { provider: 'ipinfo_lite', status: 'ok', detail_status: 'ok', latency_ms: 133, cached: false, error: null },
          { provider: 'ipapi_is', status: 'ok', detail_status: 'ok', latency_ms: 87, cached: false, error: null },
          { provider: 'proxycheck', status: 'ok', detail_status: 'ok', latency_ms: 53, cached: false, error: null },
          { provider: 'abuseipdb', status: 'ok', detail_status: 'ok', latency_ms: 323, cached: false, error: null },
          { provider: 'scamalytics', status: 'ok', detail_status: 'ok', latency_ms: 460, cached: false, error: null },
          { provider: 'ipregistry', status: 'skipped', detail_status: 'skipped', latency_ms: 0, cached: false, error: null },
        ],
        providers: {
          ipinfo_lite: { status: 'ok', elapsed_ms: 133 },
          ipapi_is: { status: 'ok', elapsed_ms: 87, score: 40.0, detail: { company_type: 'business', abuser_score: '0.0007 (Low)' } },
          proxycheck: { status: 'ok', elapsed_ms: 53, score: 66.0, detail: { proxy: 'yes', type: 'VPN', risk: 66.0 } },
          abuseipdb: { status: 'ok', elapsed_ms: 323, score: 0.0, detail: { total_reports: 0, usage_type: 'Commercial' } },
          scamalytics: { status: 'ok', elapsed_ms: 460, score: 2.0, detail: { risk_level: 'low' } },
          ipregistry: { status: 'skipped', elapsed_ms: 0 },
        },
      },
      meta: {
        mode: 'deep',
        cached: false,
        elapsed_ms: 464,
        quota: { mode: 'deep', tier: 'guest', limit: 3, used: 1, remaining: 2, window: '1d', cached: false },
      },
      error: null,
    };

    const parsed = parseIpCheckEnvelope(200, liveDeepPayload);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data.network.usage_type).toBe('business');
    expect(parsed.data.risk?.purity_score).toBe(71);
    expect(parsed.data.risk?.abuse_reports).toBe(0);
    expect(parsed.data.risk?.weights_applied?.ipapi_is).toBe(0.3);
    expect(parsed.data.providers.find((p) => p.id === 'proxycheck')?.score).toBe(66);
    expect(parsed.data.providers.find((p) => p.id === 'proxycheck')?.summary).toEqual({ proxy: 'yes', type: 'VPN', risk: 66 });

    // DE + zh-CN should warn in envAuditEngine instead of false pass
    const deZhAudit = evaluateAiEnvAudit(
      parsed.data,
      { status: 'clean', localIps: [], publicIps: [], srflxMismatch: false, checkedAt: '' },
      [],
      { timeZone: 'Europe/Berlin', languages: ['zh-CN'] }
    );
    expect(deZhAudit.items.find((i) => i.id === 'language')?.status).toBe('warn');

    useIpCheckStore.getState().setActiveSubTab('network');
    useIpCheckStore.getState().setLastResult(parsed.data, parsed.meta);
    useIpCheckStore.getState().setFrontendProbeResults({
      splitRoutes: [{ id: 'ipwho', label: 'stale label', origin: 'builtin_cors', status: 'ok', ip: '198.51.100.42', countryCode: 'DE', latencyMs: 80 }],
    });

    const zhSignedHtml = renderToStaticMarkup(
      React.createElement(IpCheckView, { lang: 'zh', signedIn: true, getAccessToken: async () => 'jwt' })
    );
    expect(zhSignedHtml).toContain('德国');
    expect(zhSignedHtml).toContain('VPN 线路');
    expect(zhSignedHtml).toContain('商业网络');
    expect(zhSignedHtml).toContain('置信度: 100%');
    expect(zhSignedHtml).toContain('4 源交叉加权');
    expect(zhSignedHtml).toContain('权重 30%');
    expect(zhSignedHtml).toContain('代理: 是');
    expect(zhSignedHtml).toContain('举报: 0 次');
    expect(zhSignedHtml).toContain('风险等级: 低');
    expect(zhSignedHtml).not.toContain('游客试用');
    expect(zhSignedHtml).not.toContain('Risk &amp; Purity');
    expect(zhSignedHtml).not.toContain('>is_vpn<');

    const enGuestHtml = renderToStaticMarkup(
      React.createElement(IpCheckView, { lang: 'en', signedIn: false, getAccessToken: async () => undefined })
    );
    expect(enGuestHtml).toContain('Germany');
    expect(enGuestHtml).toContain('VPN');
    expect(enGuestHtml).toContain('Business');
    expect(enGuestHtml).toContain('Guest trial');
    expect(enGuestHtml).toContain('Providers (5/6 ok)');
    expect(enGuestHtml).toContain('ipwho.is Intl');
  });
});
