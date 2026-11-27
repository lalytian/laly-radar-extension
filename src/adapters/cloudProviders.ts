import { getCached, setCached } from '../lib/cache';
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
  gates?: string[] | string;
  offer?: string;
  offer_en?: string;
  limits?: string[] | string;
  region?: string;
  status?: string;
  verify?: string;
  country?: string;
  cn_access?: string;
  free_kind?: string;
  duration?: string;
  keepalive?: string;
  price_usd?: number | string | null;
  commercial?: boolean;
  note?: string;
  note_en?: string;
  best_for?: string;
  best_for_en?: string;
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
  totalCount: number;
  fetchedAt: number;
}

const FREE_KIND_ORDER = ['allowance', 'forever', 'trial', 'credit', 'community', 'paid', 'ended'];
const STATUS_ORDER = ['ok', 'check', 'changed', 'ended'];

const FALLBACK_KIND_LABELS: Record<string, string> = {
  allowance: '月额度',
  forever: '永久免费',
  trial: '限时试用',
  credit: '赠金/试用金',
  community: '社区/申请',
  paid: '对照',
  ended: '已结束',
};

const FALLBACK_STATUS_LABELS: Record<string, string> = {
  ok: '已核验',
  check: '待核验',
  changed: '有变动',
  ended: '已失效',
};

function mapTone(rawTone?: string, kind?: string): BadgeTone {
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

function normalizeProviderCard(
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

  const badges: CardBadge[] = [
    { text: kindLabel, tone: mapTone(kindMeta?.tone, freeKind) },
    { text: statusLabel, tone: mapTone(statusMeta?.tone) },
  ];
  if (p.region) badges.push({ text: `${lang === 'zh' ? '区:' : 'Region:'}${p.region}`, tone: 'muted' });
  if (p.cn_access) badges.push({ text: `${lang === 'zh' ? '访问:' : 'CN:'}${p.cn_access}`, tone: 'muted' });

  const priceStr =
    p.price_usd !== null && p.price_usd !== undefined && p.price_usd !== ''
      ? `$${p.price_usd}${lang === 'zh' ? '/月' : '/mo'}`
      : '';
  const metaLine = [
    priceStr,
    p.duration ? `${lang === 'zh' ? '周期:' : 'Term:'}${p.duration}` : '',
    p.type ? `${lang === 'zh' ? '类型:' : 'Type:'}${p.type}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const rawRecord = p as unknown as Record<string, unknown>;
  const specStr = formatList(p.spec);
  const gatesStr = formatList(p.gates);
  const limitsStr = formatList(p.limits);
  const offerText = pickLangText(rawRecord, 'offer', lang);
  const noteText = pickLangText(rawRecord, 'note', lang);
  const bestForText = pickLangText(rawRecord, 'best_for', lang);

  const detailBlocks: DetailBlock[] = [];
  if (specStr) detailBlocks.push({ label: lang === 'zh' ? '规格' : 'Spec', text: specStr });
  if (gatesStr) detailBlocks.push({ label: lang === 'zh' ? '领取门槛' : 'Gates', text: gatesStr });
  if (limitsStr) detailBlocks.push({ label: lang === 'zh' ? '限制' : 'Limits', text: limitsStr });
  if (p.keepalive) detailBlocks.push({ label: lang === 'zh' ? '保活/休眠' : 'Keepalive', text: p.keepalive });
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
    p.region,
    kindLabel,
    statusLabel,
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
    url: safeUrl(p.site),
    expired: freeKind === 'ended' || status === 'ended',
    filterKeys: {
      kind: freeKind,
      status,
    },
    searchText,
  };
}

export async function fetchCloudProviders(
  scope: CloudScope,
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<CloudResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const cacheKey = `cache:v2:cloud:raw:${lang}`;
  const defaultUrl = 'https://lalyvip.com/cloud/assets/data.js';
  const targetUrl =
    lang === 'en' ? 'https://lalyvip.com/cloud/assets/data.en.js' : defaultUrl;

  let bundle: CloudRawBundle | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cached = await getCached<CloudRawBundle>(cacheKey);
    if (cached && !cached.expired) {
      bundle = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!bundle) {
    let res = await fetch(targetUrl, {
      signal: AbortSignal.timeout(15000),
      ...(opts.forceRefresh ? { cache: 'no-store' as const } : {}),
    });
    if (!res.ok && lang === 'en') {
      res = await fetch(defaultUrl, {
        signal: AbortSignal.timeout(15000),
        ...(opts.forceRefresh ? { cache: 'no-store' as const } : {}),
      });
    }
    if (!res.ok) {
      throw new Error(`云资源接口返回 ${res.status}`);
    }
    const text = await res.text();
    bundle = parseCloudDataJs(text);
    fetchedAt = await setCached(cacheKey, bundle);
  }

  const scoped = bundle.providers.filter((p) =>
    scope === 'cn' ? p.country === 'cn' : p.country !== 'cn'
  );
  const cards = scoped.map((p) => normalizeProviderCard(p, bundle!.schema, lang, scope));

  const kindCounts: Record<string, number> = {};
  const statusCounts: Record<string, number> = {};
  cards.forEach((c) => {
    const k = c.filterKeys.kind || 'other';
    const s = c.filterKeys.status || 'ok';
    kindCounts[k] = (kindCounts[k] ?? 0) + 1;
    statusCounts[s] = (statusCounts[s] ?? 0) + 1;
  });

  const kindSchema = bundle.schema.dims?.free_kind?.items ?? {};
  const statusSchema = bundle.schema.dims?.status?.items ?? {};

  const freeKindChips: FilterChip[] = Object.keys(kindCounts)
    .sort((a, b) => {
      const ia = FREE_KIND_ORDER.indexOf(a);
      const ib = FREE_KIND_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((key) => {
      const zhLabel =
        key === 'paid'
          ? '对照'
          : kindSchema[key]?.short || kindSchema[key]?.label || FALLBACK_KIND_LABELS[key] || key;
      return {
        key,
        label: translateCloudFreeKind(key, zhLabel, lang),
        count: kindCounts[key],
        tone: mapTone(kindSchema[key]?.tone, key),
      };
    });

  const statusChips: FilterChip[] = Object.keys(statusCounts)
    .sort((a, b) => {
      const ia = STATUS_ORDER.indexOf(a);
      const ib = STATUS_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((key) => {
      const zhLabel =
        statusSchema[key]?.short || statusSchema[key]?.label || FALLBACK_STATUS_LABELS[key] || key;
      return {
        key,
        label: translateCloudStatus(key, zhLabel, lang),
        count: statusCounts[key],
        tone: mapTone(statusSchema[key]?.tone),
      };
    });

  return {
    scope,
    cards,
    freeKindChips,
    statusChips,
    totalCount: cards.length,
    fetchedAt,
  };
}
