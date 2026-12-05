import { safeUrl } from '../../lib/format';
import type { Lang } from '../../types/radar';

export const RELAY_PLUGIN_API = 'https://lalyvip.com/deal/api/plugin/relays';
export const RELAY_PORTAL_URL = 'https://lalyvip.com/#ai_relay';

export type RelayStatusBucket =
  | 'declared_official'
  | 'mixed_reverse'
  | 'sub2api_paid'
  | 'unprobed';

export type RelayBucketFilter =
  | 'all'
  | 'checkin'
  | 'declared_official'
  | 'mixed_reverse'
  | 'sub2api_paid';

export interface RelayDirectoryItem {
  id: string;
  domain: string;
  name: string;
  url: string;
  framework: string | null;
  statusBucket: RelayStatusBucket;
  checkinEnabled: boolean | null;
  pingMs: number | null;
  modelsPreview: string[];
  mentionCount: number;
  requiresLogin: boolean;
  reportCount24h: number;
  avail24h: number | null;
  updatedAt?: string;
}

export function normalizeStatusBucket(raw: unknown): RelayStatusBucket {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'declared_official' || s === 'official') return 'declared_official';
  if (s === 'mixed_reverse' || s === 'reverse' || s === 'mixed') return 'mixed_reverse';
  if (s === 'sub2api_paid' || s === 'sub2api') return 'sub2api_paid';
  return 'unprobed';
}

export function parseRelayDirectoryItem(
  raw: unknown,
  idx = 0
): RelayDirectoryItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const domain = String(r.domain ?? '').trim();
  const rawUrl = String(r.url ?? r.base_url ?? (domain ? `https://${domain}` : '')).trim();
  const url = safeUrl(rawUrl) || rawUrl;
  const name = String(r.name ?? r.title ?? domain).trim();
  if (!name || !url) return null;

  const frameworkRaw = r.framework ?? r.platform;
  const framework =
    typeof frameworkRaw === 'string' && frameworkRaw.trim() ? frameworkRaw.trim() : null;

  const rawBucket = r.statusBucket ?? r.status_bucket;
  const statusBucket = normalizeStatusBucket(rawBucket);

  const rawCheckin = r.checkinEnabled ?? r.checkin_enabled;
  const checkinEnabled = typeof rawCheckin === 'boolean' ? rawCheckin : null;

  const rawPing = r.pingMs ?? r.ping_ms;
  const pingNum = typeof rawPing === 'number' && Number.isFinite(rawPing) ? Math.round(rawPing) : null;

  const rawModels = r.modelsPreview ?? r.models_preview ?? r.models;
  const modelsPreview = Array.isArray(rawModels)
    ? rawModels.map((x) => String(x).trim()).filter(Boolean).slice(0, 6)
    : [];

  const rawMentions = r.mentionCount ?? r.mention_count;
  const mentionCount =
    typeof rawMentions === 'number' && Number.isFinite(rawMentions)
      ? Math.max(0, Math.floor(rawMentions))
      : 0;

  const rawReports = r.reportCount24h ?? r.report_count_24h;
  const reportCount24h =
    typeof rawReports === 'number' && Number.isFinite(rawReports)
      ? Math.max(0, Math.floor(rawReports))
      : 0;

  const rawAvail = r.avail24h ?? r.avail_24h;
  const avail24h =
    typeof rawAvail === 'number' && Number.isFinite(rawAvail) ? rawAvail : null;

  const requiresLogin = Boolean(
    r.requiresLogin ?? r.requires_login ?? statusBucket === 'sub2api_paid'
  );

  const updatedAtRaw = r.updatedAt ?? r.updated_at;
  const updatedAt =
    typeof updatedAtRaw === 'string' && updatedAtRaw.trim() ? updatedAtRaw.trim() : undefined;

  return {
    id: String(r.id ?? domain ?? idx),
    domain: domain || url.replace(/^https?:\/\//i, '').split('/')[0] || name,
    name,
    url,
    framework,
    statusBucket,
    checkinEnabled,
    pingMs: pingNum,
    modelsPreview,
    mentionCount,
    requiresLogin,
    reportCount24h,
    avail24h,
    updatedAt,
  };
}

export function getBucketBadge(status: RelayStatusBucket, lang: Lang) {
  if (status === 'declared_official') {
    return {
      bg: 'var(--soft)',
      fg: 'var(--accent)',
      label: lang === 'zh' ? '声明官转' : 'Official',
    };
  }
  if (status === 'mixed_reverse') {
    return {
      bg: 'var(--warn-bg)',
      fg: 'var(--warn-fg)',
      label: lang === 'zh' ? '混合/逆向' : 'Mixed/Rev',
    };
  }
  if (status === 'sub2api_paid') {
    return {
      bg: 'var(--bg)',
      fg: 'var(--ink)',
      label: 'Sub2API',
    };
  }
  return {
    bg: 'var(--bg)',
    fg: 'var(--muted)',
    label: lang === 'zh' ? '待探活' : 'Unprobed',
  };
}
