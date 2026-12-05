/// <reference types="chrome" />
// MV3 on-demand injected script for L2 immersive bilingual / full-page replace / snippet quick-translate.
// Keep zero exports and import ONLY local pageTranslate* modules so Vite/Rollup emits a classic script.

import {
  VIEWPORT_ITEM_MAX_CHARS,
  collectTranslatableBlocks,
  ensurePageTranslateStyles,
  extractElementText,
  findNearestTranslatableBlock,
  insertBilingualTranslation,
  normalizeDomText,
  removeAllBilingualTranslations,
  removePageTranslateStyles,
  setPageTranslateModeAttr,
  shouldSkipDomText,
} from './pageTranslateDom';
import {
  attachSnippetListeners,
  removePageStatusPill,
  removeSelectionPopover,
  removeSelectionQuickTrigger,
  showSelectionPopover,
  updatePageStatusPill,
} from './pageTranslatePopover';
import { ViewportTranslateQueue, type QueueTranslateResponse } from './pageTranslateQueue';

type LocalPageMode = 'bilingual' | 'replace' | 'snippet';

interface PageTranslateStatusPayload {
  active: boolean;
  mode: LocalPageMode;
  tgt: 'zh-CN' | 'en' | 'ja' | 'ko';
  translatedCount: number;
  pendingCount: number;
  pausedUntil: number | null;
  errorCode?: string;
  errorMessage?: string;
}

(function () {
  const win = window as unknown as { __LALY_BI_TRANSLATE_INIT__?: boolean };
  if (win.__LALY_BI_TRANSLATE_INIT__) return;
  win.__LALY_BI_TRANSLATE_INIT__ = true;

  let active = false;
  let currentMode: LocalPageMode = 'bilingual';
  let currentTgt: 'zh-CN' | 'en' | 'ja' | 'ko' = 'zh-CN';
  let originalDocTitle: string | null = null;
  let mutationTimer: ReturnType<typeof setTimeout> | null = null;
  let intersectionObserver: IntersectionObserver | null = null;
  let mutationObserver: MutationObserver | null = null;
  let observedElements = new WeakSet<Element>();
  let queuedElements = new WeakSet<Element>();
  let clearHoverHighlight: (() => void) | null = null;

  function sendTranslateBatch(
    tgt: string,
    items: Array<{ id: string; text: string }>
  ): Promise<QueueTranslateResponse> {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          { type: 'LALY_TRANSLATE_BATCH', src: 'auto', tgt, items },
          (res: QueueTranslateResponse | undefined) => {
            if (chrome.runtime.lastError || !res) {
              resolve({ ok: false, errorCode: 'NETWORK', errorMessage: '后台翻译服务未响应' });
              return;
            }
            resolve(res);
          }
        );
      } catch {
        resolve({ ok: false, errorCode: 'NETWORK', errorMessage: '后台翻译服务未响应' });
      }
    });
  }

  const queue = new ViewportTranslateQueue({
    sendBatch: sendTranslateBatch,
    applyTranslation: (el, translatedText) => Boolean(insertBilingualTranslation(el, translatedText)),
    onStateChange: () => refreshPill(),
  });

  function getStatus(): PageTranslateStatusPayload {
    const snap = queue.getSnapshot();
    return {
      active,
      mode: currentMode,
      tgt: currentTgt,
      translatedCount: snap.translatedCount,
      pendingCount: snap.pendingCount,
      pausedUntil: snap.pausedUntil,
      errorCode: snap.errorCode,
      errorMessage: snap.errorMessage,
    };
  }

  function switchDisplayMode(nextMode: 'bilingual' | 'replace'): PageTranslateStatusPayload {
    clearHoverHighlight?.();
    if (!active) return startPageTranslation(currentTgt, nextMode);
    if (currentMode === 'snippet') {
      currentMode = nextMode;
      setPageTranslateModeAttr(document, nextMode);
      beginFullPageObserve();
      refreshPill();
      return getStatus();
    }
    currentMode = nextMode;
    setPageTranslateModeAttr(document, nextMode);
    refreshPill();
    return getStatus();
  }

  function refreshPill(): void {
    if (!active) return;
    const snap = queue.getSnapshot();
    const modeLabel =
      currentMode === 'replace' ? '整文替换' : currentMode === 'snippet' ? '小段点译(点击段落/划词)' : '双语对照';
    const base = { mode: currentMode, onSwitchMode: switchDisplayMode, onStop: stopPageTranslation };

    if (snap.errorCode === 'AUTH_REQUIRED') {
      updatePageStatusPill(document, { ...base, text: snap.errorMessage || '登录 Laly 账号免费开启翻译', isError: true });
      return;
    }
    if (snap.pausedUntil && snap.pausedUntil > Date.now()) {
      const sec = Math.max(1, Math.ceil((snap.pausedUntil - Date.now()) / 1000));
      updatePageStatusPill(document, { ...base, text: `翻译限流中，${sec}s 后继续（已译 ${snap.translatedCount} 段）`, isError: true });
      return;
    }
    const suffix = snap.pendingCount > 0 || snap.inFlight ? ' · 翻译中…' : '';
    const countText = currentMode === 'snippet' && snap.translatedCount === 0 ? '' : ` · 已译 ${snap.translatedCount} 段`;
    updatePageStatusPill(document, { ...base, text: `Laly ${modeLabel}${countText}${suffix}` });
  }

  function scanAndObserve(root: ParentNode): void {
    if (!active || !intersectionObserver) return;
    const blocks = collectTranslatableBlocks(root, currentTgt);
    for (const el of blocks) {
      if (observedElements.has(el)) continue;
      observedElements.add(el);
      intersectionObserver.observe(el);
    }
  }

  function beginFullPageObserve(): void {
    intersectionObserver?.disconnect();
    mutationObserver?.disconnect();
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (!active) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => (a.boundingClientRect?.top ?? 0) - (b.boundingClientRect?.top ?? 0));
        for (const entry of visible) {
          intersectionObserver?.unobserve(entry.target);
          if (queuedElements.has(entry.target) || !entry.target.isConnected) continue;
          const text = extractElementText(entry.target);
          if (shouldSkipDomText(text, currentTgt)) continue;
          queuedElements.add(entry.target);
          queue.enqueue(entry.target, text);
        }
      },
      { root: null, rootMargin: '0px 0px 100% 0px', threshold: 0.01 }
    );
    if (document.body) {
      scanAndObserve(document.body);
      mutationObserver = new MutationObserver(() => {
        if (!active || mutationTimer !== null) return;
        mutationTimer = setTimeout(() => {
          mutationTimer = null;
          if (active && document.body) scanAndObserve(document.body);
        }, 500);
      });
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }
    void translateDocumentTitle(currentTgt);
  }

  async function translateDocumentTitle(tgt: string): Promise<void> {
    const rawTitle = normalizeDomText(document.title || '');
    if (!rawTitle || shouldSkipDomText(rawTitle, tgt)) return;
    if (originalDocTitle === null) originalDocTitle = document.title;
    const cached = queue.getCached(tgt, rawTitle);
    if (cached) {
      if (active) document.title = cached.text;
      return;
    }
    const res = await sendTranslateBatch(tgt, [{ id: 'doc-title', text: rawTitle.slice(0, 300) }]);
    const translated = res.ok ? res.items?.[0]?.text : '';
    if (active && translated) {
      queue.setCached(tgt, rawTitle, translated, res.items?.[0]?.engine || 'laly');
      document.title = translated;
    }
  }

  function bindSnippetListeners(): void {
    if (clearHoverHighlight) return;
    clearHoverHighlight = attachSnippetListeners(document, {
      isActive: () => active,
      isSnippetMode: () => currentMode === 'snippet',
      getTargetLang: () => currentTgt,
      findBlock: findNearestTranslatableBlock,
      extractText: extractElementText,
      shouldSkip: shouldSkipDomText,
      normalizeText: normalizeDomText,
      maxSelectionChars: VIEWPORT_ITEM_MAX_CHARS,
      onEnqueueBlock: (el, text) => {
        queuedElements.add(el);
        queue.enqueue(el, text);
      },
      onUnqueueBlock: (el) => queuedElements.delete(el),
      onTranslateSelection: (text, tgt, anchorEl) => void handleSelectionTranslate(text, tgt, anchorEl),
    });
  }

  function startPageTranslation(
    tgt: 'zh-CN' | 'en' | 'ja' | 'ko' = 'zh-CN',
    mode: LocalPageMode = 'bilingual'
  ): PageTranslateStatusPayload {
    if (active && currentTgt !== tgt) {
      stopPageTranslation();
    }
    if (active) {
      if (currentMode !== mode) {
        if (mode === 'snippet') {
          currentMode = 'snippet';
          setPageTranslateModeAttr(document, 'bilingual');
          intersectionObserver?.disconnect();
          mutationObserver?.disconnect();
        } else {
          return switchDisplayMode(mode);
        }
      }
      refreshPill();
      return getStatus();
    }

    active = true;
    currentTgt = tgt;
    currentMode = mode;
    observedElements = new WeakSet<Element>();
    queuedElements = new WeakSet<Element>();
    queue.start(tgt);
    ensurePageTranslateStyles(document);
    setPageTranslateModeAttr(document, mode === 'snippet' ? 'bilingual' : mode);
    bindSnippetListeners();

    if (mode !== 'snippet') {
      beginFullPageObserve();
    }

    refreshPill();
    return getStatus();
  }

  function stopPageTranslation(): PageTranslateStatusPayload {
    active = false;
    clearHoverHighlight?.();
    queue.stop();
    if (mutationTimer !== null) {
      clearTimeout(mutationTimer);
      mutationTimer = null;
    }
    intersectionObserver?.disconnect();
    intersectionObserver = null;
    mutationObserver?.disconnect();
    mutationObserver = null;

    if (originalDocTitle !== null) {
      document.title = originalDocTitle;
      originalDocTitle = null;
    }
    removeAllBilingualTranslations(document);
    removePageStatusPill(document);
    removeSelectionQuickTrigger(document);
    setPageTranslateModeAttr(document, null);
    if (!document.getElementById('laly-bi-trans-popover')) {
      removePageTranslateStyles(document);
    }
    return getStatus();
  }

  async function handleSelectionTranslate(
    rawText: string,
    tgt: 'zh-CN' | 'en',
    anchorEl?: Element | null
  ): Promise<void> {
    const clean = normalizeDomText(rawText || window.getSelection?.()?.toString() || '');
    if (!clean) return;
    const blockEl = anchorEl ? findNearestTranslatableBlock(anchorEl, tgt) : null;

    const renderResult = (translated: string, engine?: string, cached?: boolean) => {
      showSelectionPopover(document, {
        sourceText: clean,
        translatedText: translated,
        tgt,
        engine,
        cached,
        onSwitchTarget: (nextTgt) => void handleSelectionTranslate(clean, nextTgt, anchorEl),
        onApplyInline: blockEl
          ? () => {
              ensurePageTranslateStyles(document);
              if (!active) setPageTranslateModeAttr(document, 'bilingual');
              insertBilingualTranslation(blockEl, translated);
              removeSelectionPopover(document);
            }
          : undefined,
      });
    };

    const cached = queue.getCached(tgt, clean);
    if (cached) {
      renderResult(cached.text, cached.engine, true);
      return;
    }

    showSelectionPopover(document, {
      sourceText: clean,
      loading: true,
      tgt,
      onSwitchTarget: (nextTgt) => void handleSelectionTranslate(clean, nextTgt, anchorEl),
    });

    const res = await sendTranslateBatch(tgt, [{ id: 'sel1', text: clean.slice(0, VIEWPORT_ITEM_MAX_CHARS) }]);
    if (!res.ok || !res.items?.[0]) {
      showSelectionPopover(document, {
        sourceText: clean, errorMessage: res.errorMessage || '翻译失败，请稍后重试', tgt,
        onSwitchTarget: (nextTgt) => void handleSelectionTranslate(clean, nextTgt, anchorEl),
      });
      return;
    }

    const item = res.items[0];
    queue.setCached(tgt, clean, item.text, item.engine || 'laly');
    renderResult(item.text, item.engine, item.cached);
  }

  chrome.runtime.onMessage.addListener((msg: Record<string, unknown>, _sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string') return false;
    switch (msg.type) {
      case 'LALY_PAGE_CTRL_TOGGLE': {
        const tgt = (msg.tgt as 'zh-CN' | 'en' | 'ja' | 'ko') || 'zh-CN';
        const mode = (msg.mode as LocalPageMode) || 'bilingual';
        sendResponse(active && currentTgt === tgt && currentMode === mode ? stopPageTranslation() : startPageTranslation(tgt, mode));
        return false;
      }
      case 'LALY_PAGE_CTRL_SET_MODE':
        sendResponse(switchDisplayMode((msg.mode as 'bilingual' | 'replace') || 'bilingual'));
        return false;
      case 'LALY_PAGE_CTRL_STOP':
        sendResponse(stopPageTranslation());
        return false;
      case 'LALY_PAGE_CTRL_STATUS':
        sendResponse(getStatus());
        return false;
      case 'LALY_PAGE_CTRL_SELECTION': {
        void handleSelectionTranslate(typeof msg.text === 'string' ? msg.text : '', msg.tgt === 'en' ? 'en' : 'zh-CN');
        sendResponse({ ok: true });
        return false;
      }
      case 'LALY_PAGE_CTRL_GET_SELECTION':
        sendResponse({ text: normalizeDomText(window.getSelection?.()?.toString() || '') });
        return false;
      default:
        return false;
    }
  });
})();
