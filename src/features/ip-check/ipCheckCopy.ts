import type { Lang } from '../../types/radar';
import { localizeQuotaWindow } from './ipCheckLocalize';
import type {
  EnvFingerprintReport,
  EnvSeverity,
  IpCheckMode,
  IpCheckSiteCategory,
  IpCheckSubTab,
  IpProviderStatus,
  IpRiskGrade,
} from './types';

export interface IpCheckCopy {
  title: string;
  subtitle: string;
  refreshBasicBtn: string;
  runDeepBtn: string;
  rerunDeepBtn: string;
  runningDeepBtn: string;
  modeBasicBadge: string;
  modeDeepBadge: string;
  targetIpPlaceholder: string;
  targetIpPlaceholderSignedIn: string;
  queryTargetBtn: string;
  sourcesBtn: string;
  ipLabel: string;
  locationLabel: string;
  asnLabel: string;
  networkTypeLabel: string;
  purityTitle: string;
  purityScoreLabel: string;
  riskScoreLabel: string;
  confidenceLabel: string;
  abuseReportsLabel: string;
  cacheHit: (ttl?: number) => string;
  cacheFresh: string;
  quotaLabel: (remaining: number, limit: number, window: string, tier: string, mode?: IpCheckMode, signedIn?: boolean) => string;
  providersToggle: (ok: number, total: number) => string;
  deepPromptHint: string;
  zipLabel: string;
  sourcesWeightedLabel: (n: number) => string;
  weightLabel: (pct: number) => string;
  scoreShortLabel: (score: number) => string;
  aiAuditTitle: string;
  aiAuditOverall: Record<'good' | 'warn' | 'risk', string>;
  aiPingsTitle: string;
  splitRoutesTitle: string;
  webrtcLabel: string;
  gradeLabels: Record<IpRiskGrade, string>;
  statusLabels: Record<IpProviderStatus, string>;
  guestQuotaHint: string;
  loginCta: string;
  rateLimitHint: (sec: number) => string;
  invalidIpHint: string;
  guestTargetBlockedHint: string;
  privacyFootNote: string;
  sourcesModalTitle: string;
  addSourceBtn: string;
  testSourceBtn: string;
  enrichedByLabel: (src: string) => string;
  backendUnconfiguredBanner: string;
  coordsLabel: string;
  rdnsLabel: string;
  subTabs: Record<IpCheckSubTab, string>;
  envScoreTitle: string;
  envRecheckBtn: string;
  envScanningHint: string;
  envSummaryStats: (anomalies: number, checked: number) => string;
  envAnomaliesTitle: (count: number) => string;
  envNoAnomaliesHint: string;
  envCrossChecksTitle: string;
  envHardwareDetailsTitle: string;
  envGradeLabels: Record<EnvFingerprintReport['grade'], string>;
  envSeverityLabels: Record<EnvSeverity, string>;
  siteCategories: Record<'all' | IpCheckSiteCategory, string>;
  addSiteBtn: string;
  resetSitesBtn: string;
  saveSiteBtn: string;
  cancelBtn: string;
  siteInvalidUrl: string;
  noSitesHint: string;
  envDetailLabels: {
    localeTz: string;
    voicesFonts: string;
    screenCpuRam: string;
    canvasApiRaf: string;
    echoUa: string;
    echoLang: string;
  };
}

export const IP_CHECK_COPY: Record<Lang, IpCheckCopy> = {
  zh: {
    title: 'IP 与网络体检',
    subtitle: '仅在打开或手动检测时请求 lalyvip.com，绝不后台静默扫描',
    refreshBasicBtn: '刷新基础',
    runDeepBtn: '开始 6 源深度体检',
    rerunDeepBtn: '重新 6 源深度体检',
    runningDeepBtn: '深度体检中…',
    modeBasicBadge: '当前: 基础(1源)',
    modeDeepBadge: '当前: 深度(6源)',
    targetIpPlaceholder: '输入指定公网 IP (登录后支持)',
    targetIpPlaceholderSignedIn: '输入任意公网 IPv4 / IPv6（如 8.8.8.8）',
    queryTargetBtn: '查指定 IP',
    sourcesBtn: '检测源',
    ipLabel: '当前检测 IP',
    locationLabel: '归属地 / 时区',
    asnLabel: 'ASN / 运营商',
    networkTypeLabel: '线路类型',
    purityTitle: 'IP 纯净度 & 风险评分',
    purityScoreLabel: '纯净度分',
    riskScoreLabel: '风险分',
    confidenceLabel: '置信度',
    abuseReportsLabel: '90天举报',
    cacheHit: (ttl) => (ttl ? `后端缓存 (${Math.ceil(ttl / 60)}m)` : '命中缓存'),
    cacheFresh: '实时聚合',
    quotaLabel: (rem, lim, win, tier, mode, signedIn) => {
      const w = localizeQuotaWindow(win, 'zh');
      if (mode === 'basic') {
        return `${signedIn ? '已登录 · 基础限频' : '基础限频'} 剩余 ${rem}/${lim} (${w})`;
      }
      const prefix = tier === 'guest' && !signedIn ? '游客试用' : '账号额度';
      return `${prefix} 剩余 ${rem}/${lim} (${w})`;
    },
    providersToggle: (ok, total) => `${total} 源情报明细 (${ok}/${total} 可用)`,
    deepPromptHint: '点击「深度纯净度体检」聚合多源纯净度分、VPN/机房识别与各源评分',
    zipLabel: '邮编',
    sourcesWeightedLabel: (n) => `${n} 源交叉加权`,
    weightLabel: (pct) => `权重 ${pct}%`,
    scoreShortLabel: (score) => `风险 ${score}`,
    aiAuditTitle: 'AI 防风控环境一致性体检',
    aiAuditOverall: { good: '环境良好', warn: '存在提醒项', risk: '高风险冲突' },
    aiPingsTitle: '主流 AI / 开发站连通延迟',
    splitRoutesTitle: '多路分流与本地 CORS 对照',
    webrtcLabel: 'WebRTC 泄露检测',
    gradeLabels: {
      clean: '极净 · 推荐',
      low: '低风险',
      medium: '中风险 · 慎用',
      high: '高危 · 易拒服',
      unknown: '待评估',
    },
    statusLabels: {
      ok: '正常',
      budget_capped: '额度保护',
      skipped: '已跳过',
      timeout: '超时',
      unconfigured: '未配置',
      rate_limited: '限流',
      error: '异常',
    },
    guestQuotaHint: '游客每日 3 次免费深度体检已用完，登录账号即可解锁 30 次/小时并支持指定 IP 查询。',
    loginCta: '登录解锁完整额度',
    rateLimitHint: (sec) => `触发接口频率限制，请 ${sec}s 后再试`,
    invalidIpHint: '目标 IP 格式无效或属于私网/保留地址，仅支持公网 IPv4 / IPv6。',
    guestTargetBlockedHint: '指定公网 IP 查询仅对已登录用户开放，请先登录账号。',
    privacyFootNote: '所有自定义检测源与 Token 仅存本地 chrome.storage.local，绝不上传服务端。',
    sourcesModalTitle: '前端直连 CORS 检测源管理',
    addSourceBtn: '添加自定义源',
    testSourceBtn: '测试',
    enrichedByLabel: (src) => `信息补全: ${src}`,
    backendUnconfiguredBanner:
      '后端 6 源 API Key 尚未配置生效（全部返回未配置/跳过），纯净度与风险评分暂不可用；归属地与 ASN 已由前端 CORS 源自动补全。请在 lalyvip.com 后端注入 6 源 Key 并清理空缓存后重测。',
    coordsLabel: '坐标',
    rdnsLabel: 'rDNS',
    subTabs: { network: 'IP 与分流', env: '环境指纹', sites: '检测导航' },
    envScoreTitle: '浏览器环境评分',
    envRecheckBtn: '重新体检',
    envScanningHint: '正在采集浏览器指纹与交叉校验规则…',
    envSummaryStats: (anomalies, checked) => `${anomalies} 项异常 · 已检 ${checked} 项`,
    envAnomaliesTitle: (count) => `交叉校验异常 (${count})`,
    envNoAnomaliesHint: '未发现明显跨维度异常或自动化痕迹。',
    envCrossChecksTitle: '跨维度交叉校验矩阵',
    envHardwareDetailsTitle: '语言 / 字体 / 硬件 / HTTP 头细节',
    envGradeLabels: { clean: '推荐 · 较净', good: '良好', risk: '高风险', critical: '极危 · 易拦截' },
    envSeverityLabels: { critical: '致命', high: '高危', medium: '一般', info: '记录' },
    siteCategories: { all: '全部', overall: '综合', purity: '纯净度', leak: '泄漏检测', route: '分流路由', custom: '自定义' },
    addSiteBtn: '添加站点',
    resetSitesBtn: '恢复默认',
    saveSiteBtn: '保存',
    cancelBtn: '取消',
    siteInvalidUrl: '请输入有效的 https:// 或 http:// 网址',
    noSitesHint: '该分类暂无站点，点击右上角「恢复默认」或「添加站点」。',
    envDetailLabels: {
      localeTz: '区域 / 时区',
      voicesFonts: 'TTS 语音 / 中文字体',
      screenCpuRam: '屏幕 / CPU / 内存',
      canvasApiRaf: 'Canvas×3 / API / 帧率',
      echoUa: '回显 UA',
      echoLang: '语言头',
    },
  },
  en: {
    title: 'IP & Network Audit',
    subtitle: 'Runs on demand when opened or clicked — zero background IP polling',
    refreshBasicBtn: 'Refresh Basic',
    runDeepBtn: 'Run 6-Source Deep Check',
    rerunDeepBtn: 'Re-run Deep Check',
    runningDeepBtn: 'Checking…',
    modeBasicBadge: 'Mode: Basic (1)',
    modeDeepBadge: 'Mode: Deep (6)',
    targetIpPlaceholder: 'Query public IP (sign in required)',
    targetIpPlaceholderSignedIn: 'Query any public IPv4 / IPv6 (e.g. 8.8.8.8)',
    queryTargetBtn: 'Check IP',
    sourcesBtn: 'Sources',
    ipLabel: 'Checked IP',
    locationLabel: 'Location / TZ',
    asnLabel: 'ASN / ISP',
    networkTypeLabel: 'Network Type',
    purityTitle: 'IP Purity & Risk Score',
    purityScoreLabel: 'Purity',
    riskScoreLabel: 'Risk',
    confidenceLabel: 'Confidence',
    abuseReportsLabel: 'Reports (90d)',
    cacheHit: (ttl) => (ttl ? `Cached (${Math.ceil(ttl / 60)}m)` : 'Cached'),
    cacheFresh: 'Live',
    quotaLabel: (rem, lim, win, tier, mode, signedIn) => {
      if (mode === 'basic') {
        return `${signedIn ? 'Signed in · Basic' : 'Basic limit'} ${rem}/${lim} left (${win})`;
      }
      const prefix = tier === 'guest' && !signedIn ? 'Guest trial' : 'Quota';
      return `${prefix} ${rem}/${lim} left (${win})`;
    },
    providersToggle: (ok, total) => `Providers (${ok}/${total} ok)`,
    deepPromptHint: 'Click Deep Purity Check for multi-source purity score, VPN/IDC flags & breakdown',
    zipLabel: 'ZIP',
    sourcesWeightedLabel: (n) => `${n} sources weighted`,
    weightLabel: (pct) => `Wt ${pct}%`,
    scoreShortLabel: (score) => `Risk ${score}`,
    aiAuditTitle: 'AI Anti-Risk Environment Audit',
    aiAuditOverall: { good: 'Clean', warn: 'Attention', risk: 'High Risk' },
    aiPingsTitle: 'AI & Dev Sites Latency',
    splitRoutesTitle: 'Split-Route & CORS Probes',
    webrtcLabel: 'WebRTC Leak Probe',
    gradeLabels: {
      clean: 'Clean',
      low: 'Low Risk',
      medium: 'Medium Risk',
      high: 'High Risk',
      unknown: 'Unknown',
    },
    statusLabels: {
      ok: 'OK',
      budget_capped: 'Budget Cap',
      skipped: 'Skipped',
      timeout: 'Timeout',
      unconfigured: 'Unconfigured',
      rate_limited: 'Rate Limited',
      error: 'Error',
    },
    guestQuotaHint: 'Daily 3-check guest trial exhausted. Sign in for 30/hr quota and arbitrary public IP lookups.',
    loginCta: 'Sign in to Unlock',
    rateLimitHint: (sec) => `Rate limited — retry in ${sec}s`,
    invalidIpHint: 'Invalid or private/reserved IP target. Only public IPv4/IPv6 addresses are allowed.',
    guestTargetBlockedHint: 'Custom target IP queries require signing in first.',
    privacyFootNote: 'Custom CORS endpoints & keys stay strictly local in chrome.storage.local.',
    sourcesModalTitle: 'Frontend CORS Probe Sources',
    addSourceBtn: 'Add Source',
    testSourceBtn: 'Test',
    enrichedByLabel: (src) => `Enriched: ${src}`,
    backendUnconfiguredBanner:
      'Backend 6-source API keys are not active yet (all returned unconfigured/skipped), so purity and risk scores are unavailable. Geo & ASN metadata were filled by frontend CORS probes; configure keys & flush empty cache on lalyvip.com.',
    coordsLabel: 'Coords',
    rdnsLabel: 'rDNS',
    subTabs: { network: 'IP & Routes', env: 'Env Audit', sites: 'Check Sites' },
    envScoreTitle: 'Browser Environment Score',
    envRecheckBtn: 'Re-check',
    envScanningHint: 'Collecting browser fingerprint signals…',
    envSummaryStats: (anomalies, checked) => `${anomalies} anomalies · ${checked} checks`,
    envAnomaliesTitle: (count) => `Detected Anomalies (${count})`,
    envNoAnomaliesHint: 'No cross-dimension inconsistencies detected.',
    envCrossChecksTitle: 'Cross-Validation Matrix',
    envHardwareDetailsTitle: 'Locale, Fonts, Hardware & HTTP Headers',
    envGradeLabels: { clean: 'Clean', good: 'Good', risk: 'Risk', critical: 'Critical' },
    envSeverityLabels: { critical: 'Critical', high: 'High', medium: 'Medium', info: 'Info' },
    siteCategories: { all: 'All', overall: 'General', purity: 'Purity', leak: 'Leaks', route: 'Split-Route', custom: 'Custom' },
    addSiteBtn: 'Add Site',
    resetSitesBtn: 'Reset Defaults',
    saveSiteBtn: 'Save',
    cancelBtn: 'Cancel',
    siteInvalidUrl: 'Please enter a valid https:// or http:// URL',
    noSitesHint: 'No sites in this category. Click Reset Defaults or Add Site.',
    envDetailLabels: {
      localeTz: 'Locale / TZ',
      voicesFonts: 'TTS Voices / CN Fonts',
      screenCpuRam: 'Screen / CPU / RAM',
      canvasApiRaf: 'Canvas×3 / APIs / RAF',
      echoUa: 'Echo UA',
      echoLang: 'Lang',
    },
  },
};
