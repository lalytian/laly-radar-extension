import { safeUrl } from '../lib/format';
import { pickLangText, translateDealCategory } from '../lib/i18n';
import type { CardBadge, DetailBlock, Lang, PaginationMeta, RadarCard } from '../types/radar';
import type { DealsFetchableSubTab, RawDeal, SlimDealsPayload } from './deals.filters';

function trimCacheText(val?: string | null, maxLen = 600): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen)}…` : trimmed;
}

const V2_FREEBIE_BENEFIT_TYPES = new Set([
  'free_tier',
  'free_credit',
  'free_trial',
  'limited_free',
  'reset_quota',
  'open_source_free',
]);

function normalizeDealTenScore(d: RawDeal): number | undefined {
  if (typeof d.score === 'number' && Number.isFinite(d.score)) return d.score;
  if (typeof d.rank_score === 'number' && Number.isFinite(d.rank_score)) {
    return Math.round((d.rank_score / 10) * 10) / 10;
  }
  return undefined;
}

export function slimDealsResponse(rawJson: unknown): SlimDealsPayload {
  const top = (rawJson && typeof rawJson === 'object' ? rawJson : {}) as Record<string, unknown>;
  const dataObj =
    top.data && typeof top.data === 'object' && !Array.isArray(top.data)
      ? (top.data as Record<string, unknown>)
      : top;
  const metaObj =
    top.meta && typeof top.meta === 'object' && !Array.isArray(top.meta)
      ? (top.meta as Record<string, unknown>)
      : top;
  const json = dataObj as Partial<SlimDealsPayload> & { items?: RawDeal[] };
  const paginationMeta = (json.pagination ?? metaObj.pagination) as PaginationMeta | undefined;
  const rawDeals = Array.isArray(json.items)
    ? json.items
    : Array.isArray(json.deals)
      ? json.deals
      : [];
  const topByCat = dataObj.by_category as Record<string, number> | undefined;
  const topByPool = dataObj.by_pool as Record<string, number> | undefined;
  const topBySubcat = dataObj.by_subcat as Record<string, number> | undefined;
  return {
    must_grab: Boolean(json.must_grab),
    total:
      typeof json.total === 'number'
        ? json.total
        : typeof metaObj.total === 'number'
          ? metaObj.total
          : undefined,
    limit:
      typeof json.limit === 'number'
        ? json.limit
        : typeof metaObj.limit === 'number'
          ? metaObj.limit
          : undefined,
    offset:
      typeof json.offset === 'number'
        ? json.offset
        : typeof metaObj.offset === 'number'
          ? metaObj.offset
          : undefined,
    page:
      typeof json.page === 'number'
        ? json.page
        : typeof metaObj.page === 'number'
          ? metaObj.page
          : undefined,
    page_size:
      typeof json.page_size === 'number'
        ? json.page_size
        : typeof metaObj.page_size === 'number'
          ? metaObj.page_size
          : undefined,
    total_pages:
      typeof json.total_pages === 'number'
        ? json.total_pages
        : typeof metaObj.total_pages === 'number'
          ? metaObj.total_pages
          : undefined,
    has_prev:
      typeof json.has_prev === 'boolean'
        ? json.has_prev
        : typeof metaObj.has_prev === 'boolean'
          ? metaObj.has_prev
          : undefined,
    has_more: Boolean(json.has_more ?? metaObj.has_more ?? paginationMeta?.has_more),
    pagination: paginationMeta,
    raw_pool_hits: typeof json.raw_pool_hits === 'number' ? json.raw_pool_hits : undefined,
    raw_pool_total: typeof json.raw_pool_total === 'number' ? json.raw_pool_total : undefined,
    totals: {
      all: json.totals?.all,
      by_category: topByCat ?? json.totals?.by_category ?? {},
      by_pool: topByPool ?? json.totals?.by_pool ?? undefined,
      by_subcat: topBySubcat ?? json.totals?.by_subcat ?? undefined,
    },
    deals: rawDeals.map((d) => {
      const title = trimCacheText(d.display_title ?? d.title, 260);
      const titleZhRaw = trimCacheText(d.title_zh, 260);
      const summary = trimCacheText(d.display_summary ?? d.benefit_summary ?? d.summary, 600);
      const summaryZhRaw = trimCacheText(d.summary_zh, 600);
      const isFreebie =
        d.freebie !== undefined
          ? d.freebie
          : V2_FREEBIE_BENEFIT_TYPES.has(String(d.benefit_type ?? '').trim().toLowerCase());
      const aiNoteRaw = [d.benefit_quote ?? d.ai_note, d.display_badge]
        .map((s) => trimCacheText(s, 300))
        .filter(Boolean)
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .join(' · ');
      return {
        id: d.id,
        title,
        title_zh: titleZhRaw && titleZhRaw !== title ? titleZhRaw : undefined,
        title_en: trimCacheText(d.title_en, 260),
        summary,
        summary_zh: summaryZhRaw && summaryZhRaw !== summary ? summaryZhRaw : undefined,
        summary_en: trimCacheText(d.summary_en, 600),
        vendor: trimCacheText(d.vendor ?? d.vendor_or_subject, 120) || d.source_name,
        credit: d.credit,
        expires_at: d.expires_at,
        link:
          trimCacheText(d.target_url, 500) ??
          trimCacheText(d.link, 500) ??
          trimCacheText(d.source_url, 500),
        category: d.channel_category ?? d.category,
        radar_pool: d.radar_pool,
        radar_subcat: d.radar_subcat,
        score: normalizeDealTenScore(d),
        risk: d.risk,
        warnings: d.warnings,
        freebie: isFreebie,
        status: d.status,
        created_at: d.created_at ?? d.updated_at ?? undefined,
        published_at: d.published_at,
        ai_note: trimCacheText(aiNoteRaw, 600),
        source_name: d.source_name,
        platform: d.source_platform ?? d.platform,
      };
    }),
  };
}

function normalizeWarnings(warnings: RawDeal['warnings']): string {
  if (Array.isArray(warnings)) {
    return warnings.map((w) => String(w || '').trim()).filter(Boolean).join(' · ');
  }
  return String(warnings ?? '').trim();
}

export function isTelegramDeal(
  d: Pick<RawDeal, 'platform' | 'source_name' | 'link'>
): boolean {
  const plat = String(d.platform ?? '').trim().toLowerCase();
  if (plat === 'tg' || plat === 'telegram') return true;
  const src = String(d.source_name ?? '').trim().toLowerCase();
  if (src.startsWith('tg_') || src === 'telegram') return true;
  const link = String(d.link ?? '').trim().toLowerCase();
  return /^https?:\/\/(t\.me|telegram\.me)\//i.test(link);
}

export function normalizeDealCard(
  d: RawDeal,
  subTab: DealsFetchableSubTab,
  lang: Lang
): RadarCard {
  const rawRecord = d as unknown as Record<string, unknown>;
  const title =
    pickLangText(rawRecord, 'title', lang) || (lang === 'zh' ? '未命名线索' : 'Untitled Deal');
  const summary = pickLangText(rawRecord, 'summary', lang);
  const vendor = (d.vendor || '').trim();
  const category = (d.category || 'other').trim();
  const subcat = (d.radar_subcat || '').trim();
  const pool = (d.radar_pool || '').trim();
  const categoryLabel = translateDealCategory(category, lang);
  const subcatLabel = subcat ? translateDealCategory(subcat, lang) : '';
  const primaryBadgeText =
    (subTab === 'games' || subTab === 'tools') && subcatLabel ? subcatLabel : categoryLabel;

  const isTg = isTelegramDeal(d);
  const badges: CardBadge[] = [{ text: primaryBadgeText, tone: 'accent' }];
  if (d.freebie) {
    badges.push({ text: lang === 'zh' ? '白嫖/免费' : 'Freebie', tone: 'blue' });
  }
  if (isTg) {
    badges.push({
      text: lang === 'zh' ? 'TG社媒·需核验' : 'TG Social · Verify',
      tone: 'warn',
    });
  }
  const normRisk = (d.risk || '').trim().toLowerCase();
  if (
    normRisk &&
    normRisk !== 'ok' &&
    normRisk !== 'low' &&
    normRisk !== 'none' &&
    !(isTg && normRisk === 'caution')
  ) {
    const riskText =
      normRisk === 'caution'
        ? lang === 'zh'
          ? '风险:需核验'
          : 'Risk:Caution'
        : normRisk === 'scam'
          ? lang === 'zh'
            ? '风险:高危'
            : 'Risk:Scam'
          : normRisk === 'expired'
            ? lang === 'zh'
              ? '已过期'
              : 'Expired'
            : lang === 'zh'
              ? `风险:${d.risk}`
              : `Risk:${d.risk}`;
    badges.push({
      text: riskText,
      tone: 'warn',
    });
  }

  const detailBlocks: DetailBlock[] = [];
  if (d.ai_note) {
    detailBlocks.push({
      label: lang === 'zh' ? 'AI 研判' : 'AI Note',
      text: String(d.ai_note).trim(),
    });
  }
  if (d.source_name || d.platform) {
    detailBlocks.push({
      label: lang === 'zh' ? '来源渠道' : 'Source',
      text: [d.platform, d.source_name].filter(Boolean).join(' · '),
    });
  }
  const timestamp = d.published_at || d.created_at || undefined;
  if (timestamp) {
    detailBlocks.push({
      label: lang === 'zh' ? '发布时间' : 'Published',
      text: String(timestamp).slice(0, 16).replace('T', ' '),
    });
  }

  const rawWarning = normalizeWarnings(d.warnings);
  const warningText = isTg
    ? rawWarning
      ? lang === 'zh'
        ? `TG社媒搬运 · ${rawWarning}`
        : `Telegram source · ${rawWarning}`
      : lang === 'zh'
        ? '来源为 Telegram 社媒频道搬运，请自行核验活动真伪与链接安全性。'
        : 'Sourced from a Telegram social channel. Please verify authenticity and link safety before proceeding.'
    : rawWarning;
  const metaLine = d.credit
    ? `${lang === 'zh' ? '额度：' : 'Credit: '}${String(d.credit).trim()}`
    : '';
  const searchText = [
    title,
    d.title,
    d.title_zh,
    d.title_en,
    vendor,
    summary,
    d.credit,
    categoryLabel,
    subcatLabel,
    warningText,
    isTg ? 'telegram tg 社媒风险' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const safeDealId =
    String(d.id ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9:._/-]/g, '-')
      .slice(0, 140) || 'item';

  return {
    id: `deal:${subTab}:${d.id}`,
    claimKey: `deal:${safeDealId}`,
    favKey: `deal:${safeDealId}`,
    claimSourceTab: 'deals',
    title,
    vendor: vendor || undefined,
    badges,
    summary: summary || undefined,
    metaLine: metaLine || undefined,
    warningText: warningText || undefined,
    detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
    url: safeUrl(d.link),
    createdAt: timestamp,
    expiresAt: d.expires_at ?? undefined,
    score: typeof d.score === 'number' ? d.score : undefined,
    filterKeys: {
      category,
      pool: pool || undefined,
      subcat: subcat || undefined,
    },
    searchText,
  };
}
