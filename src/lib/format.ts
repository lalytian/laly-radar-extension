import type { Lang } from '../types/radar';

export function safeUrl(url?: string | null): string {
  const raw = String(url ?? '').trim();
  return /^https?:\/\//i.test(raw) ? raw : '';
}

export function openExternalUrl(url?: string | null): void {
  const clean = safeUrl(url);
  if (!clean) return;
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    chrome.tabs.create({ url: clean });
    return;
  }
  if (typeof window !== 'undefined') {
    window.open(clean, '_blank', 'noopener,noreferrer');
  }
}

export interface CountdownInfo {
  text: string;
  urgent: boolean;
  expired: boolean;
}

export function formatCountdown(isoStr?: string | null, lang: Lang = 'zh'): CountdownInfo | null {
  if (!isoStr) return null;
  const target = Date.parse(String(isoStr));
  if (Number.isNaN(target)) return null;
  const diffMs = target - Date.now();
  if (diffMs <= 0) {
    return { text: lang === 'zh' ? '已过期' : 'Expired', urgent: false, expired: true };
  }
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) {
    return {
      text: lang === 'zh' ? `剩 ${Math.max(1, mins)} 分钟` : `${Math.max(1, mins)}m left`,
      urgent: true,
      expired: false,
    };
  }
  const hours = Math.floor(mins / 60);
  if (hours < 48) {
    return {
      text: lang === 'zh' ? `剩 ${hours} 小时` : `${hours}h left`,
      urgent: true,
      expired: false,
    };
  }
  const days = Math.ceil(hours / 24);
  return {
    text: lang === 'zh' ? `剩 ${days} 天` : `${days}d left`,
    urgent: days <= 3,
    expired: false,
  };
}

export function formatLocalDateTime(
  isoStr?: string | null,
  opts: { withYear?: boolean } = {}
): string {
  if (!isoStr) return '';
  const ts = Date.parse(String(isoStr));
  if (Number.isNaN(ts)) return '';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  if (opts.withYear) {
    return `${d.getFullYear()}-${mm}-${dd} ${hh}:${mi}`;
  }
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function formatRelativeTime(isoStr?: string | null, lang: Lang = 'zh'): string {
  if (!isoStr) return '';
  const ts = Date.parse(String(isoStr));
  if (Number.isNaN(ts)) return '';
  const rawDiffMs = Date.now() - ts;
  if (rawDiffMs < -60_000) {
    return formatLocalDateTime(isoStr);
  }
  const diffMs = Math.max(0, rawDiffMs);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return lang === 'zh' ? '刚刚' : 'Just now';
  if (mins < 60) return lang === 'zh' ? `${mins} 分钟前` : `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return lang === 'zh' ? `${hours} 小时前` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return lang === 'zh' ? `${days} 天前` : `${days}d ago`;
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}-${dd}`;
}

export function formatCacheAge(fetchedAt?: number | null, lang: Lang = 'zh'): string {
  if (!fetchedAt) return lang === 'zh' ? '未加载' : 'Idle';
  const diffMin = Math.floor((Date.now() - fetchedAt) / 60000);
  if (diffMin < 1) return lang === 'zh' ? '刚刚' : 'Just now';
  if (diffMin < 60) return lang === 'zh' ? `${diffMin} 分钟前` : `${diffMin}m ago`;
  const hours = Math.floor(diffMin / 60);
  return lang === 'zh' ? `${hours} 小时前` : `${hours}h ago`;
}

export function formatStarsCount(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function normalizeSearch(s: string): string {
  return String(s ?? '').trim().toLowerCase();
}

export function formatVendorInitial(name?: string): string {
  const s = String(name || 'L')
    .replace(/[（(].*$/, '')
    .trim();
  const zh = s.match(/[\u4e00-\u9fff]/);
  if (zh) return zh[0];
  const alnum = s.match(/[a-z0-9]/i);
  return alnum ? alnum[0].toUpperCase() : 'L';
}
