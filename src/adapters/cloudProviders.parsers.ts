import { safeUrl } from '../lib/format';
import { pickLangText, translateCloudFreeKind, translateCloudStatus } from '../lib/i18n';
import type { BadgeTone, CardBadge, DetailBlock, FilterChip, Lang, RadarCard } from '../types/radar';

export type CloudScope = 'cn' | 'global';

export interface CloudProviderRaw {
  id: string;
  vendor: string;
  product?: string;
  site?: string;
  spec?: string[] | string;
  type?: string;
  type_label?: string;
  gates?: string[] | string;
  gate?: string;
  gate_level?: string;
  offer?: string;
  offer_en?: string;
  limits?: string[] | string;
  caps?: string[] | string;
  region?: string | string[];
  status?: string;
  verify?: string;
  updated?: string;
  country?: string;
  cn_access?: string | boolean;
  cn_access_tier?: string;
  free_kind?: string;
  duration?: string;
  keepalive?: string | boolean;
  no_keepalive?: boolean;
  sleep?: string;
  zero_trap?: boolean;
  price_usd?: number | string | null;
  commercial?: boolean;
  note?: string;
  note_en?: string;
  best_for?: string;
  best_for_en?: string;
  u?: string;
}

export interface VpsCnRaw {
  id?: string;
  key?: string;
  vendor?: string;
  product?: string;
  title?: string;
  category?: string;
  category_name?: string;
  vendor_group?: string;
  first_year?: string | number | null;
  annual_label?: string;
  price?: string | number | null;
  renew?: string | null;
  renew_same?: boolean;
  old_user_ok?: boolean;
  cond?: string;
  desc?: string;
  badge?: string;
  note?: string;
  term?: string;
  type?: string;
  type_name?: string;
  ident?: string;
  stars?: number;
  status?: string;
  link?: string;
  site?: string;
  region?: string;
}

export interface VpsCnCachedBundle {
  items: VpsCnRaw[];
  renewSameIds: string[];
  oldUserOkIds: string[];
}

export interface CloudGlobalCachedBundle {
  items: CloudProviderRaw[];
  facets: Record<string, unknown>;
}

interface SchemaDimItem {
  label: string;
  short?: string;
  tone?: string;
  hint?: string;
}

export interface CloudSchema {
  dims?: {
    free_kind?: { items?: Record<string, SchemaDimItem> };
    status?: { items?: Record<string, SchemaDimItem> };
  };
}

export interface CloudRawBundle {
  providers: CloudProviderRaw[];
  schema: CloudSchema;
}

export interface CloudResult {
  scope: CloudScope;
  cards: RadarCard[];
  freeKindChips: FilterChip[];
  statusChips: FilterChip[];
  typeChips?: FilterChip[];
  gateChips?: FilterChip[];
  kindTotals?: {
    forever: number;
    trial: number;
    all: number;
  };
  totalCount: number;
  fetchedAt: number;
}

export const FREE_KIND_ORDER = ['allowance', 'forever', 'trial', 'credit', 'community', 'paid', 'ended'];
export const STATUS_ORDER = ['ok', 'check', 'changed', 'ended'];
export const VPS_CN_CAT_ORDER = ['newuser', 'olduser', 'superbenefit', 'freeride', 'free'];
export const GATE_ORDER = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6'];

export const VPS_CN_CAT_LABELS: Record<Lang, Record<string, string>> = {
  zh: {
    newuser: '壹·新客',
    olduser: '贰·老客',
    superbenefit: '叁·超级福利',
    freeride: '肆·白嫖',
    free: '伍·免费资源',
  },
  en: {
    newuser: 'New User',
    olduser: 'Existing User',
    superbenefit: 'Super Perks',
    freeride: 'Free Ride',
    free: 'Free Resources',
  },
};

export const GATE_LABELS: Record<Lang, Record<string, string>> = {
  zh: {
    L0: 'L0 免绑卡',
    L1: 'L1 社交',
    L2: 'L2 手机',
    L3: 'L3 教育',
    L4: 'L4 审核',
    L5: 'L5 信用卡',
    L6: 'L6 实名/KYC',
  },
  en: {
    L0: 'L0 No Card',
    L1: 'L1 Social',
    L2: 'L2 Phone',
    L3: 'L3 Edu',
    L4: 'L4 Review',
    L5: 'L5 Card',
    L6: 'L6 KYC',
  },
};

export const PROVISION_TYPE_LABELS: Record<Lang, Record<string, string>> = {
  zh: {
    dev: '开发平台',
    cheap: '低价云',
    vps: 'VPS / 云主机',
    container: '容器',
    database: '数据库',
    shared: '虚拟主机',
    static: '静态托管',
    storage: '对象存储',
    serverless: '无服务器',
  },
  en: {
    dev: 'Dev Platform',
    cheap: 'Budget Cloud',
    vps: 'VPS / Compute',
    container: 'Containers',
    database: 'Database',
    shared: 'Shared Hosting',
    static: 'Static Hosting',
    storage: 'Object Storage',
    serverless: 'Serverless',
  },
};

export const FALLBACK_KIND_LABELS: Record<string, string> = {
  allowance: '月额度',
  forever: '永久免费',
  trial: '限时试用',
  credit: '赠金/试用金',
  community: '社区/申请',
  paid: '对照',
  ended: '已结束',
};

export const FALLBACK_STATUS_LABELS: Record<string, string> = {
  ok: '已核验',
  check: '待核验',
  changed: '有变动',
  ended: '已失效',
  sok: '在售',
};

export function mapTone(rawTone?: string, kind?: string): BadgeTone {
  if (kind === 'paid') return 'muted';
  switch (rawTone) {
    case 'green':
      return 'accent';
    case 'blue':
      return 'blue';
    case 'amber':
      return 'warn';
    case 'red':
      return 'danger';
    case 'purple':
      return 'purple';
    default:
      return 'muted';
  }
}

/**
 * Pure JSON extraction from https://lalyvip.com/cloud/assets/data.js (zero eval).
 */
export function parseCloudDataJs(text: string): CloudRawBundle {
  const dataMarker = text.indexOf('window.OFC_DATA');
  const schemaMarker = text.indexOf('window.OFC_SCHEMA');
  if (dataMarker === -1 || schemaMarker === -1) {
    throw new Error('cloud/assets/data.js 格式异常：未找到 OFC_DATA 或 OFC_SCHEMA');
  }
  const dataEq = text.indexOf('=', dataMarker);
  const rawData = text.slice(dataEq + 1, schemaMarker).trim().replace(/;\s*$/, '');
  const schemaEq = text.indexOf('=', schemaMarker);
  const rawSchema = text.slice(schemaEq + 1).trim().replace(/;\s*$/, '');

  const parsedData = JSON.parse(rawData) as { providers?: CloudProviderRaw[] };
  const parsedSchema = JSON.parse(rawSchema) as CloudSchema;

  if (!Array.isArray(parsedData.providers)) {
    throw new Error('cloud/assets/data.js 缺少 providers 数组');
  }
  return {
    providers: parsedData.providers,
    schema: parsedSchema,
  };
}

function formatList(val?: string[] | string): string {
  if (Array.isArray(val)) return val.map((s) => String(s || '').trim()).filter(Boolean).join('；');
  return String(val ?? '').trim();
}

function deriveGateLevel(p: CloudProviderRaw): string {
  const explicit = String(p.gate ?? p.gate_level ?? '').trim().toUpperCase();
  if (/^L[0-6]$/.test(explicit)) return explicit;
  const gText = formatList(p.gates).toLowerCase();
  if (gText.includes('kyc')) return 'L6';
  if (gText.includes('card') || gText.includes('信用卡')) return 'L5';
  if (gText.includes('edu') || gText.includes('student')) return 'L3';
  if (gText.includes('phone') || gText.includes('sms')) return 'L2';
  return 'L0';
}

export function normalizeProviderCard(
  p: CloudProviderRaw,
  schema: CloudSchema,
  lang: Lang,
  scope: CloudScope
): RadarCard {
  const kindItems = schema.dims?.free_kind?.items ?? {};
  const statusItems = schema.dims?.status?.items ?? {};

  const freeKind = p.free_kind || 'other';
  const status = p.status || 'ok';

  const kindMeta = kindItems[freeKind];
  const zhKindLabel =
    freeKind === 'paid'
      ? '对照 · 低价付费'
      : kindMeta?.short || kindMeta?.label || FALLBACK_KIND_LABELS[freeKind] || freeKind;
  const kindLabel =
    lang === 'en'
      ? translateCloudFreeKind(freeKind, zhKindLabel, 'en')
      : zhKindLabel;

  const statusMeta = statusItems[status];
  const zhStatusLabel =
    statusMeta?.short || statusMeta?.label || FALLBACK_STATUS_LABELS[status] || status;
  const statusLabel = translateCloudStatus(status, zhStatusLabel, lang);

  const regionText = Array.isArray(p.region) ? p.region.join('/') : String(p.region ?? '').trim();
  const cnAccessRaw = p.cn_access ?? p.cn_access_tier;
  const cnAccessBool =
    typeof cnAccessRaw === 'boolean'
      ? cnAccessRaw
      : /direct|直连|ok|yes|true/i.test(String(cnAccessRaw ?? ''));
  const gateLevel = deriveGateLevel(p);
  const zeroTrapBool =
    typeof p.zero_trap === 'boolean'
      ? p.zero_trap
      : gateLevel === 'L0' || gateLevel === 'L1';
  const noKeepaliveBool =
    typeof p.no_keepalive === 'boolean'
      ? p.no_keepalive
      : p.keepalive === false ||
        String(p.keepalive ?? '').toLowerCase() === 'none' ||
        String(p.keepalive ?? '').toLowerCase() === 'no';
  const provisionType = String(p.type ?? '').trim().toLowerCase();

  const badges: CardBadge[] = [
    { text: kindLabel, tone: mapTone(kindMeta?.tone, freeKind) },
    { text: statusLabel, tone: mapTone(statusMeta?.tone) },
  ];
  if (gateLevel) {
    badges.push({
      text: GATE_LABELS[lang][gateLevel] || gateLevel,
      tone: gateLevel <= 'L1' ? 'blue' : 'muted',
    });
  }
  if (regionText) badges.push({ text: `${lang === 'zh' ? '区:' : 'Region:'}${regionText}`, tone: 'muted' });
  if (cnAccessBool) badges.push({ text: lang === 'zh' ? '国内直连' : 'CN Direct', tone: 'blue' });

  const priceStr =
    p.price_usd !== null && p.price_usd !== undefined && p.price_usd !== ''
      ? `$${p.price_usd}${lang === 'zh' ? '/月' : '/mo'}`
      : '';
  const metaLine = [
    priceStr,
    p.duration ? `${lang === 'zh' ? '周期:' : 'Term:'}${p.duration}` : '',
    provisionType
      ? `${lang === 'zh' ? '类型:' : 'Type:'}${PROVISION_TYPE_LABELS[lang][provisionType] || p.type_label || p.type}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const rawRecord = p as unknown as Record<string, unknown>;
  const specStr = formatList(p.spec);
  const gatesStr = formatList(p.gates);
  const limitsStr = formatList(p.limits ?? p.caps);
  const offerText = pickLangText(rawRecord, 'offer', lang);
  const noteText = pickLangText(rawRecord, 'note', lang);
  const bestForText = pickLangText(rawRecord, 'best_for', lang);
  const keepaliveStr =
    typeof p.keepalive === 'boolean'
      ? p.keepalive
        ? lang === 'zh'
          ? '需保活'
          : 'Keepalive needed'
        : lang === 'zh'
          ? '免保活'
          : 'No keepalive'
      : String(p.keepalive ?? '').trim();

  const detailBlocks: DetailBlock[] = [];
  if (specStr) detailBlocks.push({ label: lang === 'zh' ? '规格' : 'Spec', text: specStr });
  if (gatesStr) detailBlocks.push({ label: lang === 'zh' ? '领取门槛' : 'Gates', text: gatesStr });
  if (limitsStr) detailBlocks.push({ label: lang === 'zh' ? '限制' : 'Limits', text: limitsStr });
  if (keepaliveStr) detailBlocks.push({ label: lang === 'zh' ? '保活/休眠' : 'Keepalive', text: keepaliveStr });
  if (bestForText) detailBlocks.push({ label: lang === 'zh' ? '适合场景' : 'Best For', text: bestForText });

  const title = p.product ? `${p.vendor} · ${p.product}` : p.vendor;
  const searchText = [
    title,
    p.vendor,
    p.product,
    offerText,
    p.offer,
    noteText,
    p.note,
    specStr,
    gatesStr,
    regionText,
    kindLabel,
    statusLabel,
    gateLevel,
    provisionType,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const safeCloudId =
    String(p.id ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9:._/-]/g, '-')
      .slice(0, 140) || 'item';

  return {
    id: `cloud:${p.id}`,
    claimKey: `cloud:${safeCloudId}`,
    favKey: `deal:cloud:${safeCloudId}`,
    claimSourceTab: scope === 'cn' ? 'cloud-cn' : 'cloud-global',
    title,
    vendor: p.vendor,
    badges,
    summary: offerText || specStr || undefined,
    metaLine: metaLine || undefined,
    warningText: noteText || undefined,
    detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
    url: safeUrl(p.site || p.u || (typeof p.offer === 'string' && p.offer.startsWith('http') ? p.offer : '')),
    expired: freeKind === 'ended' || status === 'ended',
    filterKeys: {
      kind: freeKind,
      status,
      provisionType: provisionType || undefined,
      gate: gateLevel || undefined,
      zeroTrap: zeroTrapBool,
      cnAccess: cnAccessBool,
      noKeepalive: noKeepaliveBool,
      commercial: Boolean(p.commercial),
    },
    searchText,
  };
}

export function normalizeVpsCnCard(
  item: VpsCnRaw,
  lang: Lang,
  renewSameSet: Set<string>,
  oldUserOkSet: Set<string>
): RadarCard {
  const idStr = String(item.id || item.key || `${item.vendor || 'vps'}:${item.product || 'item'}`);
  const cat = String(item.category || 'newuser').toLowerCase();
  const catLabel = VPS_CN_CAT_LABELS[lang][cat] || item.category_name || cat;
  const vendor = String(item.vendor || (lang === 'zh' ? '国内云' : 'CN Cloud'));
  const product = String(item.product || '');
  const title = String(item.title || (product ? `${vendor} · ${product}` : vendor));

  const firstYearRaw =
    item.first_year !== null && item.first_year !== undefined && String(item.first_year).trim() !== ''
      ? String(item.first_year).trim()
      : item.price !== null && item.price !== undefined && String(item.price).trim() !== ''
        ? `¥${item.price}`
        : String(item.annual_label ?? '').trim();
  const renewRaw = String(item.renew ?? '').trim();
  const combinedText = `${item.desc || ''} ${item.cond || ''} ${item.badge || ''} ${item.note || ''}`;
  const renewSame =
    Boolean(item.renew_same) ||
    renewSameSet.has(idStr) ||
    cat === 'free' ||
    cat === 'freeride' ||
    (Boolean(firstYearRaw) && firstYearRaw === renewRaw) ||
    /续费同价|永久免费|长期免费/.test(combinedText);
  const oldUserOk =
    Boolean(item.old_user_ok) ||
    oldUserOkSet.has(idStr) ||
    cat === 'olduser' ||
    cat === 'free' ||
    cat === 'freeride' ||
    cat === 'superbenefit';

  const badges: CardBadge[] = [{ text: catLabel, tone: 'accent' }];
  if (firstYearRaw && firstYearRaw !== '价格未公示') {
    badges.push({
      text: lang === 'zh' ? `首年 ${firstYearRaw}` : `1st Yr ${firstYearRaw}`,
      tone: 'accent',
    });
  }
  if (renewRaw) {
    badges.push({
      text: lang === 'zh' ? `续费 ${renewRaw}` : `Renew ${renewRaw}`,
      tone: renewSame ? 'blue' : 'warn',
    });
  } else if (renewSame) {
    badges.push({ text: lang === 'zh' ? '续费同价/免费' : 'Same Renew/Free', tone: 'blue' });
  }
  if (oldUserOk) {
    badges.push({ text: lang === 'zh' ? '老客可买' : 'Old User OK', tone: 'blue' });
  }
  if ((item.stars ?? 0) >= 4) {
    badges.push({ text: '★'.repeat(Math.min(5, item.stars ?? 0)), tone: 'purple' });
  }

  const detailBlocks: DetailBlock[] = [];
  if (item.cond) detailBlocks.push({ label: lang === 'zh' ? '购买条件' : 'Condition', text: item.cond });
  if (item.vendor_group) {
    detailBlocks.push({ label: lang === 'zh' ? '厂商分组' : 'Group', text: item.vendor_group });
  }
  if (item.term) detailBlocks.push({ label: lang === 'zh' ? '周期' : 'Term', text: item.term });
  if (item.badge || item.note) {
    detailBlocks.push({
      label: lang === 'zh' ? '提示' : 'Note',
      text: String(item.badge || item.note),
    });
  }

  const safeId = idStr.replace(/[^a-zA-Z0-9:._/-]/g, '-').slice(0, 140) || 'vps';
  const status = item.status || 'sok';

  return {
    id: `vpscn:${idStr}`,
    claimKey: `vpscn:${safeId}`,
    favKey: `deal:vpscn:${safeId}`,
    claimSourceTab: 'cloud-cn',
    title,
    vendor,
    badges,
    summary: item.desc || item.cond || undefined,
    metaLine: [item.type_name || item.type, item.region, item.term].filter(Boolean).join(' · ') || undefined,
    warningText: item.cond && item.cond.includes('失联') ? item.cond : item.note || undefined,
    detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
    url: safeUrl(item.link || item.site),
    score: item.stars,
    expired: status === 'ended',
    filterKeys: {
      kind: cat,
      status,
      renewSame,
      oldUserOk,
    },
    searchText: [title, vendor, product, item.desc, item.cond, item.vendor_group, catLabel, firstYearRaw, renewRaw]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  };
}
