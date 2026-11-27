import { getCached, setCached, storageGet, storageRemove, storageSet } from './cache';
import { safeUrl } from './format';

export const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/lalytian/laly-radar-extension/releases/latest';
export const GITHUB_RELEASES_URL =
  'https://github.com/lalytian/laly-radar-extension/releases';
export const CWS_EXTENSION_ID = 'pocnjohmlmkiikbecikcaffcdigeonjg';
export const CWS_STORE_URL =
  'https://chromewebstore.google.com/detail/pocnjohmlmkiikbecikcaffcdigeonjg';

export const UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const UPDATE_CACHE_KEY = 'laly_radar_update_check_v1';
export const UPDATE_DISMISSED_KEY = 'laly_radar_update_dismissed_v1';
export const CWS_PENDING_UPDATE_KEY = 'laly_cws_pending_update_v1';

interface CachedReleasePayload {
  latestVersion: string;
  releaseUrl: string;
  downloadUrl?: string;
  releaseName?: string;
  publishedAt?: string;
  checkedAt: number;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  downloadUrl?: string;
  releaseName?: string;
  publishedAt?: string;
  checkedAt: number;
  cwsPendingVersion?: string;
  isCws: boolean;
  storeUrl: string;
}

export function normalizeVersion(raw?: string | null): string {
  const s = String(raw ?? '').trim().replace(/^v/i, '');
  const m = s.match(/^(\d+(?:\.\d+)*)/);
  return m ? m[1] : '';
}

export function compareSemver(a: string, b: string): number {
  const na = normalizeVersion(a);
  const nb = normalizeVersion(b);
  if (!na && !nb) return 0;
  if (!na) return -1;
  if (!nb) return 1;
  const pa = na.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = nb.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function getInstalledVersion(): string {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getManifest) {
      const v = chrome.runtime.getManifest()?.version;
      if (v) return normalizeVersion(v) || '1.0.4';
    }
  } catch {
    // Ignore outside extension runtime
  }
  return '1.0.4';
}

export function isCwsInstall(): boolean {
  try {
    return typeof chrome !== 'undefined' && chrome.runtime?.id === CWS_EXTENSION_ID;
  } catch {
    return false;
  }
}

export async function getDismissedUpdateVersion(): Promise<string> {
  const val = await storageGet<string>(UPDATE_DISMISSED_KEY);
  return normalizeVersion(val);
}

export async function dismissUpdateVersion(version: string): Promise<void> {
  const norm = normalizeVersion(version);
  if (!norm) {
    await storageRemove(UPDATE_DISMISSED_KEY);
    return;
  }
  await storageSet(UPDATE_DISMISSED_KEY, norm);
}

interface RawGithubRelease {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
  }>;
}

export async function checkExtensionUpdate(
  opts: { forceRefresh?: boolean; currentVersion?: string } = {}
): Promise<UpdateCheckResult | null> {
  const currentVersion = normalizeVersion(opts.currentVersion ?? getInstalledVersion()) || '1.0.4';
  const isCws = isCwsInstall();

  const rawPending = await storageGet<string>(CWS_PENDING_UPDATE_KEY);
  let cwsPendingVersion = normalizeVersion(rawPending) || undefined;
  if (cwsPendingVersion && compareSemver(cwsPendingVersion, currentVersion) <= 0) {
    cwsPendingVersion = undefined;
    await storageRemove(CWS_PENDING_UPDATE_KEY);
  }

  let payload: CachedReleasePayload | null = null;
  const cached = await getCached<CachedReleasePayload>(UPDATE_CACHE_KEY, UPDATE_CHECK_TTL_MS);
  if (!opts.forceRefresh && cached && !cached.expired && cached.data?.latestVersion) {
    payload = cached.data;
  }

  if (!payload) {
    try {
      const res = await fetch(GITHUB_LATEST_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as RawGithubRelease;
        const latestVersion = normalizeVersion(json.tag_name || json.name);
        if (latestVersion) {
          const zipAsset = Array.isArray(json.assets)
            ? json.assets.find((a) => String(a.name || '').toLowerCase().endsWith('.zip'))
            : undefined;
          const releaseUrl = safeUrl(json.html_url) || GITHUB_RELEASES_URL;
          const downloadUrl = safeUrl(zipAsset?.browser_download_url) || undefined;
          payload = {
            latestVersion,
            releaseUrl,
            downloadUrl,
            releaseName: json.name ? String(json.name).trim() : undefined,
            publishedAt: json.published_at ? String(json.published_at).trim() : undefined,
            checkedAt: Date.now(),
          };
          await setCached(UPDATE_CACHE_KEY, payload);
        }
      }
    } catch {
      // Silently ignore network/rate-limit errors; update check must never break extension UI
    }
  }

  if (!payload && cached?.data?.latestVersion && !opts.forceRefresh) {
    payload = cached.data;
  }

  if (!payload && cwsPendingVersion) {
    return {
      currentVersion,
      latestVersion: cwsPendingVersion,
      hasUpdate: true,
      releaseUrl: CWS_STORE_URL,
      checkedAt: Date.now(),
      cwsPendingVersion,
      isCws,
      storeUrl: CWS_STORE_URL,
    };
  }

  if (!payload) return null;

  const effectiveLatest =
    cwsPendingVersion && compareSemver(cwsPendingVersion, payload.latestVersion) > 0
      ? cwsPendingVersion
      : payload.latestVersion;

  const hasUpdate =
    compareSemver(effectiveLatest, currentVersion) > 0 || Boolean(cwsPendingVersion);

  return {
    currentVersion,
    latestVersion: effectiveLatest,
    hasUpdate,
    releaseUrl: payload.releaseUrl || GITHUB_RELEASES_URL,
    downloadUrl: payload.downloadUrl,
    releaseName: payload.releaseName,
    publishedAt: payload.publishedAt,
    checkedAt: payload.checkedAt,
    cwsPendingVersion,
    isCws,
    storeUrl: CWS_STORE_URL,
  };
}
