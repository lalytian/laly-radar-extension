import { getCached, setCached, storageGet, storageRemove, storageSet } from '../lib/cache';
import { formatLocalDateTime, safeUrl } from '../lib/format';
import { hasChinese, isValidZhTranslation, translateDealCategory } from '../lib/i18n';
import { normalizePaginationMeta } from '../lib/pagination';
import type { CardBadge, DetailBlock, Lang, PaginationMeta, RadarCard } from '../types/radar';
import { parseRetryAfterMs } from './deals';

export const RAW_POOL_API_URL = 'https://lalyvip.com/deal/api/raw-pool';
export const RAW_POOL_PAGE_SIZE = 50;
export const RAW_POOL_DEFAULT_CACHE_TTL_MS = 60 * 1000;
export const RAW_POOL_QUERY_MAX_LEN = 80;
export const RAW_POOL_DEFAULT_CACHE_KEY = 'cache:v2:raw_pool:default';
export const RAW_POOL_BACKOFF_UNTIL_KEY = 'laly_raw_pool_backoff_until_v1';

export type RawPoolDisplayLang = 'zh' | 'en' | 'orig';
export type RawPoolStage = '' | 'raw_only' | 'refined';
export type RawPoolChannel =
  | ''
  | 'forum'
  | 'x'
  | 'tg'
  | 'reddit'
  | 'rss'
  | 'game'
  | 'official'
  | 'other';
export type RawPoolHours = 0 | 24 | 72 | 168 | 720;

export const RAW_POOL_CHANNELS: Exclude<RawPoolChannel, ''>[] = [
  'forum',
  'x',
  'tg',
  'reddit',
  'rss',
  'game',
  'official',
  'other',
];

const CHANNEL_LABELS: Record<Exclude<RawPoolChannel, ''>, { zh: string; en: string }> = {
  forum: { zh: '论坛', en: 'Forum' },
  x: { zh: 'X / 推特', en: 'X' },
  tg: { zh: 'Telegram', en: 'Telegram' },
  reddit: { zh: 'Reddit', en: 'Reddit' },
  rss: { zh: 'RSS 订阅', en: 'RSS' },
  game: { zh: '游戏区', en: 'Game' },
  official: { zh: '官方源', en: 'Official' },
  other: { zh: '其他', en: 'Other' },
};

export interface RawPoolMeta {
  total?: number;
  total_24h?: number;
  raw_only_total?: number;
  refined_total?: number;
  has_url_total?: number;
  deal_signal_total?: number;
  translated_zh_total?: number;
  translated_en_total?: number;
  by_channel?: Record<string, number>;
  synced_at?: string;
}

export interface RawPoolItem {
  id: number;
  signal_id: number;
  created_ts?: number;
  created_at?: string;
  source_domain?: string;
  channel?: string;
  source_kind?: string;
  source_name?: string;
  author?: string;
  title?: string;
  summary?: string;
  title_zh?: string | null;
  summary_zh?: string | null;
  title_en?: string | null;
  summary_en?: string | null;
  display_title?: string | null;
  display_summary?: string | null;
  translation_status?: string | null;
  url?: string;
  domain?: string;
  engagement?: string;
  has_url?: boolean;
  has_deal_signal?: boolean;
  rule_hits?: string[];
  risk_flags?: string[];
  expiry_hint?: string;
  track?: string;
  stage?: string;
  refined_deal_id?: number | null;
  refined_score?: number | null;
  refined_category?: string | null;
}

export interface RawPoolPayload {
  ok: boolean;
  ready?: boolean;
  data_version?: string;
  meta?: RawPoolMeta;
  total: number;
  limit: number;
  offset?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
  has_prev?: boolean;
  next_cursor?: string | null;
  has_more: boolean;
  pagination?: PaginationMeta;
  highlight_terms?: string[];
  items: RawPoolItem[];
}

export interface RawPoolQueryOptions {
  query?: string;
  stage?: RawPoolStage;
  channel?: RawPoolChannel;
  hours?: RawPoolHours;
  hasUrl?: boolean;
  hasDealSignal?: boolean;
  page?: number;
  pageSize?: number;
  limit?: number;
  offset?: number;
  cursor?: string;
  forceRefresh?: boolean;
  signal?: AbortSignal;
  lang?: Lang;
  displayLang?: RawPoolDisplayLang;
}

export interface RawPoolResult {
  cards: RadarCard[];
  meta: RawPoolMeta;
  total: number;
  nextCursor: string | null;
  nextOffset: number;
  hasMore: boolean;
  pagination: PaginationMeta;
  highlightTerms: string[];
  querySignature: string;
  displayLang: RawPoolDisplayLang;
  fetchedAt: number;
}

export class RawPoolRateLimitError extends Error {
  readonly status: number;
  readonly retryAfterSec: number;

  constructor(status: number, retryAfterSec: number, lang: Lang = 'zh') {
    super(
      lang === 'zh'
        ? `原始池请求过于频繁（${status}），请 ${retryAfterSec} 秒后重试`
        : `Raw pool rate limited (${status}); retry in ${retryAfterSec}s`
    );
    this.name = 'RawPoolRateLimitError';
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

export function clampRawPoolQuery(query?: string): string {
  return String(query ?? '')
    .trim()
    .slice(0, RAW_POOL_QUERY_MAX_LEN);
}

export function getRawPoolChannelLabel(ch: Exclude<RawPoolChannel, ''>, lang: Lang): string {
  return CHANNEL_LABELS[ch][lang];
}

export function buildRawPoolQuerySignature(
  opts: {
    query?: string;
    stage?: RawPoolStage;
    channel?: RawPoolChannel;
    hours?: RawPoolHours;
    hasUrl?: boolean;
    hasDealSignal?: boolean;
  } = {}
): string {
  const q = clampRawPoolQuery(opts.query).toLowerCase();
  const stage = opts.stage ?? '';
  const channel = opts.channel ?? '';
  const hours = opts.hours ?? 0;
  const hasUrl = opts.hasUrl ? '1' : '0';
  const hasDealSignal = opts.hasDealSignal ? '1' : '0';
  return `${q}|${stage}|${channel}|${hours}|${hasUrl}|${hasDealSignal}`;
}

export function buildRawPoolUrl(opts: RawPoolQueryOptions = {}): string {
  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(opts.pageSize ?? opts.limit ?? RAW_POOL_PAGE_SIZE))
  );
  const q = clampRawPoolQuery(opts.query);
  const displayLang: RawPoolDisplayLang = opts.displayLang ?? opts.lang ?? 'zh';
  const params = new URLSearchParams();
  params.set('page_size', String(pageSize));
  params.set('limit', String(pageSize));
  params.set('lang', displayLang);
  if (q) params.set('q', q);
  if (opts.stage) params.set('stage', opts.stage);
  if (opts.channel) params.set('channel', opts.channel);
  if (opts.hours && opts.hours > 0) params.set('hours', String(opts.hours));
  if (opts.hasUrl) params.set('has_url', '1');
  if (opts.hasDealSignal) params.set('has_deal_signal', '1');
  if (opts.cursor) {
    if (typeof opts.page === 'number' && opts.page >= 1) {
      params.set('page', String(Math.floor(opts.page)));
    }
    params.set('cursor', opts.cursor);
  } else {
    const page =
      typeof opts.page === 'number' && opts.page >= 1
        ? Math.floor(opts.page)
        : typeof opts.offset === 'number' && opts.offset > 0
          ? Math.floor(opts.offset / pageSize) + 1
          : 1;
    const offset =
      typeof opts.offset === 'number' && opts.offset >= 0
        ? Math.min(5000, Math.floor(opts.offset))
        : Math.min(5000, (page - 1) * pageSize);
    params.set('page', String(page));
    if (offset > 0) {
      params.set('offset', String(offset));
    }
  }
  return `${RAW_POOL_API_URL}?${params.toString()}`;
}

function pickTextTrim(val?: string | null): string {
  return typeof val === 'string' ? val.trim() : '';
}

function normalizeRawPoolCard(
  item: RawPoolItem,
  lang: Lang,
  displayLang: RawPoolDisplayLang = 'zh'
): RadarCard {
  const origTitle = pickTextTrim(item.title);
  const origSummary = pickTextTrim(item.summary);
  const zhTitleRaw = pickTextTrim(item.title_zh);
  const zhSummaryRaw = pickTextTrim(item.summary_zh);
  const enTitle = pickTextTrim(item.title_en);
  const enSummary = pickTextTrim(item.summary_en);
  const displayTitle = pickTextTrim(item.display_title);
  const displaySummary = pickTextTrim(item.display_summary);

  const zhTitle = isValidZhTranslation(zhTitleRaw, origTitle) ? zhTitleRaw : '';
  const zhSummary = isValidZhTranslation(zhSummaryRaw, origSummary) ? zhSummaryRaw : '';

  const selectedTitle =
    displayLang === 'orig'
      ? origTitle
      : displayLang === 'en'
        ? enTitle || origTitle
        : zhTitle || (hasChinese(displayTitle) ? displayTitle : '') || origTitle;
  const selectedSummary =
    displayLang === 'orig'
      ? origSummary
      : displayLang === 'en'
        ? enSummary || origSummary
        : zhSummary || (hasChinese(displaySummary) ? displaySummary : '') || origSummary;

  const title =
    selectedTitle ||
    selectedSummary.slice(0, 80) ||
    `#${item.signal_id}`;
  const summary =
    selectedSummary && selectedSummary !== title ? selectedSummary : undefined;

  const isTranslated =
    displayLang === 'orig'
      ? false
      : displayLang === 'zh'
        ? (Boolean(origTitle) && selectedTitle !== origTitle && hasChinese(selectedTitle)) ||
          (Boolean(origSummary) &&
            Boolean(selectedSummary) &&
            selectedSummary !== origSummary &&
            hasChinese(selectedSummary))
        : (Boolean(origTitle) && selectedTitle !== origTitle) ||
          (Boolean(origSummary) && Boolean(selectedSummary) && selectedSummary !== origSummary);

  const isRefined = item.stage === 'refined';
  const badges: CardBadge[] = [
    {
      text: isRefined
        ? typeof item.refined_score === 'number'
          ? `${lang === 'zh' ? '已精炼' : 'Refined'} ${item.refined_score}`
          : lang === 'zh'
            ? '已精炼'
            : 'Refined'
        : lang === 'zh'
          ? '仅原始'
          : 'Raw Only',
      tone: isRefined ? 'accent' : 'muted',
    },
  ];

  if (isTranslated) {
    badges.push({
      text: lang === 'zh' ? '译' : 'Translated',
      tone: 'blue',
    });
  }

  const chan = String(item.channel ?? '').trim().toLowerCase() as Exclude<RawPoolChannel, ''>;
  if (chan && chan in CHANNEL_LABELS) {
    badges.push({ text: CHANNEL_LABELS[chan][lang], tone: 'blue' });
  } else if (item.channel) {
    badges.push({ text: item.channel, tone: 'blue' });
  }

  if (item.has_deal_signal) {
    badges.push({ text: lang === 'zh' ? '含福利信号' : 'Deal Signal', tone: 'purple' });
  }

  const srcLower = String(item.source_name ?? '').trim().toLowerCase();
  const isTg = chan === 'tg' || srcLower.startsWith('tg_') || srcLower === 'telegram';
  if (isTg) {
    badges.push({
      text: lang === 'zh' ? 'TG社媒·需核验' : 'TG Social · Verify',
      tone: 'warn',
    });
  }

  if (item.refined_category) {
    badges.push({
      text: translateDealCategory(item.refined_category, lang),
      tone: 'muted',
    });
  }

  const riskFlags = Array.isArray(item.risk_flags)
    ? item.risk_flags.map((x) => String(x || '').trim()).filter(Boolean)
    : [];
  const warningText = isTg
    ? riskFlags.length > 0
      ? `${lang === 'zh' ? 'TG社媒搬运' : 'Telegram source'} · ${riskFlags.join(' · ')}`
      : lang === 'zh'
        ? '来源为 Telegram 原始采集信号，请自行核验真伪与链接安全性。'
        : 'Sourced from Telegram raw signal pool; verify authenticity before proceeding.'
    : riskFlags.length > 0
      ? riskFlags.join(' · ')
      : undefined;

  const createdAtIso =
    item.created_at?.trim() ||
    (typeof item.created_ts === 'number' && item.created_ts > 0
      ? new Date(item.created_ts * 1000).toISOString()
      : undefined);

  const detailBlocks: DetailBlock[] = [];
  if (isTranslated) {
    if (origTitle && origTitle !== title) {
      detailBlocks.push({
        label: lang === 'zh' ? '原文标题' : 'Original Title',
        text: origTitle,
      });
    }
    if (origSummary && origSummary !== origTitle && origSummary !== selectedSummary) {
      detailBlocks.push({
        label: lang === 'zh' ? '原文摘要' : 'Original Summary',
        text: origSummary,
      });
    }
  }
  detailBlocks.push({ label: 'signal_id', text: String(item.signal_id) });
  const capturedText = formatLocalDateTime(createdAtIso, { withYear: true });
  if (capturedText) {
    detailBlocks.push({
      label: lang === 'zh' ? '采集时间' : 'Captured',
      text: capturedText,
    });
  }
  if (item.channel || item.source_name) {
    detailBlocks.push({
      label: lang === 'zh' ? '来源' : 'Source',
      text: [item.channel, item.source_name].filter(Boolean).join(' · '),
    });
  }
  if (item.track) {
    detailBlocks.push({ label: lang === 'zh' ? '方向' : 'Track', text: item.track });
  }
  if (Array.isArray(item.rule_hits) && item.rule_hits.length > 0) {
    detailBlocks.push({
      label: lang === 'zh' ? '命中规则' : 'Rule Hits',
      text: item.rule_hits.join(', '),
    });
  }

  const vendor = item.source_name?.trim() || item.domain?.trim() || undefined;
  const searchText = [
    origTitle,
    origSummary,
    zhTitle,
    zhSummary,
    enTitle,
    enSummary,
    displayTitle,
    displaySummary,
    vendor,
    item.channel,
    item.track,
    item.domain,
    item.refined_category,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return {
    id: `raw:${item.id}:${item.signal_id}`,
    title,
    vendor,
    badges,
    summary,
    warningText,
    detailBlocks,
    url: safeUrl(item.url),
    createdAt: createdAtIso,
    expiresAt: item.expiry_hint || undefined,
    score: typeof item.refined_score === 'number' ? item.refined_score : undefined,
    favKey: `deal:raw:${item.signal_id || item.id}`,
    filterKeys: {
      category: item.refined_category || undefined,
      kind: isRefined ? 'refined' : 'raw_only',
      status: item.channel || undefined,
    },
    searchText,
  };
}

const rawPoolMemCache = new Map<string, { payload: RawPoolPayload; fetchedAt: number }>();
let rawPoolBackoffUntil = 0;

export function clearRawPoolMemCache(): void {
  rawPoolMemCache.clear();
}

export async function resetRawPoolCachesForTest(): Promise<void> {
  rawPoolMemCache.clear();
  rawPoolBackoffUntil = 0;
  await storageRemove(RAW_POOL_BACKOFF_UNTIL_KEY);
  await storageRemove(RAW_POOL_DEFAULT_CACHE_KEY);
}

async function assertRawPoolNotRateLimited(lang: Lang): Promise<void> {
  const stored = await storageGet<number>(RAW_POOL_BACKOFF_UNTIL_KEY);
  const until = Math.max(rawPoolBackoffUntil, typeof stored === 'number' ? stored : 0);
  const remainingMs = until - Date.now();
  if (remainingMs > 0) {
    rawPoolBackoffUntil = until;
    const waitSec = Math.max(1, Math.ceil(remainingMs / 1000));
    throw new RawPoolRateLimitError(429, waitSec, lang);
  }
}

async function handleRawPoolRateLimit(res: Response, lang: Lang): Promise<never> {
  const waitMs = parseRetryAfterMs(res.headers?.get?.('Retry-After') ?? null, 300_000);
  rawPoolBackoffUntil = Math.max(rawPoolBackoffUntil, Date.now() + waitMs);
  await storageSet(RAW_POOL_BACKOFF_UNTIL_KEY, rawPoolBackoffUntil);
  const waitSec = Math.max(1, Math.ceil(waitMs / 1000));
  throw new RawPoolRateLimitError(429, waitSec, lang);
}

function buildResultFromPayload(
  payload: RawPoolPayload,
  querySignature: string,
  fetchedAt: number,
  lang: Lang,
  displayLang: RawPoolDisplayLang,
  requestedPage = 1,
  requestedPageSize = RAW_POOL_PAGE_SIZE,
  requestedOffset = 0,
  usedCursor = false
): RawPoolResult {
  const seen = new Set<string>();
  const cards: RadarCard[] = [];
  for (const item of payload.items ?? []) {
    const card = normalizeRawPoolCard(item, lang, displayLang);
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    cards.push(card);
  }
  const pagination = normalizePaginationMeta({
    pagination: payload.pagination,
    page: payload.page,
    page_size: payload.page_size,
    total: typeof payload.total === 'number' ? payload.total : cards.length,
    total_pages: payload.total_pages,
    limit: payload.limit,
    offset: payload.offset ?? (usedCursor ? null : requestedOffset),
    has_prev: payload.has_prev,
    has_more: payload.has_more,
    next_cursor: payload.next_cursor ?? null,
    requestedPage,
    requestedPageSize,
    itemCount: cards.length,
    usedCursor,
    maxOffsetLimit: 5000,
  });
  const nextCursor = pagination.next_cursor ?? null;
  const baseOffset =
    typeof pagination.offset === 'number' ? pagination.offset : requestedOffset;
  const nextOffset = baseOffset + cards.length;
  const hasMore = Boolean(
    pagination.has_more && (nextCursor || usedCursor || (cards.length > 0 && nextOffset < 5000))
  );
  pagination.has_more = hasMore;
  pagination.has_next = hasMore;
  return {
    cards,
    meta: payload.meta ?? {},
    total: typeof payload.total === 'number' ? payload.total : cards.length,
    nextCursor,
    nextOffset,
    hasMore,
    pagination,
    highlightTerms: Array.isArray(payload.highlight_terms) ? payload.highlight_terms : [],
    querySignature,
    displayLang,
    fetchedAt,
  };
}

export async function fetchRawPool(
  opts: RawPoolQueryOptions = {}
): Promise<RawPoolResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const displayLang: RawPoolDisplayLang = opts.displayLang ?? lang;
  const query = clampRawPoolQuery(opts.query);
  const stage: RawPoolStage = opts.stage ?? '';
  const channel: RawPoolChannel = opts.channel ?? '';
  const hours: RawPoolHours = opts.hours ?? 0;
  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(opts.pageSize ?? opts.limit ?? RAW_POOL_PAGE_SIZE))
  );
  const cursor = opts.cursor?.trim() || '';
  const page =
    typeof opts.page === 'number' && opts.page >= 1
      ? Math.floor(opts.page)
      : !cursor && typeof opts.offset === 'number' && opts.offset > 0
        ? Math.floor(opts.offset / pageSize) + 1
        : 1;
  const offset =
    !cursor && typeof opts.offset === 'number' && opts.offset >= 0
      ? Math.min(5000, Math.floor(opts.offset))
      : !cursor
        ? Math.min(5000, (page - 1) * pageSize)
        : 0;
  const isPaged = Boolean(cursor || page > 1 || offset > 0);
  const querySignature = buildRawPoolQuerySignature({
    query,
    stage,
    channel,
    hours,
    hasUrl: opts.hasUrl,
    hasDealSignal: opts.hasDealSignal,
  });

  const isDefaultFirstPage =
    !query &&
    !stage &&
    !channel &&
    hours === 0 &&
    !opts.hasUrl &&
    !opts.hasDealSignal &&
    !isPaged &&
    pageSize === RAW_POOL_PAGE_SIZE;

  // Key cache without displayLang because payloads return original + title_zh/summary_zh + title_en/summary_en together
  const memKey = `${querySignature}|${pageSize}`;

  if (!isPaged && !opts.forceRefresh) {
    const memHit = rawPoolMemCache.get(memKey);
    if (memHit && Date.now() - memHit.fetchedAt < RAW_POOL_DEFAULT_CACHE_TTL_MS) {
      return buildResultFromPayload(
        memHit.payload,
        querySignature,
        memHit.fetchedAt,
        lang,
        displayLang,
        page,
        pageSize,
        0,
        false
      );
    }
    if (isDefaultFirstPage) {
      const stored = await getCached<RawPoolPayload>(
        RAW_POOL_DEFAULT_CACHE_KEY,
        RAW_POOL_DEFAULT_CACHE_TTL_MS
      );
      if (stored && !stored.expired) {
        rawPoolMemCache.set(memKey, { payload: stored.data, fetchedAt: stored.fetchedAt });
        return buildResultFromPayload(
          stored.data,
          querySignature,
          stored.fetchedAt,
          lang,
          displayLang,
          page,
          pageSize,
          0,
          false
        );
      }
    }
  }

  await assertRawPoolNotRateLimited(lang);

  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort(opts.signal?.reason);
  };
  if (opts.signal) {
    if (opts.signal.aborted) {
      controller.abort(opts.signal.reason);
    } else {
      opts.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timeoutId = globalThis.setTimeout(() => {
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, 15000);

  try {
    const url = buildRawPoolUrl({
      ...opts,
      query,
      page,
      pageSize,
      limit: pageSize,
      offset,
      cursor,
      displayLang,
    });
    const res = await fetch(url, {
      credentials: 'omit',
      signal: controller.signal,
      ...(opts.forceRefresh || isPaged ? { cache: 'no-store' as const } : {}),
    });
    if (res.status === 429) {
      await handleRawPoolRateLimit(res, lang);
    }
    if (!res.ok) {
      throw new Error(`原始池接口返回 ${res.status}`);
    }

    const raw = (await res.json()) as RawPoolPayload;
    const payload: RawPoolPayload = {
      ok: Boolean(raw.ok),
      ready: raw.ready,
      data_version: raw.data_version,
      meta: raw.meta,
      total: typeof raw.total === 'number' ? raw.total : Array.isArray(raw.items) ? raw.items.length : 0,
      limit: typeof raw.limit === 'number' ? raw.limit : pageSize,
      offset: typeof raw.offset === 'number' ? raw.offset : (cursor ? undefined : offset),
      page: typeof raw.page === 'number' ? raw.page : page,
      page_size: typeof raw.page_size === 'number' ? raw.page_size : pageSize,
      total_pages: typeof raw.total_pages === 'number' ? raw.total_pages : undefined,
      has_prev: typeof raw.has_prev === 'boolean' ? raw.has_prev : undefined,
      next_cursor: raw.next_cursor ?? null,
      has_more: Boolean(raw.has_more),
      pagination: raw.pagination,
      highlight_terms: Array.isArray(raw.highlight_terms) ? raw.highlight_terms : [],
      items: Array.isArray(raw.items) ? raw.items : [],
    };

    const fetchedAt = isDefaultFirstPage
      ? await setCached(RAW_POOL_DEFAULT_CACHE_KEY, payload)
      : Date.now();

    if (!isPaged) {
      if (rawPoolMemCache.size >= 40) {
        const oldestKey = rawPoolMemCache.keys().next().value;
        if (oldestKey !== undefined) rawPoolMemCache.delete(oldestKey);
      }
      rawPoolMemCache.set(memKey, { payload, fetchedAt });
    }

    return buildResultFromPayload(
      payload,
      querySignature,
      fetchedAt,
      lang,
      displayLang,
      page,
      pageSize,
      offset,
      Boolean(cursor)
    );
  } finally {
    globalThis.clearTimeout(timeoutId);
    opts.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchMoreRawPool(
  prev: RawPoolResult,
  opts: Omit<RawPoolQueryOptions, 'cursor' | 'offset' | 'forceRefresh'> = {}
): Promise<RawPoolResult> {
  if (!prev.hasMore) return prev;
  const displayLang: RawPoolDisplayLang =
    opts.displayLang ?? prev.displayLang ?? opts.lang ?? 'zh';
  const pageSize = opts.pageSize ?? opts.limit ?? prev.pagination.page_size ?? RAW_POOL_PAGE_SIZE;
  const useCursor = Boolean(prev.nextCursor);
  if (!useCursor && prev.nextOffset >= 5000) {
    return { ...prev, hasMore: false };
  }
  const next = await fetchRawPool({
    ...opts,
    displayLang,
    page: prev.pagination.page + 1,
    pageSize,
    limit: pageSize,
    ...(useCursor ? { cursor: prev.nextCursor! } : { offset: prev.nextOffset }),
    forceRefresh: true,
  });

  const seen = new Set(prev.cards.map((c) => c.id));
  const merged = [...prev.cards];
  for (const card of next.cards) {
    if (!seen.has(card.id)) {
      seen.add(card.id);
      merged.push(card);
    }
  }

  return {
    ...next,
    cards: merged,
    nextOffset: Math.max(next.nextOffset, merged.length),
    meta: next.meta && Object.keys(next.meta).length > 0 ? next.meta : prev.meta,
  };
}
