import { getValidAccessToken, loadAuthSession, refreshAuthSession } from '../../lib/auth';
import { buildTranslateCacheKey, chunkTranslateItems } from './textUtils';
import {
  AUTH_REQUIRED_ZH,
  TRANSLATE_API_ENDPOINT,
  TRANSLATE_API_LIMITS,
  type TranslateBatchResponse,
  type TranslateInputItem,
  type TranslateRequestPayload,
  type TranslateResponseEnvelope,
  type TranslateResultItem,
  type TranslateSourceLang,
  type TranslateTargetLang,
} from './types';

const BG_CACHE_TTL_MS = 10 * 60 * 1000;
const BG_CACHE_MAX_ENTRIES = 500;

interface CacheEntry {
  text: string;
  engine: string;
  expiresAt: number;
}

const translationCache = new Map<string, CacheEntry>();
let rateLimitUntilMs = 0;

export function clearBackgroundTranslateCache(): void {
  translationCache.clear();
  rateLimitUntilMs = 0;
}

export function getBackgroundTranslateCacheSize(): number {
  return translationCache.size;
}

export function getRateLimitRemainingSec(now = Date.now()): number {
  if (rateLimitUntilMs <= now) return 0;
  return Math.max(1, Math.ceil((rateLimitUntilMs - now) / 1000));
}

function readCacheEntry(key: string, now = Date.now()): CacheEntry | null {
  const hit = translationCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= now) {
    translationCache.delete(key);
    return null;
  }
  // Refresh LRU order
  translationCache.delete(key);
  translationCache.set(key, hit);
  return hit;
}

function writeCacheEntry(key: string, text: string, engine: string, now = Date.now()): void {
  if (translationCache.has(key)) {
    translationCache.delete(key);
  } else if (translationCache.size >= BG_CACHE_MAX_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey !== undefined) {
      translationCache.delete(oldestKey);
    }
  }
  translationCache.set(key, {
    text,
    engine,
    expiresAt: now + BG_CACHE_TTL_MS,
  });
}

export function parseTranslateRetryAfterSec(
  headerVal: string | null | undefined,
  body?: TranslateResponseEnvelope | null
): number {
  const fromBody =
    typeof body?.retry_after === 'number'
      ? body.retry_after
      : typeof body?.error === 'object' && body?.error && typeof body.error.retry_after === 'number'
        ? body.error.retry_after
        : null;
  if (fromBody !== null && Number.isFinite(fromBody) && fromBody > 0) {
    return Math.min(300, Math.max(1, Math.ceil(fromBody)));
  }

  const raw = String(headerVal ?? '').trim();
  if (raw) {
    const numeric = Number(raw);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.min(300, Math.max(1, Math.ceil(numeric)));
    }
    const parsedDate = Date.parse(raw);
    if (!Number.isNaN(parsedDate)) {
      const diffSec = Math.ceil((parsedDate - Date.now()) / 1000);
      if (diffSec > 0) return Math.min(300, diffSec);
    }
  }
  return 10;
}

function extractErrorMessage(body: TranslateResponseEnvelope | null, fallback: string): string {
  if (!body?.error) return fallback;
  if (typeof body.error === 'string' && body.error.trim()) return body.error.trim();
  if (typeof body.error === 'object' && typeof body.error.message === 'string' && body.error.message.trim()) {
    return body.error.message.trim();
  }
  return fallback;
}

export interface TranslateBatchOptions {
  src?: TranslateSourceLang;
  tgt: TranslateTargetLang;
  items: TranslateInputItem[];
  accessToken?: string | null;
  bypassCache?: boolean;
  fetcher?: typeof fetch;
}

const TRANSLATE_URL = 'https://lalyvip.com/deal/api/translate';

async function postTranslateChunk(
  payload: TranslateRequestPayload,
  token: string,
  fetcher: typeof fetch
): Promise<{ res: Response; body: TranslateResponseEnvelope | null }> {
  const endpoint = TRANSLATE_API_ENDPOINT || TRANSLATE_URL;
  const res = await fetcher(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
    signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(15000) : undefined,
  });
  const body = (await res.json().catch(() => null)) as TranslateResponseEnvelope | null;
  return { res, body };
}

export async function translateBatch(options: TranslateBatchOptions): Promise<TranslateBatchResponse> {
  const src: TranslateSourceLang = options.src ?? 'auto';
  const tgt: TranslateTargetLang = options.tgt;
  const fetcher = options.fetcher ?? globalThis.fetch;

  const chunks = chunkTranslateItems(options.items, TRANSLATE_API_LIMITS);
  const flattened = chunks.flat();
  if (flattened.length === 0) {
    return { ok: true, src, tgt, items: [] };
  }

  const now = Date.now();
  const resultMap = new Map<string, TranslateResultItem>();
  const misses: TranslateInputItem[] = [];

  for (const item of flattened) {
    const key = buildTranslateCacheKey(src, tgt, item.text);
    const cached = options.bypassCache ? null : readCacheEntry(key, now);
    if (cached) {
      resultMap.set(item.id, {
        id: item.id,
        text: cached.text,
        engine: cached.engine,
        cached: true,
        elapsed_ms: 0,
      });
    } else {
      misses.push(item);
    }
  }

  if (misses.length === 0) {
    return {
      ok: true,
      src,
      tgt,
      items: flattened
        .map((item) => resultMap.get(item.id))
        .filter((item): item is TranslateResultItem => Boolean(item)),
    };
  }

  const remainingCooldown = getRateLimitRemainingSec(now);
  if (remainingCooldown > 0) {
    return {
      ok: false,
      src,
      tgt,
      items: Array.from(resultMap.values()),
      errorCode: 'RATE_LIMITED',
      retryAfterSec: remainingCooldown,
      errorMessage: `翻译请求较频繁，请 ${remainingCooldown}s 后重试`,
    };
  }

  let token = options.accessToken !== undefined ? options.accessToken : await getValidAccessToken();
  if (!token) {
    return {
      ok: false,
      src,
      tgt,
      items: Array.from(resultMap.values()),
      errorCode: 'AUTH_REQUIRED',
      errorMessage: AUTH_REQUIRED_ZH,
    };
  }

  const missChunks = chunkTranslateItems(misses, TRANSLATE_API_LIMITS);

  for (const batch of missChunks) {
    // Deduplicate identical texts within the same outbound batch
    const uniqueByText = new Map<string, { rep: TranslateInputItem; ids: string[] }>();
    for (const item of batch) {
      const existing = uniqueByText.get(item.text);
      if (existing) {
        existing.ids.push(item.id);
      } else {
        uniqueByText.set(item.text, { rep: item, ids: [item.id] });
      }
    }
    const outboundItems = Array.from(uniqueByText.values()).map((entry) => entry.rep);

    try {
      let { res, body } = await postTranslateChunk({ src, tgt, items: outboundItems }, token, fetcher);

      if (res.status === 401 && options.accessToken === undefined) {
        const session = await loadAuthSession();
        if (session) {
          try {
            const refreshed = await refreshAuthSession(session);
            token = refreshed.access_token;
            ({ res, body } = await postTranslateChunk({ src, tgt, items: outboundItems }, token, fetcher));
          } catch {
            // Fall through to AUTH_REQUIRED below
          }
        }
      }

      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          src,
          tgt,
          items: Array.from(resultMap.values()),
          errorCode: 'AUTH_REQUIRED',
          errorMessage: AUTH_REQUIRED_ZH,
        };
      }

      if (res.status === 429) {
        const retryAfterSec = parseTranslateRetryAfterSec(res.headers?.get?.('Retry-After'), body);
        rateLimitUntilMs = Date.now() + retryAfterSec * 1000;
        return {
          ok: false,
          src,
          tgt,
          items: Array.from(resultMap.values()),
          errorCode: 'RATE_LIMITED',
          retryAfterSec,
          errorMessage: `翻译请求较频繁，已暂停队列，请 ${retryAfterSec}s 后重试`,
        };
      }

      if (!res.ok || !body?.ok || !Array.isArray(body.data?.items)) {
        const code = res.status >= 400 && res.status < 500 ? 'BAD_REQUEST' : 'SERVER';
        return {
          ok: false,
          src,
          tgt,
          items: Array.from(resultMap.values()),
          errorCode: code,
          errorMessage: extractErrorMessage(body, `翻译服务暂不可用（HTTP ${res.status}）`),
        };
      }

      const returnedById = new Map<string, TranslateResultItem>();
      for (const returned of body.data.items) {
        if (returned && typeof returned.id === 'string') {
          returnedById.set(returned.id, returned);
        }
      }

      const writeNow = Date.now();
      for (const [origText, group] of uniqueByText.entries()) {
        const translated = returnedById.get(group.rep.id);
        if (!translated) continue;
        const cleanText = String(translated.text ?? '');
        const engine = String(translated.engine ?? 'laly');
        writeCacheEntry(buildTranslateCacheKey(src, tgt, origText), cleanText, engine, writeNow);
        for (const id of group.ids) {
          resultMap.set(id, {
            id,
            text: cleanText,
            engine,
            cached: Boolean(translated.cached),
            elapsed_ms: Number(translated.elapsed_ms ?? 0) || 0,
          });
        }
      }
    } catch {
      return {
        ok: false,
        src,
        tgt,
        items: Array.from(resultMap.values()),
        errorCode: 'NETWORK',
        errorMessage: '翻译请求网络异常，请稍后重试',
      };
    }
  }

  return {
    ok: true,
    src,
    tgt,
    items: flattened
      .map((item) => resultMap.get(item.id))
      .filter((item): item is TranslateResultItem => Boolean(item)),
  };
}
