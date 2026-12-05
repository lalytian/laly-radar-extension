import type {
  BrowserEnvSnapshotData,
  EchoHeadersSnapshot,
  EnvAnomalyItem,
  EnvCrossCheckItem,
  EnvCrossCheckStatus,
  EnvFingerprintReport,
  EnvSeverity,
  IpCheckData,
  SplitRouteProbeResult,
  WebRtcLeakResult,
} from './types';

const SEVERITY_RANK: Record<EnvSeverity, number> = { critical: 0, high: 1, medium: 2, info: 3 };
const SEVERITY_PENALTY: Record<EnvSeverity, number> = { critical: 30, high: 20, medium: 10, info: 3 };
const CN_CODES = new Set(['CN', 'TW', 'HK', 'MO']);
const EN_COUNTRIES = new Set(['US', 'GB', 'CA', 'AU', 'SG', 'NZ', 'IE']);

function isLangAligned(cc: string, languages: string[]): boolean {
  const code = cc.toUpperCase();
  const primary = (languages[0] || '').toLowerCase();
  if (!code || !primary) return true;
  if (CN_CODES.has(code)) return languages.some((l) => l.toLowerCase().startsWith('zh'));
  if (code === 'JP') return primary.startsWith('ja') || primary.startsWith('en');
  if (code === 'KR') return primary.startsWith('ko') || primary.startsWith('en');
  if (EN_COUNTRIES.has(code)) return primary.startsWith('en');
  return !primary.startsWith('zh');
}

function getExpectedOffsetForTz(tz: string): number | null {
  try {
    const now = new Date();
    const utcDate = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }));
    const tzDate = new Date(now.toLocaleString('en-US', { timeZone: tz }));
    return Math.round((utcDate.getTime() - tzDate.getTime()) / 60000);
  } catch {
    return null;
  }
}

function extractExternalVia(via?: string): string {
  if (!via) return '';
  return via
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && !/^(?:\d+(?:\.\d+)?\s+)?caddy$/i.test(entry))
    .join(', ');
}

/**
 * Evaluate Ping0-style environment consistency cross-checks and 0-100 risk score.
 */
export function evaluateEnvFingerprintReport(
  snapshot: BrowserEnvSnapshotData,
  ipData: IpCheckData | null,
  webrtc: WebRtcLeakResult | null,
  splitRoutes: SplitRouteProbeResult[],
  echoHeaders: EchoHeadersSnapshot | null
): EnvFingerprintReport {
  const anomalies: EnvAnomalyItem[] = [];
  const crossChecks: EnvCrossCheckItem[] = [];

  const record = (
    id: string,
    status: EnvCrossCheckStatus,
    zh: string,
    en: string,
    detail: string,
    anomaly?: Omit<EnvAnomalyItem, 'id'>
  ) => {
    crossChecks.push({ id, status, label: { zh, en }, detail });
    if (anomaly) anomalies.push({ id, ...anomaly });
  };

  const cc = (ipData?.geo.country_code || '').toUpperCase();
  const ipTz = ipData?.geo.timezone || '';

  if (ipTz || cc) {
    const tzOk = !ipTz || ipTz.trim().toLowerCase() === snapshot.timeZone.trim().toLowerCase();
    record(
      'ip-tz',
      tzOk ? 'pass' : 'fail',
      'IP 国家 ↔ 时区',
      'IP Country <-> Timezone',
      `${cc || '?'} / ${ipTz || '?'} vs ${snapshot.timeZone}`,
      tzOk
        ? undefined
        : {
            severity: 'high',
            title: { zh: 'IP 时区 ↔ 浏览器时区不一致', en: 'IP Timezone != Browser Timezone' },
            measured: `ip=${cc || '?'} (${ipTz}) · browser=${snapshot.timeZone}`,
            advice: { zh: '调整系统时区或切换至与出口地区一致的浏览器环境。', en: 'Align OS/browser timezone with the exit IP region.' },
          }
    );
  }

  const expectedOffset = getExpectedOffsetForTz(snapshot.timeZone);
  const offsetOk = expectedOffset === null || Math.abs(expectedOffset - snapshot.tzOffsetMin) <= 60;
  record(
    'tz-offset',
    offsetOk ? 'pass' : 'fail',
    'tz offset ↔ Intl 时区',
    'TZ Offset <-> Intl TZ',
    `tz=${snapshot.timeZone} offset=${snapshot.tzOffsetMin}m`,
    offsetOk
      ? undefined
      : {
          severity: 'high',
          title: { zh: 'Date 偏移与 Intl 时区矛盾', en: 'Date Offset / Intl TZ Conflict' },
          measured: `tz=${snapshot.timeZone} · offset=${snapshot.tzOffsetMin} · expected=${expectedOffset}`,
          advice: { zh: '部分插件只改了 Intl 未同步 Date 偏移，建议统一原生时区。', en: 'Ensure Date.getTimezoneOffset and Intl timezone match.' },
        }
  );

  if (cc) {
    const langOk = isLangAligned(cc, snapshot.languages);
    record(
      'ip-lang',
      langOk ? 'pass' : 'warn',
      'IP 国家 ↔ 浏览器语言',
      'IP Country <-> Language',
      `${cc} vs ${snapshot.languages[0] || ''}`,
      langOk
        ? undefined
        : {
            severity: 'medium',
            title: { zh: 'IP 国家 ↔ 首选语言不一致', en: 'IP Country != Primary Language' },
            measured: `ip_country=${cc} · primary_lang=${snapshot.languages[0] || ''}`,
            advice: { zh: '海外注册/登录建议将 Chrome 首选语言调为对应地区语言。', en: 'Match Chrome primary language with your target exit region.' },
          }
    );
  }

  if (cc && snapshot.voiceTop) {
    const voiceOk = snapshot.voiceTop === cc || (!CN_CODES.has(cc) && EN_COUNTRIES.has(snapshot.voiceTop));
    record(
      'ip-voices',
      voiceOk ? 'pass' : 'fail',
      '语音包国家 ↔ IP 国家',
      'TTS Voices <-> IP Country',
      `ip=${cc} · voice_top=${snapshot.voiceTop} (${snapshot.voiceCount})`,
      voiceOk
        ? undefined
        : {
            severity: 'high',
            title: { zh: 'TTS 语音包暴露真实 OS 语言', en: 'TTS Voices Expose OS Locale' },
            measured: `ip_country=${cc} · voice_top=${snapshot.voiceTop} · total=${snapshot.voiceCount}`,
            advice: { zh: '系统 TTS 语音包属硬指纹；强风控场景建议匹配系统语言包。', en: 'OS speech voices are a hard fingerprint; match OS locale if needed.' },
          }
    );
  }

  if (cc && !CN_CODES.has(cc)) {
    const hasCnFonts = snapshot.cnFontsDetected.length > 0;
    record(
      'ip-cn-fonts',
      hasCnFonts ? 'warn' : 'pass',
      'IP 国家 ↔ 中文字体',
      'IP Country <-> CN Fonts',
      hasCnFonts ? snapshot.cnFontsDetected.slice(0, 3).join(', ') : 'none',
      hasCnFonts
        ? {
            severity: 'medium',
            title: { zh: '海外出口但本地含中文字体', en: 'Chinese Fonts Detected on Non-CN Exit' },
            measured: `ip=${cc} · fonts=${snapshot.cnFontsDetected.slice(0, 4).join(',')}`,
            advice: { zh: '电商等强风控平台会采集系统字体指纹，需时可使用干净系统容器。', en: 'High-risk e-commerce checks installed fonts; use a clean OS profile if needed.' },
          }
        : undefined
    );
  }

  const plat = snapshot.platform.toLowerCase();
  const rend = snapshot.webglRenderer.toLowerCase();
  const gpuMismatch =
    (plat.includes('mac') && /direct3d|d3d11|nvidia/i.test(rend)) ||
    (plat.includes('win') && /apple gpu/i.test(rend)) ||
    (plat.includes('linux') && /apple gpu|direct3d/i.test(rend));
  record(
    'ua-gpu',
    gpuMismatch ? 'fail' : 'pass',
    'UA 平台 ↔ GPU 渲染器',
    'UA Platform <-> GPU Renderer',
    `${snapshot.platform || '?'} / ${snapshot.webglRenderer || 'N/A'}`,
    gpuMismatch
      ? {
          severity: 'critical',
          title: { zh: 'UA 系统与显卡渲染器物理矛盾', en: 'UA Platform Conflicts with WebGL GPU' },
          measured: `platform=${snapshot.platform} · renderer=${snapshot.webglRenderer}`,
          advice: { zh: '切勿跨系统伪造 UA（如 Windows 改 macOS），极易被风控识别。', en: 'Avoid cross-OS User-Agent spoofing without matching WebGL strings.' },
        }
      : undefined
  );

  const fontConflict =
    (plat.includes('win') && snapshot.linuxFontsDetected.length > 0) ||
    (plat.includes('mac') && snapshot.cnFontsDetected.includes('Microsoft YaHei'));
  record(
    'ua-os-fonts',
    fontConflict ? 'warn' : 'pass',
    'UA 平台 ↔ 系统独占字体',
    'UA Platform <-> OS Fonts',
    fontConflict ? 'cross-OS fonts detected' : 'aligned',
    fontConflict
      ? {
          severity: 'medium',
          title: { zh: 'UA 平台与系统特征字体不匹配', en: 'UA Platform Conflicts with OS Fonts' },
          measured: `platform=${snapshot.platform}`,
          advice: { zh: '保持浏览器 UA 与宿主 OS 原生字体生态一致。', en: 'Keep UA platform aligned with native OS fonts.' },
        }
      : undefined
  );

  record(
    'canvas-stability',
    snapshot.canvasStable ? 'pass' : 'fail',
    'Canvas ×3 渲染稳定性',
    'Canvas x3 Stability',
    snapshot.canvasStable ? snapshot.canvasHashes[0] || 'N/A' : `drifted (${snapshot.canvasHashes.join(',')})`,
    snapshot.canvasStable
      ? undefined
      : {
          severity: 'high',
          title: { zh: 'Canvas 指纹每次变化（疑似噪点插件）', en: 'Canvas Hash Unstable (Noise Injection)' },
          measured: snapshot.canvasHashes.join(' != '),
          advice: { zh: '关闭随机噪声型防关联插件，改用稳定一致的指纹配置。', en: 'Disable random-noise Canvas extensions.' },
        }
  );

  const stealthHit = snapshot.webdriver || snapshot.automationGlobals.length > 0;
  record(
    'stealth-webdriver',
    stealthHit ? 'fail' : 'pass',
    '自动化特征检测',
    'Automation / WebDriver',
    stealthHit ? `webdriver=${snapshot.webdriver} ${snapshot.automationGlobals.join(',')}` : 'clean',
    stealthHit
      ? {
          severity: 'critical',
          title: { zh: '检测到自动化接管特征', en: 'Automation / WebDriver Detected' },
          measured: `webdriver=${snapshot.webdriver} globals=${snapshot.automationGlobals.join(',') || 'none'}`,
          advice: { zh: '当前处于受控自动化环境，重要账号建议换用常规浏览器。', en: 'Automation signals detected; switch to a standard browser session.' },
        }
      : undefined
  );

  const verConflict =
    snapshot.uaBrowser === 'chrome' &&
    snapshot.uaMajorVersion !== null &&
    snapshot.inferredMinChromeMajor !== null &&
    snapshot.uaMajorVersion < snapshot.inferredMinChromeMajor;
  record(
    'ua-engine-ver',
    verConflict ? 'fail' : 'pass',
    'UA 版本 ↔ API 特征内核',
    'UA Version <-> API Engine',
    `UA=${snapshot.uaMajorVersion ?? '?'} · API>=${snapshot.inferredMinChromeMajor ?? '?'}`,
    verConflict
      ? {
          severity: 'critical',
          title: { zh: 'UA 声明版本低于实际内核 API 特征', en: 'UA Version Older Than Exposed APIs' },
          measured: `ua_major=${snapshot.uaMajorVersion} · api_min=${snapshot.inferredMinChromeMajor}`,
          advice: { zh: 'UA 版本与现代 Web API 特征矛盾，请还原默认 UA。', en: 'Restore native User-Agent so version matches API features.' },
        }
      : undefined
  );

  if (webrtc && webrtc.status !== 'idle') {
    record(
      'webrtc-http',
      webrtc.srflxMismatch ? 'fail' : webrtc.localIps.length > 0 ? 'warn' : 'pass',
      'WebRTC IP ↔ HTTP IP',
      'WebRTC IP <-> HTTP IP',
      `pub=${webrtc.publicIps.join(',') || 'none'} mdns=${webrtc.mdnsHosts?.length ?? 0}`,
      webrtc.srflxMismatch
        ? {
            severity: 'critical',
            title: { zh: 'WebRTC 旁路公网 IP 泄露', en: 'WebRTC Public IP Leak' },
            measured: `rtc=${webrtc.publicIps.join(',')} vs exit=${ipData?.ip ?? '?'}`,
            advice: { zh: '请代理 UDP/STUN 流量或启用全局 TUN，防止真实 IP 从 WebRTC 泄漏。', en: 'Proxy UDP/STUN traffic or enable TUN mode.' },
          }
        : undefined
    );
  }

  const countrySet = Array.from(new Set(splitRoutes.filter((r) => r.status === 'ok' && r.countryCode).map((r) => r.countryCode!.toUpperCase())));
  const splitIps = Array.from(new Set(splitRoutes.filter((r) => r.status === 'ok' && r.ip).map((r) => r.ip)));
  if (splitRoutes.length > 0) {
    const splitConflict = countrySet.length >= 2;
    record(
      'split-country',
      splitConflict ? 'fail' : splitIps.length >= 2 ? 'warn' : 'pass',
      '多出口国家一致性',
      'Multi-Exit Country Match',
      `countries=[${countrySet.join(',') || '?'}] ips=${splitIps.length}`,
      splitConflict
        ? {
            severity: 'critical',
            title: { zh: '检测到国内外双出口分流（不同国家）', en: 'Cross-Country Split-Tunnel Detected' },
            measured: `countries=${countrySet.join(',')} · ips=${splitIps.join(',')}`,
            advice: { zh: '高危场景请关闭规则分流（PAC/Bypass CN），切换全局代理。', en: 'Switch from split-tunnel rules to global proxy.' },
          }
        : undefined
    );
  }

  if (echoHeaders) {
    const uaMismatch = Boolean(echoHeaders.user_agent && snapshot.ua && echoHeaders.user_agent !== snapshot.ua);
    const externalVia = extractExternalVia(echoHeaders.via);
    const hasProxyHeader = Boolean(echoHeaders.forwarded || externalVia);
    record(
      'http-headers',
      uaMismatch ? 'fail' : hasProxyHeader ? 'warn' : 'pass',
      'HTTP 请求头 ↔ 浏览器指纹',
      'HTTP Headers <-> JS Snapshot',
      uaMismatch ? 'UA mismatch' : hasProxyHeader ? 'Forwarded/Via present' : 'aligned',
      uaMismatch
        ? {
            severity: 'critical',
            title: { zh: '服务端 HTTP UA 与 JS UA 不一致', en: 'HTTP User-Agent != JS navigator.userAgent' },
            measured: `http=${echoHeaders.user_agent?.slice(0, 40)} != js=${snapshot.ua.slice(0, 40)}`,
            advice: { zh: '网关或扩展仅篡改了一端 UA，风控可立即识别。', en: 'Keep HTTP and JS User-Agent headers identical.' },
          }
        : hasProxyHeader
          ? {
              severity: 'medium',
              title: { zh: 'HTTP 请求携带 Forwarded / Via 代理头', en: 'Proxy Headers Exposed' },
              measured: `forwarded=${echoHeaders.forwarded || '-'} · via=${externalVia || '-'}`,
              advice: { zh: '清理透明代理附加的 Forwarded / Via 头。', en: 'Strip Forwarded/Via headers on your proxy.' },
            }
          : undefined
    );
  } else {
    record('http-headers', 'pending', 'HTTP 请求头一致性', 'HTTP Headers Consistency', 'Await /echo headers v1.1');
  }

  if (ipData) {
    const isDatacenter =
      /hosting|datacenter|idc/i.test(ipData.network.type || '') ||
      ipData.risk?.flags.some((f) => /datacenter|hosting|vpn|proxy|tor/i.test(f));
    record(
      'ip-network-risk',
      ipData.risk?.grade === 'high' ? 'fail' : isDatacenter ? 'warn' : 'pass',
      '出口 IP 线路与风控类型',
      'Exit IP Network & Risk',
      `${ipData.network.type || 'unknown'} · grade=${ipData.risk?.grade ?? 'unknown'}`,
      isDatacenter
        ? {
            severity: 'medium',
            title: { zh: '当前出口为机房 / 数据中心 IP', en: 'Datacenter / Hosting Exit IP' },
            measured: `type=${ipData.network.type} · org=${ipData.network.org || '-'}`,
            advice: { zh: '机房段在电商、支付场景风控较严，必要时换住宅线路。', en: 'Datacenter IPs face stricter checks than residential IPs.' },
          }
        : undefined
    );
  }

  anomalies.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  const score = Math.max(0, Math.min(100, anomalies.reduce((acc, a) => acc - SEVERITY_PENALTY[a.severity], 100)));
  const grade = score >= 85 ? 'clean' : score >= 65 ? 'good' : score >= 35 ? 'risk' : 'critical';

  return {
    score,
    grade,
    checkedCount: crossChecks.filter((c) => c.status !== 'pending').length + snapshot.apiTotalCount,
    anomalies,
    crossChecks,
    snapshot,
    echoHeaders,
  };
}
