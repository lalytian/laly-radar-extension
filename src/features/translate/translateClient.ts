import { buildTranslateCacheKey } from './textUtils';
import { translateBatch } from './translateApi';
import type {
  PageTranslateMode,
  PageTranslateStatus,
  TranslateBatchResponse,
  TranslateInputItem,
  TranslateResultItem,
  TranslateSourceLang,
  TranslateTargetLang,
} from './types';

const CLIENT_CACHE_MAX = 400;
const clientCache = new Map<string, TranslateResultItem>();

export function clearClientTranslateCache(): void {
  clientCache.clear();
}

function getClientCached(key: string): TranslateResultItem | null {
  const hit = clientCache.get(key);
  if (!hit) return null;
  clientCache.delete(key);
  clientCache.set(key, hit);
  return hit;
}

function setClientCached(key: string, value: TranslateResultItem): void {
  if (clientCache.has(key)) {
    clientCache.delete(key);
  } else if (clientCache.size >= CLIENT_CACHE_MAX) {
    const oldest = clientCache.keys().next().value;
    if (oldest !== undefined) clientCache.delete(oldest);
  }
  clientCache.set(key, value);
}

function canUseRuntimeMessaging(): boolean {
  return typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function';
}

export async function requestTranslateBatch(params: {
  src?: TranslateSourceLang;
  tgt: TranslateTargetLang;
  items: TranslateInputItem[];
  bypassCache?: boolean;
}): Promise<TranslateBatchResponse> {
  const src: TranslateSourceLang = params.src ?? 'auto';
  const tgt = params.tgt;
  const resultMap = new Map<string, TranslateResultItem>();
  const misses: TranslateInputItem[] = [];

  for (const item of params.items) {
    const key = buildTranslateCacheKey(src, tgt, item.text);
    const hit = params.bypassCache ? null : getClientCached(key);
    if (hit) {
      resultMap.set(item.id, { ...hit, id: item.id, cached: true, elapsed_ms: 0 });
    } else {
      misses.push(item);
    }
  }

  if (misses.length === 0) {
    return {
      ok: true,
      src,
      tgt,
      items: params.items
        .map((it) => resultMap.get(it.id))
        .filter((it): it is TranslateResultItem => Boolean(it)),
    };
  }

  let response: TranslateBatchResponse;
  if (canUseRuntimeMessaging()) {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'LALY_TRANSLATE_BATCH',
        src,
        tgt,
        items: misses,
        bypassCache: Boolean(params.bypassCache),
      })) as TranslateBatchResponse | undefined;
      if (res && typeof res.ok === 'boolean') {
        response = res;
      } else {
        response = await translateBatch({ src, tgt, items: misses, bypassCache: params.bypassCache });
      }
    } catch {
      response = await translateBatch({ src, tgt, items: misses, bypassCache: params.bypassCache });
    }
  } else {
    response = await translateBatch({ src, tgt, items: misses, bypassCache: params.bypassCache });
  }

  if (Array.isArray(response.items)) {
    const byId = new Map(misses.map((m) => [m.id, m.text]));
    for (const item of response.items) {
      resultMap.set(item.id, item);
      const orig = byId.get(item.id);
      if (orig) {
        setClientCached(buildTranslateCacheKey(src, tgt, orig), item);
      }
    }
  }

  return {
    ...response,
    items: params.items
      .map((it) => resultMap.get(it.id))
      .filter((it): it is TranslateResultItem => Boolean(it)),
  };
}

export const PAGE_TRANSLATE_OPTIONAL_ORIGINS = ['https://*/*', 'http://*/*'];
const PAGE_STATUS_EVENT = 'laly-page-translate-status';

let cachedHostPermGranted: boolean | null = null;

export async function checkPageTranslateHostPermission(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.permissions?.contains) {
    cachedHostPermGranted = false;
    return false;
  }
  try {
    const granted = await chrome.permissions.contains({
      origins: PAGE_TRANSLATE_OPTIONAL_ORIGINS,
    });
    cachedHostPermGranted = Boolean(granted);
    return cachedHostPermGranted;
  } catch {
    cachedHostPermGranted = false;
    return false;
  }
}

/**
 * Must be invoked directly inside a UI click handler (before other awaits) so Chrome preserves
 * the user-gesture token for optional_host_permissions.
 */
export async function requestPageTranslateHostPermission(): Promise<boolean> {
  if (cachedHostPermGranted === true) return true;
  if (typeof chrome === 'undefined' || !chrome.permissions?.request) return false;
  try {
    const granted = await chrome.permissions.request({
      origins: PAGE_TRANSLATE_OPTIONAL_ORIGINS,
    });
    cachedHostPermGranted = Boolean(granted);
    return cachedHostPermGranted;
  } catch {
    return false;
  }
}

export function broadcastPageTranslateStatus(status: PageTranslateStatus): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(PAGE_STATUS_EVENT, { detail: status }));
  }
}

export function subscribePageTranslateStatus(
  listener: (status: PageTranslateStatus) => void
): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<PageTranslateStatus>).detail;
    if (detail && typeof detail.active === 'boolean') listener(detail);
  };
  window.addEventListener(PAGE_STATUS_EVENT, handler);
  return () => window.removeEventListener(PAGE_STATUS_EVENT, handler);
}

export async function toggleActivePageTranslation(
  tgt: TranslateTargetLang = 'zh-CN',
  mode: PageTranslateMode = 'bilingual'
): Promise<PageTranslateStatus> {
  if (!canUseRuntimeMessaging()) {
    return {
      active: false,
      mode,
      tgt,
      translatedCount: 0,
      pendingCount: 0,
      pausedUntil: null,
      errorCode: 'RESTRICTED_PAGE',
      errorMessage: '请在 Chrome 扩展侧边栏中使用网页翻译',
    };
  }
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'LALY_PAGE_TRANSLATE_TOGGLE',
      tgt,
      mode,
    })) as PageTranslateStatus | undefined;
    if (res && typeof res.active === 'boolean') {
      broadcastPageTranslateStatus(res);
      return res;
    }
  } catch {
    // Fall through to generic failure
  }
  return {
    active: false,
    mode,
    tgt,
    translatedCount: 0,
    pendingCount: 0,
    pausedUntil: null,
    errorCode: 'NETWORK',
    errorMessage: '无法连接后台翻译服务',
  };
}

export async function grabActiveTabSelection(): Promise<{
  ok: boolean;
  text: string;
  errorMessage?: string;
}> {
  if (!canUseRuntimeMessaging()) {
    return { ok: false, text: '', errorMessage: '请在 Chrome 扩展中使用读取选区功能' };
  }
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'LALY_PAGE_GET_SELECTION',
    })) as { ok?: boolean; text?: string; errorMessage?: string } | undefined;
    return {
      ok: Boolean(res?.ok && res.text),
      text: String(res?.text ?? ''),
      errorMessage: res?.errorMessage,
    };
  } catch {
    return { ok: false, text: '', errorMessage: '无法读取当前页选区' };
  }
}

export async function queryActivePageTranslationStatus(): Promise<PageTranslateStatus | null> {
  if (!canUseRuntimeMessaging()) return null;
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'LALY_PAGE_TRANSLATE_STATUS',
    })) as PageTranslateStatus | undefined;
    return res && typeof res.active === 'boolean' ? res : null;
  } catch {
    return null;
  }
}

export async function consumePendingTranslateSelection(): Promise<string | null> {
  if (!canUseRuntimeMessaging()) return null;
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'LALY_CONSUME_PENDING_TRANSLATE_TEXT',
    })) as { text?: string } | undefined;
    return typeof res?.text === 'string' && res.text.trim() ? res.text.trim() : null;
  } catch {
    return null;
  }
}
