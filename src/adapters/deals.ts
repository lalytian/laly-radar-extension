import { DEALS_CACHE_TTL_MS, getCached, setCached } from '../lib/cache';
import { safeUrl } from '../lib/format';
import { pickLangText, translateDealCategory } from '../lib/i18n';
import type { CardBadge, DealSortMode, DetailBlock, FilterChip, Lang, RadarCard } from '../types/radar';

export type DealsSubTab = 'clues' | 'must_grab';

interface RawDeal {
  id: number | string;
  title?: string;
  title_zh?: string;
  title_en?: string;
  summary?: string;
  summary_zh?: string;
  summary_en?: string;
  vendor?: string;
  credit?: string;
  expires_at?: string | null;
  link?: string;
  category?: string;
  score?: number;
  risk?: string;
  warnings?: string[] | string | null;
  freebie?: boolean | number;
  status?: string;
  created_at?: string;
  published_at?: string | null;
  ai_note?: string;
  source_name?: string;
  platform?: string;
}

interface SlimDealsPayload {
  deals: RawDeal[];
  totals?: {
    all?: number;
    by_category?: Record<string, number>;
    by_vendor?: Record<string, number>;
    by_source?: Record<string, number>;
  };
  must_grab?: boolean;
  total?: number;
  limit?: number;
  offset?: number;
  has_more?: boolean;
}

export interface DealsResult {
  cards: RadarCard[];
  categoryChips: FilterChip[];
  totalCount: number;
  fetchedAt: number;
  mustGrab: boolean;
}

function trimCacheText(val?: string | null, maxLen = 600): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen)}…` : trimmed;
}

function slimDealsResponse(json: SlimDealsPayload): SlimDealsPayload {
  const rawDeals = Array.isArray(json.deals) ? json.deals : [];
  return {
    must_grab: Boolean(json.must_grab),
    total: typeof json.total === 'number' ? json.total : undefined,
    limit: typeof json.limit === 'number' ? json.limit : undefined,
    offset: typeof json.offset === 'number' ? json.offset : undefined,
    has_more: Boolean(json.has_more),
    totals: {
      all: json.totals?.all,
      by_category: json.totals?.by_category ?? {},
    },
    deals: rawDeals.map((d) => {
      const title = trimCacheText(d.title, 260);
      const titleZhRaw = trimCacheText(d.title_zh, 260);
      const summary = trimCacheText(d.summary, 600);
      const summaryZhRaw = trimCacheText(d.summary_zh, 600);
      return {
        id: d.id,
        title,
        title_zh: titleZhRaw && titleZhRaw !== title ? titleZhRaw : undefined,
        title_en: trimCacheText(d.title_en, 260),
        summary,
        summary_zh: summaryZhRaw && summaryZhRaw !== summary ? summaryZhRaw : undefined,
        summary_en: trimCacheText(d.summary_en, 600),
        vendor: d.vendor,
        credit: d.credit,
        expires_at: d.expires_at,
        link: d.link,
        category: d.category,
        score: d.score,
        risk: d.risk,
        warnings: d.warnings,
        freebie: d.freebie,
        status: d.status,
        created_at: d.created_at,
        published_at: d.published_at,
        ai_note: trimCacheText(d.ai_note, 600),
        source_name: d.source_name,
        platform: d.platform,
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

function normalizeDealCard(d: RawDeal, subTab: DealsSubTab, lang: Lang): RadarCard {
  const rawRecord = d as unknown as Record<string, unknown>;
  const title =
    pickLangText(rawRecord, 'title', lang) || (lang === 'zh' ? '未命名线索' : 'Untitled Deal');
  const summary = pickLangText(rawRecord, 'summary', lang);
  const vendor = (d.vendor || '').trim();
  const category = (d.category || 'other').trim();
  const categoryLabel = translateDealCategory(category, lang);

  const isTg = isTelegramDeal(d);
  const badges: CardBadge[] = [{ text: categoryLabel, tone: 'accent' }];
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
    },
    searchText,
  };
}

function buildCategoryChips(
  payload: SlimDealsPayload,
  cards: RadarCard[],
  lang: Lang
): FilterChip[] {
  const counts: Record<string, number> = {};

  if (cards.length > 0) {
    for (const c of cards) {
      const k = c.filterKeys.category || 'other';
      counts[k] = (counts[k] ?? 0) + 1;
    }
  } else {
    const byCat = payload.totals?.by_category;
    if (byCat) {
      for (const [k, v] of Object.entries(byCat)) {
        if (typeof v === 'number' && v > 0) counts[k] = v;
      }
    }
  }

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({
      key,
      label: translateDealCategory(key, lang),
      count,
    }));
}

function parseTs(iso?: string): number {
  if (!iso) return -1;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? -1 : ts;
}

export function sortDealCards(cards: RadarCard[], sortMode: DealSortMode): RadarCard[] {
  if (sortMode === 'server') {
    return cards;
  }
  const copy = [...cards];
  if (sortMode === 'newest') {
    return copy.sort((a, b) => {
      const ta = parseTs(a.createdAt);
      const tb = parseTs(b.createdAt);
      if (ta !== tb) return tb - ta;
      return (b.score ?? 0) - (a.score ?? 0);
    });
  }
  if (sortMode === 'score') {
    return copy.sort((a, b) => {
      const sa = a.score ?? -1;
      const sb = b.score ?? -1;
      if (sa !== sb) return sb - sa;
      return parseTs(b.createdAt) - parseTs(a.createdAt);
    });
  }
  // expires: active expiring soonest -> no expiry -> already expired
  const now = Date.now();
  const rankExpiry = (card: RadarCard): [number, number] => {
    const exp = parseTs(card.expiresAt);
    if (exp === -1) return [1, -parseTs(card.createdAt)];
    if (exp < now) return [2, -exp];
    return [0, exp];
  };
  return copy.sort((a, b) => {
    const [ga, va] = rankExpiry(a);
    const [gb, vb] = rankExpiry(b);
    if (ga !== gb) return ga - gb;
    return va - vb;
  });
}

export async function fetchDeals(
  subTab: DealsSubTab,
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<DealsResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const cacheKey = `cache:v4:deals:${subTab}`;
  const cacheBust = opts.forceRefresh ? `&_t=${Date.now()}` : '';
  const url =
    subTab === 'must_grab'
      ? `https://lalyvip.com/deal/api/deals?must_grab=1${cacheBust}`
      : `https://lalyvip.com/deal/api/deals?sort=newest&limit=1000&offset=0${cacheBust}`;

  const cached = await getCached<SlimDealsPayload>(cacheKey, DEALS_CACHE_TTL_MS);
  const staleFallback = cached?.data ?? null;
  let payload: SlimDealsPayload | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh && cached && !cached.expired) {
    payload = cached.data;
    fetchedAt = cached.fetchedAt;
  }

  if (!payload) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`福利雷达接口返回 ${res.status}`);
    }
    const raw = (await res.json()) as SlimDealsPayload;
    const first = slimDealsResponse(raw);
    let mergedDeals = [...first.deals];

    if (subTab === 'clues') {
      const pageSize = Math.max(200, Math.min(1000, first.limit ?? 1000));
      const targetTotal = Math.min(
        Math.max(first.total ?? 0, first.totals?.all ?? 0, mergedDeals.length),
        10000
      );
      if ((first.has_more || targetTotal > mergedDeals.length) && mergedDeals.length > 0) {
        const offsets: number[] = [];
        for (let off = pageSize; off < targetTotal && offsets.length < 9; off += pageSize) {
          offsets.push(off);
        }
        if (offsets.length > 0) {
          let anyPageFailed = false;
          const pages = await Promise.allSettled(
            offsets.map(async (off) => {
              const pRes = await fetch(
                `https://lalyvip.com/deal/api/deals?sort=newest&limit=${pageSize}&offset=${off}${cacheBust}`,
                { signal: AbortSignal.timeout(20000), cache: 'no-store' }
              );
              if (!pRes.ok) {
                throw new Error(`HTTP ${pRes.status}`);
              }
              const pJson = (await pRes.json()) as SlimDealsPayload;
              return slimDealsResponse(pJson).deals;
            })
          );
          const seenIds = new Set(mergedDeals.map((d) => String(d.id)));
          for (const settled of pages) {
            if (settled.status !== 'fulfilled') {
              anyPageFailed = true;
              continue;
            }
            for (const deal of settled.value) {
              const sid = String(deal.id);
              if (!seenIds.has(sid)) {
                seenIds.add(sid);
                mergedDeals.push(deal);
              }
            }
          }
          if (anyPageFailed && staleFallback?.deals?.length) {
            for (const deal of staleFallback.deals) {
              const sid = String(deal.id);
              if (!seenIds.has(sid)) {
                seenIds.add(sid);
                mergedDeals.push(deal);
              }
            }
          }
        }
      }
    }

    payload = { ...first, deals: mergedDeals };
    fetchedAt = await setCached(cacheKey, payload);
  }

  const cards = payload.deals.map((d) => normalizeDealCard(d, subTab, lang));
  const categoryChips = buildCategoryChips(payload, cards, lang);

  return {
    cards,
    categoryChips,
    totalCount: cards.length,
    fetchedAt,
    mustGrab: Boolean(payload.must_grab) || subTab === 'must_grab',
  };
}
