import type { Lang } from '../../types/radar';
import type { WebRtcLeakResult } from './types';

export const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  ipinfo_lite: 'IPinfo Lite',
  ipapi_is: 'ipapi.is',
  proxycheck: 'proxycheck.io',
  abuseipdb: 'AbuseIPDB',
  scamalytics: 'Scamalytics',
  ipregistry: 'Ipregistry',
};

export function formatAsn(val: unknown): string {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return `AS${val}`;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return '';
    return /^\d+$/.test(trimmed) ? `AS${trimmed}` : trimmed;
  }
  return '';
}

const CONTINENT_ZH: Record<string, string> = {
  europe: '欧洲',
  asia: '亚洲',
  'north america': '北美洲',
  'south america': '南美洲',
  africa: '非洲',
  oceania: '大洋洲',
  antarctica: '南极洲',
};

const NETWORK_TYPE_LABELS: Record<string, { zh: string; en: string }> = {
  unknown: { zh: '未知线路', en: 'Unknown' },
  vpn: { zh: 'VPN 线路', en: 'VPN' },
  proxy: { zh: '代理线路', en: 'Proxy' },
  tor: { zh: 'Tor 节点', en: 'Tor' },
  relay: { zh: '中继节点', en: 'Relay' },
  hosting: { zh: '机房托管 (IDC)', en: 'Hosting / IDC' },
  datacenter: { zh: '数据中心 (IDC)', en: 'Datacenter' },
  business: { zh: '商业网络', en: 'Business' },
  commercial: { zh: '商业专线', en: 'Commercial' },
  residential: { zh: '家庭住宅', en: 'Residential' },
  isp: { zh: '宽带运营商 (ISP)', en: 'ISP Broadband' },
  mobile: { zh: '移动蜂窝网', en: 'Mobile' },
  education: { zh: '教育科研网', en: 'Education' },
  government: { zh: '政府专线', en: 'Government' },
};

const RISK_FLAG_LABELS: Record<string, { zh: string; en: string }> = {
  is_vpn: { zh: 'VPN 节点', en: 'VPN' },
  vpn: { zh: 'VPN 节点', en: 'VPN' },
  is_proxy: { zh: '开放代理', en: 'Proxy' },
  proxy: { zh: '开放代理', en: 'Proxy' },
  is_tor: { zh: 'Tor 出口', en: 'Tor Exit' },
  tor: { zh: 'Tor 出口', en: 'Tor Exit' },
  is_datacenter: { zh: '数据中心 (IDC)', en: 'Datacenter' },
  datacenter: { zh: '数据中心 (IDC)', en: 'Datacenter' },
  is_hosting: { zh: '机房托管 (Hosting)', en: 'Hosting' },
  hosting: { zh: '机房托管 (Hosting)', en: 'Hosting' },
  is_abuser: { zh: '滥用记录', en: 'Abuser' },
  abuser: { zh: '滥用记录', en: 'Abuser' },
  is_mobile: { zh: '移动网络', en: 'Mobile' },
  mobile: { zh: '移动网络', en: 'Mobile' },
  is_crawler: { zh: '爬虫节点', en: 'Crawler' },
  crawler: { zh: '爬虫节点', en: 'Crawler' },
  is_relay: { zh: '中继节点', en: 'Relay' },
  relay: { zh: '中继节点', en: 'Relay' },
  is_bogon: { zh: '保留地址', en: 'Bogon' },
  isp: { zh: '运营商直连', en: 'ISP' },
};

const LEVEL_ZH: Record<string, string> = {
  'very low': '极低',
  low: '低',
  medium: '中',
  high: '高',
  critical: '极高',
  yes: '是',
  no: '否',
};

export function localizeCountry(countryCode: string, fallback: string, lang: Lang): string {
  const cc = countryCode.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cc) && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
    try {
      const name = new Intl.DisplayNames([lang === 'zh' ? 'zh-CN' : 'en'], { type: 'region' }).of(cc);
      if (name && name !== cc) return name;
    } catch {
      // Fallback below
    }
  }
  return fallback || cc;
}

export function localizeContinent(continent: string | undefined, lang: Lang): string {
  if (!continent) return '';
  if (lang === 'en') return continent;
  return CONTINENT_ZH[continent.trim().toLowerCase()] || continent;
}

export function localizeNetworkType(raw: string | undefined, lang: Lang): string {
  const key = (raw || 'unknown').trim().toLowerCase();
  const hit = NETWORK_TYPE_LABELS[key];
  if (hit) return hit[lang];
  return raw || NETWORK_TYPE_LABELS.unknown[lang];
}

export function localizeRiskFlag(flag: string, lang: Lang): string {
  const key = flag.trim().toLowerCase();
  return RISK_FLAG_LABELS[key]?.[lang] || flag;
}

export function localizeWebRtcStatus(status: WebRtcLeakResult['status'], lang: Lang): string {
  const map: Record<WebRtcLeakResult['status'], { zh: string; en: string }> = {
    idle: { zh: '待检测', en: 'idle' },
    clean: { zh: '无泄露', en: 'clean' },
    leak: { zh: '存在泄露', en: 'leak' },
    unsupported: { zh: '不支持', en: 'unsupported' },
    timeout: { zh: '超时', en: 'timeout' },
    error: { zh: '异常', en: 'error' },
  };
  return map[status]?.[lang] || status;
}

export function localizeQuotaWindow(win: string, lang: Lang): string {
  const key = win.trim().toLowerCase();
  if (lang === 'en') return win;
  if (key === '1m' || key === 'minute') return '每分钟';
  if (key === '1h' || key === 'hour') return '每小时';
  if (key === '1d' || key === 'day') return '每日';
  return win;
}

export function formatConfidencePct(confidence: number | string | null): string | null {
  if (confidence === null || confidence === undefined) return null;
  const n = typeof confidence === 'number' ? confidence : Number(confidence);
  if (Number.isFinite(n)) {
    const pct = n <= 1 ? Math.round(n * 100) : Math.round(n);
    return `${pct}%`;
  }
  return String(confidence);
}

function translateLevelWord(raw: string, lang: Lang): string {
  if (lang === 'en') return raw;
  return raw.replace(/\((Low|Very Low|Medium|High|Critical)\)/gi, (_, w: string) => `(${LEVEL_ZH[w.toLowerCase()] || w})`);
}

export function formatProviderSummary(summary: Record<string, unknown> | undefined, lang: Lang): string {
  if (!summary) return '';
  const parts: string[] = [];
  for (const [key, val] of Object.entries(summary)) {
    if (val === null || val === undefined || val === '') continue;
    const str = String(val).trim();
    const low = str.toLowerCase();
    if (key === 'company_type') {
      parts.push(`${lang === 'zh' ? '公司类型' : 'Type'}: ${localizeNetworkType(str, lang)}`);
    } else if (key === 'usage_type') {
      parts.push(`${lang === 'zh' ? '用途' : 'Usage'}: ${localizeNetworkType(str, lang)}`);
    } else if (key === 'type') {
      parts.push(`${lang === 'zh' ? '类型' : 'Type'}: ${localizeNetworkType(str, lang)}`);
    } else if (key === 'proxy') {
      parts.push(`${lang === 'zh' ? '代理' : 'Proxy'}: ${lang === 'zh' ? (LEVEL_ZH[low] || str) : str}`);
    } else if (key === 'abuser_score') {
      parts.push(`${lang === 'zh' ? '滥用分' : 'Abuser'}: ${translateLevelWord(str, lang)}`);
    } else if (key === 'total_reports') {
      parts.push(lang === 'zh' ? `举报: ${str} 次` : `Reports: ${str}`);
    } else if (key === 'risk_level') {
      parts.push(`${lang === 'zh' ? '风险等级' : 'Level'}: ${lang === 'zh' ? (LEVEL_ZH[low] || str) : str}`);
    } else if (key === 'risk') {
      parts.push(`${lang === 'zh' ? '子项风险分' : 'Sub-risk'}: ${str}`);
    } else {
      parts.push(`${key}: ${str}`);
    }
  }
  return parts.join(' · ');
}
