export type IpCheckMode = 'basic' | 'deep';
export type IpCheckSubTab = 'network' | 'env' | 'sites';

export interface EchoHeadersSnapshot {
  user_agent?: string;
  sec_ch_ua?: string;
  sec_ch_ua_platform?: string;
  accept_language?: string;
  forwarded?: string;
  via?: string;
}

export type IpProviderStatus =
  | 'ok'
  | 'budget_capped'
  | 'skipped'
  | 'timeout'
  | 'unconfigured'
  | 'rate_limited'
  | 'error';

export type IpRiskGrade = 'clean' | 'low' | 'medium' | 'high' | 'unknown';

export type IpCheckErrorCode =
  | 'INVALID_IP_TARGET'
  | 'UNAUTHORIZED'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'UNKNOWN';

export interface IpCheckGeo {
  country_code: string;
  country: string;
  continent?: string;
  region: string;
  city: string;
  postal?: string;
  timezone: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface IpCheckNetwork {
  asn: string;
  org: string;
  isp: string;
  domain?: string;
  route?: string;
  type: string;
  usage_type?: string;
}

export interface IpCheckRisk {
  score: number | null;
  purity_score: number | null;
  grade: IpRiskGrade;
  confidence: number | string | null;
  sources_used?: number | null;
  weights_applied?: Record<string, number>;
  flags: string[];
  abuse_reports: number | null;
  ai_risk_hints: string[];
}

export interface IpCheckProviderItem {
  id: string;
  name?: string;
  status: IpProviderStatus;
  cached?: boolean;
  latency_ms?: number | null;
  score?: number | null;
  detail?: string;
  summary?: Record<string, unknown>;
}

export interface IpCheckQuota {
  tier: 'guest' | 'user' | string;
  remaining: number;
  limit: number;
  window: string;
}

export interface IpCheckData {
  ip: string;
  ip_version: 4 | 6;
  is_self: boolean;
  mode: IpCheckMode;
  checked_at: string;
  rdns?: string | null;
  cache: {
    hit: boolean;
    ttl_sec?: number;
  } | null;
  network: IpCheckNetwork;
  geo: IpCheckGeo;
  risk: IpCheckRisk | null;
  providers: IpCheckProviderItem[];
}

export interface IpCheckMeta {
  providers_ok: number;
  providers_total: number;
  degraded: boolean;
  elapsed_ms: number;
  quota: IpCheckQuota | null;
}

export interface IpCheckApiError {
  code: IpCheckErrorCode;
  message: string;
  retry_after?: number;
  httpStatus?: number;
}

export interface WebRtcLeakResult {
  status: 'idle' | 'unsupported' | 'clean' | 'leak' | 'timeout' | 'error';
  localIps: string[];
  publicIps: string[];
  publicIpv6?: string[];
  localIpv6?: string[];
  mdnsHosts?: string[];
  srflxMismatch: boolean;
  checkedAt: string;
}

export interface AiEnvAuditItem {
  id: string;
  status: 'pass' | 'warn' | 'fail';
  label: { zh: string; en: string };
  detail: { zh: string; en: string };
}

export interface AiEnvAuditReport {
  overall: 'good' | 'warn' | 'risk';
  browserTimeZone: string;
  browserLanguages: string[];
  items: AiEnvAuditItem[];
}

export interface AiSitePingResult {
  id: string;
  label: string;
  url: string;
  status: 'ok' | 'timeout' | 'error';
  latencyMs: number | null;
}

export interface SplitRouteProbeResult {
  id: string;
  label: string;
  origin: 'backend_echo' | 'builtin_cors' | 'custom_cors';
  status: 'ok' | 'timeout' | 'error';
  ip: string;
  countryCode?: string;
  ispOrOrg?: string;
  geo?: Partial<IpCheckGeo>;
  network?: Partial<IpCheckNetwork>;
  echoHeaders?: EchoHeadersSnapshot;
  latencyMs: number | null;
  errorText?: string;
}

export type IpCheckSiteCategory = 'overall' | 'purity' | 'leak' | 'route' | 'custom';

export interface IpCheckSiteItem {
  id: string;
  name: string;
  url: string;
  category: IpCheckSiteCategory;
  note?: string;
}

export type EnvSeverity = 'critical' | 'high' | 'medium' | 'info';
export type EnvCrossCheckStatus = 'pass' | 'warn' | 'fail' | 'pending';

export interface EnvAnomalyItem {
  id: string;
  severity: EnvSeverity;
  title: { zh: string; en: string };
  measured: string;
  advice: { zh: string; en: string };
}

export interface EnvCrossCheckItem {
  id: string;
  status: EnvCrossCheckStatus;
  label: { zh: string; en: string };
  detail: string;
}

export interface BrowserEnvSnapshotData {
  collectedAt: string;
  ua: string;
  platform: string;
  uaBrowser: 'chrome' | 'edge' | 'firefox' | 'safari' | 'unknown';
  uaMajorVersion: number | null;
  inferredMinChromeMajor: number | null;
  timeZone: string;
  tzOffsetMin: number;
  languages: string[];
  intlLocale: string;
  calendar: string;
  numberingSystem: string;
  currencySample: string;
  voiceCount: number;
  voiceTop: string | null;
  voiceDistribution: Record<string, number>;
  cnFontsDetected: string[];
  macFontsDetected: string[];
  linuxFontsDetected: string[];
  screenText: string;
  cores: number | null;
  memoryGb: number | null;
  maxTouchPoints: number;
  webglVendor: string;
  webglRenderer: string;
  webgpuSupported: boolean;
  canvasHashes: string[];
  canvasStable: boolean;
  audioSupported: boolean;
  audioStable: boolean;
  webdriver: boolean;
  hasWindowChrome: boolean;
  automationGlobals: string[];
  rafIntervalMs: number | null;
  apiSupportedCount: number;
  apiTotalCount: number;
  missingApis: string[];
  storageQuotaMb: number | null;
  cookieEnabled: boolean;
  indexedDb: boolean;
  serviceWorker: boolean;
  pdfViewerEnabled: boolean;
}

export interface EnvFingerprintReport {
  score: number;
  grade: 'clean' | 'good' | 'risk' | 'critical';
  checkedCount: number;
  anomalies: EnvAnomalyItem[];
  crossChecks: EnvCrossCheckItem[];
  snapshot: BrowserEnvSnapshotData;
  echoHeaders: EchoHeadersSnapshot | null;
}

export interface CustomCorsIpSource {
  id: string;
  name: string;
  url: string;
  ipPath: string;
  countryPath?: string;
  orgPath?: string;
  authHeaderName?: string;
  authHeaderValue?: string;
  enabled: boolean;
}

export interface IpCheckStoreState {
  activeSubTab: IpCheckSubTab;
  lastResult: IpCheckData | null;
  lastMeta: IpCheckMeta | null;
  lastError: IpCheckApiError | null;
  loadingBasic: boolean;
  loadingDeep: boolean;
  rateLimitUntilMs: number;
  targetIpDraft: string;
  webrtc: WebRtcLeakResult | null;
  aiPings: AiSitePingResult[];
  splitRoutes: SplitRouteProbeResult[];
  echoHeaders: EchoHeadersSnapshot | null;
  loadingFrontendProbes: boolean;
  envReport: EnvFingerprintReport | null;
  loadingEnv: boolean;
  builtinSplitEnabled: Record<string, boolean>;
  customSources: CustomCorsIpSource[];
  customSourcesLoaded: boolean;
  sites: IpCheckSiteItem[];
  sitesLoaded: boolean;
  setActiveSubTab: (tab: IpCheckSubTab) => void;
  setLastResult: (data: IpCheckData, meta: IpCheckMeta | null) => void;
  setLastError: (err: IpCheckApiError | null) => void;
  setLoadingBasic: (loading: boolean) => void;
  setLoadingDeep: (loading: boolean) => void;
  setRateLimitUntilMs: (untilMs: number) => void;
  setTargetIpDraft: (draft: string) => void;
  setFrontendProbeResults: (patch: {
    webrtc?: WebRtcLeakResult | null;
    aiPings?: AiSitePingResult[];
    splitRoutes?: SplitRouteProbeResult[];
    echoHeaders?: EchoHeadersSnapshot | null;
    loadingFrontendProbes?: boolean;
  }) => void;
  setEchoHeaders: (headers: EchoHeadersSnapshot | null) => void;
  setEnvReport: (report: EnvFingerprintReport | null) => void;
  setLoadingEnv: (loading: boolean) => void;
  setBuiltinSplitEnabled: (id: string, enabled: boolean) => void;
  setCustomSources: (sources: CustomCorsIpSource[], loaded?: boolean) => void;
  setSites: (sites: IpCheckSiteItem[], loaded?: boolean) => void;
  reset: () => void;
}
