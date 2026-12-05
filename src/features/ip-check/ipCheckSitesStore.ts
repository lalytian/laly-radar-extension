import { storageGet, storageSet } from '../../lib/cache';
import type { IpCheckSiteCategory, IpCheckSiteItem } from './types';

export const IP_CHECK_SITES_STORAGE_KEY = 'laly_radar_ip_check_sites_v1';

const VALID_CATEGORIES = new Set<IpCheckSiteCategory>([
  'overall',
  'purity',
  'leak',
  'route',
  'custom',
]);

export const DEFAULT_IP_CHECK_SITES: readonly IpCheckSiteItem[] = [
  { id: 'ping0', name: 'Ping0 IP 查询', url: 'https://ping0.cc/', category: 'overall', note: 'IP/ASN/风控与共享估值' },
  { id: 'ping0-env', name: 'Ping0 环境检测', url: 'https://ping0.cc/env', category: 'leak', note: '19 项浏览器与交叉风控体检' },
  { id: 'ippure', name: 'IPPure 纯净度', url: 'https://ippure.com/', category: 'purity', note: '多维 IP 纯净度与属性评估' },
  { id: 'ipleak', name: 'IPLeak 泄漏检测', url: 'https://ipleak.net/', category: 'leak', note: 'WebRTC / DNS / Torrent 检测' },
  { id: 'browserleaks-dns', name: 'BrowserLeaks DNS', url: 'https://browserleaks.com/dns', category: 'leak', note: '权威 DNS 泄漏与解析器定位' },
  { id: 'ip-skk', name: 'Sukka 多路分流', url: 'https://ip.skk.moe/', category: 'route', note: '国内外 CDN/分流出口实测' },
  { id: 'scamalytics', name: 'Scamalytics 欺诈分', url: 'https://scamalytics.com/ip', category: 'purity', note: '高权重 IP Fraud Score 反查' },
  { id: 'ipinfo-web', name: 'IPinfo 归属地', url: 'https://ipinfo.io/', category: 'overall', note: 'ASN / 隐私标记 / 地理坐标' },
];

export function cloneDefaultIpCheckSites(): IpCheckSiteItem[] {
  return DEFAULT_IP_CHECK_SITES.map((s) => ({ ...s }));
}

export function normalizeSiteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('//')) return null;
  const hasAnyScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  const withProto = hasAnyScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname.includes('.')) return null;
    // Collapse redundant trailing slashes like https://ping0.cc// -> https://ping0.cc/
    const cleanPath = parsed.pathname.replace(/\/{2,}/g, '/');
    return `${parsed.origin}${cleanPath}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function sanitizeIpCheckSites(raw: unknown): IpCheckSiteItem[] {
  if (!Array.isArray(raw)) return [];
  const out: IpCheckSiteItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw.slice(0, 40)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const url = typeof item.url === 'string' ? normalizeSiteUrl(item.url) : null;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const cat = typeof item.category === 'string' && VALID_CATEGORIES.has(item.category as IpCheckSiteCategory)
      ? (item.category as IpCheckSiteCategory)
      : 'custom';
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `site-${out.length + 1}`;
    const name = typeof item.name === 'string' && item.name.trim()
      ? item.name.trim().slice(0, 40)
      : new URL(url).hostname;
    const note = typeof item.note === 'string' && item.note.trim() ? item.note.trim().slice(0, 80) : undefined;
    out.push({ id, name, url, category: cat, note });
  }
  return out;
}

export async function loadIpCheckSites(): Promise<IpCheckSiteItem[]> {
  const stored = await storageGet<unknown>(IP_CHECK_SITES_STORAGE_KEY);
  if (stored === undefined || stored === null) {
    return cloneDefaultIpCheckSites();
  }
  return sanitizeIpCheckSites(stored);
}

export async function saveIpCheckSites(sites: IpCheckSiteItem[]): Promise<IpCheckSiteItem[]> {
  const clean = sanitizeIpCheckSites(sites);
  await storageSet(IP_CHECK_SITES_STORAGE_KEY, clean);
  return clean;
}

export async function resetIpCheckSites(): Promise<IpCheckSiteItem[]> {
  const defaults = cloneDefaultIpCheckSites();
  await storageSet(IP_CHECK_SITES_STORAGE_KEY, defaults);
  return defaults;
}
