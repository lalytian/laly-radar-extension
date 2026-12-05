import { getCached, setCached, storageGet, storageRemove, storageSet } from '../lib/cache';
import type { Lang, PaginationMeta } from '../types/radar';
import { parseRetryAfterMs } from './deals';
import {
  RAW_POOL_BACKOFF_UNTIL_KEY,
  RAW_POOL_DEFAULT_CACHE_KEY,
  RAW_POOL_DEFAULT_CACHE_TTL_MS,
  RAW_POOL_PAGE_SIZE,
  RawPoolRateLimitError,
  buildRawPoolQuerySignature,
  buildRawPoolUrl,
  buildResultFromPayload,
  clampRawPoolQuery,
  type RawPoolChannel,
  type RawPoolDisplayLang,
  type RawPoolHours,
  type RawPoolMeta,
  type RawPoolPayload,
  type RawPoolQueryOptions,
  type RawPoolResult,
  type RawPoolStage,
} from './rawPool.parsers';

export * from './rawPool.parsers';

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

    const rawJson = (await res.json()) as Record<string, unknown>;
    const dataObj =
      rawJson.data && typeof rawJson.data === 'object' && !Array.isArray(rawJson.data)
        ? (rawJson.data as Record<string, unknown>)
        : rawJson;
    const topMeta =
      rawJson.meta && typeof rawJson.meta === 'object' && !Array.isArray(rawJson.meta)
        ? (rawJson.meta as Record<string, unknown>)
        : undefined;
    const raw = dataObj as Partial<RawPoolPayload>;
    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    const rawMetaSource = (raw.meta ?? topMeta) as Record<string, unknown> | undefined;
    const nestedStats =
      rawMetaSource?.stats &&
      typeof rawMetaSource.stats === 'object' &&
      !Array.isArray(rawMetaSource.stats)
        ? (rawMetaSource.stats as Record<string, unknown>)
        : undefined;
    const normalizedMeta: RawPoolMeta | undefined = rawMetaSource
      ? ({ ...(nestedStats ?? {}), ...rawMetaSource } as RawPoolMeta)
      : undefined;
    const payload: RawPoolPayload = {
      ok: typeof rawJson.ok === 'boolean' ? Boolean(rawJson.ok) : Boolean(raw.ok),
      ready: raw.ready,
      data_version: raw.data_version,
      meta: normalizedMeta,
      total:
        typeof raw.total === 'number'
          ? raw.total
          : typeof topMeta?.total === 'number'
            ? topMeta.total
            : rawItems.length,
      limit:
        typeof raw.limit === 'number'
          ? raw.limit
          : typeof topMeta?.limit === 'number'
            ? topMeta.limit
            : pageSize,
      offset:
        typeof raw.offset === 'number'
          ? raw.offset
          : typeof topMeta?.offset === 'number'
            ? topMeta.offset
            : cursor
              ? undefined
              : offset,
      page:
        typeof raw.page === 'number'
          ? raw.page
          : typeof topMeta?.page === 'number'
            ? topMeta.page
            : page,
      page_size:
        typeof raw.page_size === 'number'
          ? raw.page_size
          : typeof topMeta?.page_size === 'number'
            ? topMeta.page_size
            : pageSize,
      total_pages:
        typeof raw.total_pages === 'number'
          ? raw.total_pages
          : typeof topMeta?.total_pages === 'number'
            ? topMeta.total_pages
            : undefined,
      has_prev:
        typeof raw.has_prev === 'boolean'
          ? raw.has_prev
          : typeof topMeta?.has_prev === 'boolean'
            ? topMeta.has_prev
            : undefined,
      next_cursor: (raw.next_cursor ?? topMeta?.next_cursor ?? null) as string | null,
      has_more: Boolean(raw.has_more ?? topMeta?.has_more),
      pagination: (raw.pagination ?? topMeta?.pagination) as PaginationMeta | undefined,
      highlight_terms: Array.isArray(raw.highlight_terms) ? raw.highlight_terms : [],
      items: rawItems,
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
