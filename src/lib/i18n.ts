import type {
  BlogSortMode,
  DealSortMode,
  Lang,
  LangPref,
  MainTabId,
  PoolLayerKey,
  SearchMarkType,
  TrendingSortMode,
} from '../types/radar';
import { UI_TEXT_EN } from './i18n.en';
import { UI_TEXT_ZH } from './i18n.zh';

export function detectSystemLang(): Lang {
  try {
    const raw =
      (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage?.()) ||
      (typeof navigator !== 'undefined' ? navigator.language : '') ||
      'zh-CN';
    return /^zh\b/i.test(raw) ? 'zh' : 'en';
  } catch {
    return 'zh';
  }
}

export function resolveLang(pref: LangPref): Lang {
  return pref === 'auto' ? detectSystemLang() : pref;
}

export function hasChinese(text?: string | null): boolean {
  return /[\u4e00-\u9fff]/.test(String(text ?? ''));
}

/**
 * Guard against legacy backend records where pure English text was written into *_zh.
 */
export function isValidZhTranslation(
  zhText?: string | null,
  origText?: string | null
): boolean {
  const cleanZh = typeof zhText === 'string' ? zhText.trim() : '';
  if (!cleanZh) return false;
  if (hasChinese(cleanZh)) return true;
  if (/[A-Za-z]{2,}/.test(cleanZh)) return false;
  const cleanOrig = typeof origText === 'string' ? origText.trim() : '';
  return Boolean(!cleanOrig || cleanZh !== cleanOrig);
}

/**
 * Forward-compatible bilingual field selector:
 * - zh: `${base}_zh` (rejected if pseudo-Chinese Latin text without Han chars) -> `${base}`
 * - en: `${base}_en` -> `${base}`
 */
export function pickLangText(
  record: Record<string, unknown>,
  baseField: string,
  lang: Lang
): string {
  const fallbackRaw = record[baseField];
  const fallback = typeof fallbackRaw === 'string' ? fallbackRaw.trim() : '';
  const localizedKey = lang === 'zh' ? `${baseField}_zh` : `${baseField}_en`;
  const primaryRaw = record[localizedKey];
  const primary = typeof primaryRaw === 'string' ? primaryRaw.trim() : '';
  if (primary) {
    if (lang === 'zh' && !isValidZhTranslation(primary, fallback)) {
      return fallback;
    }
    return primary;
  }
  return fallback;
}

const UI_TEXT = {
  zh: UI_TEXT_ZH,
  en: UI_TEXT_EN,
} as const;

export type UiKey = keyof typeof UI_TEXT_ZH;

export function t(lang: Lang, key: UiKey): string {
  return UI_TEXT[lang][key];
}

export const MAIN_TAB_LABELS: Record<Lang, Record<MainTabId, string>> = {
  zh: {
    deals: '福利雷达',
    'ai-news': 'AI热点',
    reset: '重置雷达',
    trending: '开源热点',
    rankings: '排行榜',
    'ai-cn': '国内AI',
    'ai-global': '海外AI',
    'cloud-cn': '国内云',
    'cloud-global': '国外云',
    relays: '中转站',
    nav: '导航',
    blog: '博客',
    bookmarks: '浏览器书签',
    'tab-stash': '标签收纳',
    'tab-freezer': '内存冻结',
    'ip-check': 'IP 检测',
    'qr-shortlink': '二维码 & 短链',
    'totp-calc': '2FA 换算',
    notes: '便签',
    saved: '收藏',
    subscriptions: '订阅账单',
    'wooden-fish': '敲木鱼',
    'weapon-forge': '强化打造',
    'gold-mines': '翻金寻宝',
    'game-mall': '游戏商城',
  },
  en: {
    deals: 'Deals',
    'ai-news': 'AI News',
    reset: 'Resets',
    trending: 'GitHub',
    rankings: 'Rankings',
    'ai-cn': 'CN AI',
    'ai-global': 'Intl AI',
    'cloud-cn': 'CN Cloud',
    'cloud-global': 'Intl Cloud',
    relays: 'Relays',
    nav: 'Nav',
    blog: 'Blog',
    bookmarks: 'Bookmarks',
    'tab-stash': 'Tab Stash',
    'tab-freezer': 'Tab Freezer',
    'ip-check': 'IP Check',
    'qr-shortlink': 'QR & Shortlink',
    'totp-calc': '2FA Calc',
    notes: 'Notes',
    saved: 'Saved',
    subscriptions: 'Subscriptions',
    'wooden-fish': 'Wooden Fish',
    'weapon-forge': 'Weapon Forge',
    'gold-mines': 'Gold Mines',
    'game-mall': 'Game Mall',
  },
};

export const POOL_LAYER_LABELS: Record<Lang, Record<PoolLayerKey, string>> = {
  zh: {
    raw_signals: '原始采集池',
    primary_filtered_pool: '初级筛选池',
    classified_pool: 'Stage-1 分类池',
  },
  en: {
    raw_signals: 'Raw Signals',
    primary_filtered_pool: 'Primary Pool',
    classified_pool: 'Classified Pool',
  },
};

export const MARK_TYPE_LABELS: Record<Lang, Record<SearchMarkType, string>> = {
  zh: {
    reviewed: '已核',
    useful: '有用',
    false_lead: '假线索',
    follow_up: '待跟进',
    pinned: '置顶关注',
  },
  en: {
    reviewed: 'Reviewed',
    useful: 'Useful',
    false_lead: 'False Lead',
    follow_up: 'Follow-up',
    pinned: 'Pinned',
  },
};

export const DEAL_SORT_LABELS: Record<Lang, Record<DealSortMode, string>> = {
  zh: {
    newest: '最新时间',
    score: '分值最高',
    expires: '即将过期',
    server: '服务端序',
  },
  en: {
    newest: 'Latest',
    score: 'Top Score',
    expires: 'Expiring',
    server: 'Server Order',
  },
};

export const BLOG_SORT_LABELS: Record<Lang, Record<BlogSortMode, string>> = {
  zh: {
    newest: '最新发布',
    views: '最多阅读',
    pinned: '置顶优先',
  },
  en: {
    newest: 'Latest',
    views: 'Most Viewed',
    pinned: 'Pinned First',
  },
};

export const TRENDING_SORT_LABELS: Record<Lang, Record<TrendingSortMode, string>> = {
  zh: {
    delta24h: '24h 飙升',
    delta7d: '7天涨幅',
    stars: 'Star 最多',
    newest: '最新收录',
  },
  en: {
    delta24h: '24h Surge',
    delta7d: '7d Growth',
    stars: 'Most Stars',
    newest: 'Newly Added',
  },
};

const DEAL_CAT_MAP: Record<string, { zh: string; en: string }> = {
  ai_credit: { zh: 'AI 额度', en: 'AI Credit' },
  ebook: { zh: '电子图书', en: 'eBooks' },
  vps_cloud: { zh: '云与 VPS', en: 'Cloud & VPS' },
  domain_net: { zh: '域名与网络', en: 'Domain & Net' },
  media_edu: { zh: '影音与学习', en: 'Media & Edu' },
  freebie: { zh: '喜加一 / 限免', en: 'Freebies' },
  pc_deal: { zh: 'PC / Steam 史低', en: 'PC / Steam' },
  console: { zh: '主机', en: 'Console' },
  software: { zh: '正版软件 / 限免', en: 'Software' },
  opensource: { zh: '开源自建', en: 'Open Source' },
  dev: { zh: '开发效率', en: 'Dev Tools' },
  game: { zh: '游戏福利', en: 'Games' },
  vps: { zh: '服务器/VPS', en: 'VPS' },
  cloud: { zh: '云服务', en: 'Cloud' },
  domain: { zh: '域名', en: 'Domain' },
  media: { zh: '影音', en: 'Media' },
  edu: { zh: '学习/教育', en: 'Education' },
  relay: { zh: '中转站', en: 'API Relay' },
  other: { zh: '其他', en: 'Other' },
  card: { zh: '虚拟卡', en: 'Cards' },
  sms: { zh: '接码', en: 'SMS' },
  carpool: { zh: '拼车', en: 'Shared Plan' },
  proxy: { zh: '代理', en: 'Proxy' },
  trade: { zh: '交易', en: 'Trade' },
  crypto: { zh: '加密', en: 'Crypto' },
};

export function translateDealCategory(key: string, lang: Lang): string {
  return DEAL_CAT_MAP[key]?.[lang] ?? key;
}

const FULI_CAT_MAP: Record<string, { zh: string; en: string }> = {
  laly: { zh: 'Laly 自有生态', en: 'Laly Ecosystem' },
  ai_cn: { zh: '国内 AI 羊毛', en: 'CN AI Deals' },
  ai_global: { zh: '海外 AI 羊毛', en: 'Global AI Deals' },
  vps_cn: { zh: '国内 VPS / 算力羊毛', en: 'CN VPS & Compute' },
  vps_global: { zh: '海外免费云 / VPS', en: 'Global Free Cloud / VPS' },
  social_apps: { zh: '社媒发现 · 羊毛站', en: 'Social & Community Deals' },
};

export function translateFuliCategory(slug: string, fallbackName: string, lang: Lang): string {
  const mapped = FULI_CAT_MAP[slug];
  if (mapped) return mapped[lang];
  return fallbackName;
}

const FULI_TAG_MAP: Record<string, { zh: string; en: string }> = {
  official_verified: { zh: '官方核验', en: 'Official Verified' },
  community_deal: { zh: '社区羊毛', en: 'Community Deal' },
  community_verified: { zh: '社区核验', en: 'Community Verified' },
  always_free: { zh: '永久免费', en: 'Always Free' },
  forever: { zh: '永久免费', en: 'Forever Free' },
  allowance: { zh: '月度额度', en: 'Monthly Allowance' },
  monthly_quota: { zh: '月度额度', en: 'Monthly Quota' },
  trial_credit: { zh: '试用额度', en: 'Trial Credit' },
  trial: { zh: '限时试用', en: 'Trial' },
  paid_reference: { zh: '付费对照', en: 'Paid Reference' },
  discount: { zh: '折扣优惠', en: 'Discount' },
  credit: { zh: '赠金额度', en: 'Credit' },
  dev: { zh: '开发工具', en: 'Dev Tools' },
  shared: { zh: '共享资源', en: 'Shared' },
  vps: { zh: 'VPS 主机', en: 'VPS' },
  database: { zh: '数据库', en: 'Database' },
  container: { zh: '容器服务', en: 'Container' },
  static: { zh: '静态托管', en: 'Static Hosting' },
  storage: { zh: '对象存储', en: 'Storage' },
  community: { zh: '社区申请', en: 'Community' },
  free_tier: { zh: '含免费档', en: 'Free Tier' },
  unvalued: { zh: '待估值', en: 'Unvalued' },
  含免费档: { zh: '含免费档', en: 'Free Tier' },
  免费试用: { zh: '免费试用', en: 'Free Trial' },
  社媒羊毛: { zh: '社媒羊毛', en: 'Social Deals' },
  模型与推理: { zh: '模型与推理', en: 'Models & Inference' },
  直接白嫖: { zh: '直接白嫖', en: 'Freebies' },
  办公与个人助手: { zh: '办公与个人助手', en: 'Office & Assistant' },
  '开发 · Agent · 低代码': { zh: '开发 · Agent · 低代码', en: 'Dev · Agent · Low-Code' },
  门户: { zh: '门户', en: 'Portal' },
  总览: { zh: '总览', en: 'Overview' },
  榜单: { zh: '榜单', en: 'Rankings' },
};

export function translateFuliTag(tag: string, lang: Lang): string {
  const clean = tag.trim();
  const direct = FULI_TAG_MAP[clean] ?? FULI_TAG_MAP[clean.toLowerCase()];
  if (direct) return direct[lang];
  return clean;
}

const ENUM_TOKEN_RE =
  /^(?:official_verified|community_deal|community_verified|always_free|forever|allowance|monthly_quota|trial_credit|trial|paid_reference|discount|credit|free_tier|community|unvalued|new_site)$/i;

/**
 * Strips redundant upstream machine-concatenated enum strings
 * (from live_publisher.py:311: "{otype} | {ev_lvl} | ¥{val} ({conf})")
 * since those enums are already shown as tag badges below the title.
 * Preserves genuinely informative values (>0 CNY) or tutorial links if present.
 */
export function formatFuliDescription(rawDesc: string | undefined, lang: Lang): string {
  const raw = String(rawDesc ?? '').trim();
  if (!raw) return '';

  const looksLikeMachinePipe =
    raw.includes('|') &&
    (ENUM_TOKEN_RE.test(raw.split('|')[0].trim()) ||
      /\(unvalued\)/i.test(raw) ||
      /¥0\.00/.test(raw));

  if (!looksLikeMachinePipe) {
    return raw;
  }

  const parts = raw
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);

  const informative: string[] = [];
  for (const part of parts) {
    if (ENUM_TOKEN_RE.test(part)) continue;
    if (/^[¥$]?\s*0+(?:\.0+)?(?:\s*\([^)]*\))?$/i.test(part)) continue;
    const moneyMatch = part.match(/^([¥$]\s*[1-9][\d,]*(?:\.\d+)?)(?:\s*\([^)]*\))?$/);
    if (moneyMatch) {
      const amount = moneyMatch[1].replace(/\s+/g, '').replace(/\.00$/, '');
      informative.push(lang === 'zh' ? `参考价值 ${amount}` : `Est. ${amount}`);
      continue;
    }
    informative.push(part);
  }

  return Array.from(new Set(informative)).join(' · ');
}

const CLOUD_KIND_EN: Record<string, string> = {
  allowance: 'Allowance',
  forever: 'Always Free',
  trial: 'Trial',
  credit: 'Credit',
  community: 'Community',
  paid: 'Paid Ref',
  ended: 'Ended',
};

const CLOUD_STATUS_EN: Record<string, string> = {
  ok: 'Verified',
  check: 'Check',
  changed: 'Changed',
  ended: 'Ended',
};

export function translateCloudFreeKind(key: string, fallbackZh: string, lang: Lang): string {
  if (lang === 'en') return CLOUD_KIND_EN[key] ?? key;
  return fallbackZh;
}

export function translateCloudStatus(key: string, fallbackZh: string, lang: Lang): string {
  if (lang === 'en') return CLOUD_STATUS_EN[key] ?? key;
  return fallbackZh;
}
