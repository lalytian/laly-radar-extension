import type {
  AiEnvAuditItem,
  AiEnvAuditReport,
  IpCheckData,
  SplitRouteProbeResult,
  WebRtcLeakResult,
} from './types';

export interface BrowserEnvSnapshot {
  timeZone: string;
  languages: string[];
}

export function readBrowserEnvSnapshot(): BrowserEnvSnapshot {
  const timeZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';
  const languages =
    typeof navigator !== 'undefined' && Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? [...navigator.languages]
      : typeof navigator !== 'undefined' && navigator.language
        ? [navigator.language]
        : ['en-US'];
  return { timeZone, languages };
}

function timezoneMatches(ipTz: string, browserTz: string): boolean {
  const a = ipTz.trim().toLowerCase();
  const b = browserTz.trim().toLowerCase();
  if (!a || !b) return true;
  if (a === b) return true;
  // Treat US mainland or same macro-city zones cleanly when country offsets overlap rarely; strict city comparison is safer for AI anti-fraud
  return false;
}

function countryMatchesLanguage(countryCode: string, languages: string[]): boolean {
  const cc = countryCode.trim().toUpperCase();
  if (!cc) return true;
  const primary = (languages[0] || '').toLowerCase();
  if (cc === 'CN' || cc === 'TW' || cc === 'HK' || cc === 'MO') {
    return languages.some((l) => l.toLowerCase().startsWith('zh'));
  }
  if (cc === 'JP') return primary.startsWith('ja') || primary.startsWith('en');
  if (cc === 'KR') return primary.startsWith('ko') || primary.startsWith('en');
  if (['US', 'GB', 'CA', 'AU', 'SG', 'NZ', 'IE'].includes(cc)) {
    return primary.startsWith('en');
  }
  return !primary.startsWith('zh');
}

/**
 * Evaluate AI service anti-risk consistency between IP exit metadata and local browser signals.
 */
export function evaluateAiEnvAudit(
  data: IpCheckData | null,
  webrtc: WebRtcLeakResult | null,
  splitRoutes: SplitRouteProbeResult[],
  envOverride?: BrowserEnvSnapshot
): AiEnvAuditReport {
  const env = envOverride ?? readBrowserEnvSnapshot();
  const items: AiEnvAuditItem[] = [];

  if (data?.geo.timezone) {
    const ok = timezoneMatches(data.geo.timezone, env.timeZone);
    items.push({
      id: 'timezone',
      status: ok ? 'pass' : 'fail',
      label: { zh: '时区一致性', en: 'Timezone Match' },
      detail: ok
        ? { zh: `一致 (${data.geo.timezone})`, en: `Aligned (${data.geo.timezone})` }
        : {
            zh: `出口 ${data.geo.timezone} ≠ 浏览器 ${env.timeZone}`,
            en: `Exit ${data.geo.timezone} != Browser ${env.timeZone}`,
          },
    });
  }

  if (data?.geo.country_code) {
    const cc = data.geo.country_code.toUpperCase();
    const ok = countryMatchesLanguage(cc, env.languages);
    items.push({
      id: 'language',
      status: ok ? 'pass' : 'warn',
      label: { zh: '语言/地区亲和', en: 'Language Affinity' },
      detail: ok
        ? { zh: `${cc} · ${env.languages[0] ?? 'en'}`, en: `${cc} · ${env.languages[0] ?? 'en'}` }
        : {
            zh: `出口 ${cc}，浏览器首选 ${env.languages[0] ?? 'zh'}`,
            en: `Exit ${cc}, browser primary ${env.languages[0] ?? 'zh'}`,
          },
    });
  }

  if (webrtc && webrtc.status !== 'idle') {
    const isLeak = webrtc.status === 'leak';
    items.push({
      id: 'webrtc',
      status: isLeak ? (webrtc.srflxMismatch ? 'fail' : 'warn') : 'pass',
      label: { zh: 'WebRTC 泄露', en: 'WebRTC Leak' },
      detail:
        webrtc.status === 'unsupported'
          ? { zh: '当前环境无 WebRTC', en: 'WebRTC unsupported' }
          : webrtc.srflxMismatch
            ? {
                zh: `检测到旁路公网 IP: ${webrtc.publicIps.join(', ')}`,
                en: `Exposed public IP: ${webrtc.publicIps.join(', ')}`,
              }
            : webrtc.localIps.length > 0
              ? {
                  zh: `暴露局域网候选: ${webrtc.localIps.join(', ')}`,
                  en: `Local ICE exposed: ${webrtc.localIps.join(', ')}`,
                }
              : { zh: '未检测到真实 IP 泄露', en: 'No leak detected' },
    });
  }

  const okSplitIps = Array.from(new Set(splitRoutes.filter((r) => r.status === 'ok' && r.ip).map((r) => r.ip)));
  const okCountries = Array.from(
    new Set(splitRoutes.filter((r) => r.status === 'ok' && r.countryCode).map((r) => r.countryCode!.toUpperCase()))
  );
  if (okCountries.length >= 2) {
    items.push({
      id: 'split-route',
      status: 'fail',
      label: { zh: '跨国双出口分流', en: 'Cross-Country Split' },
      detail: {
        zh: `检测到 ${okCountries.join(' / ')} 混用出口，强风控建议切全局`,
        en: `Distinct exit countries active (${okCountries.join(' / ')})`,
      },
    });
  } else if (okSplitIps.length >= 2) {
    items.push({
      id: 'split-route',
      status: 'warn',
      label: { zh: '多路分流状态', en: 'Split Routing' },
      detail: {
        zh: `检测到 ${okSplitIps.length} 个不同出口 IP（规则分流/双栈生效中）`,
        en: `${okSplitIps.length} distinct exit IPs active (split-route / dual-stack)`,
      },
    });
  } else if (okSplitIps.length === 1) {
    items.push({
      id: 'split-route',
      status: 'pass',
      label: { zh: '多路出口一致', en: 'Unified Exit' },
      detail: { zh: `全部有效探针均指向 ${okSplitIps[0]}`, en: `All probes exit via ${okSplitIps[0]}` },
    });
  }

  if (data?.mode === 'deep' && data.risk) {
    const missingScores =
      data.risk.purity_score === null && data.risk.score === null && data.risk.grade === 'unknown';
    const grade = data.risk.grade;
    items.push({
      id: 'ip-purity',
      status: missingScores ? 'warn' : grade === 'high' ? 'fail' : grade === 'medium' ? 'warn' : 'pass',
      label: { zh: 'IP 风险评级', en: 'IP Purity Grade' },
      detail: missingScores
        ? {
            zh: '后端 6 源暂未配置有效 Key，缺纯净度评分',
            en: 'Backend 6-source keys unconfigured; no purity score yet',
          }
        : {
            zh: `纯净度 ${data.risk.purity_score ?? '--'} · 等级 ${grade.toUpperCase()}`,
            en: `Purity ${data.risk.purity_score ?? '--'} · Grade ${grade.toUpperCase()}`,
          },
    });
  }

  const hasFail = items.some((i) => i.status === 'fail');
  const hasWarn = items.some((i) => i.status === 'warn');
  return {
    overall: hasFail ? 'risk' : hasWarn ? 'warn' : 'good',
    browserTimeZone: env.timeZone,
    browserLanguages: env.languages,
    items,
  };
}
