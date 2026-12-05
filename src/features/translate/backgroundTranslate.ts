/// <reference types="chrome" />
import { PENDING_PANEL_INTENT_KEY } from '../../lib/preferences';
import { pickToggleTargetLang } from './textUtils';
import { translateBatch } from './translateApi';
import type {
  PageTranslateMode,
  PageTranslateStatus,
  TranslateInputItem,
  TranslateSourceLang,
  TranslateTargetLang,
} from './types';

export const CONTEXT_MENU_TRANSLATE_SELECTION = 'laly-translate-selection';
export const CONTEXT_MENU_TRANSLATE_PAGE = 'laly-translate-page';
export const CONTEXT_MENU_TRANSLATE_PAGE_REPLACE = 'laly-translate-page-replace';
export const PENDING_TRANSLATE_TEXT_KEY = 'laly_pending_translate_text_v1';

const RESTRICTED_URL_RE = /^(?:chrome|chrome-extension|edge|about|view-source|devtools|brave):/i;
const CWS_HOST_RE = /^https:\/\/chromewebstore\.google\.com\b|^https:\/\/chrome\.google\.com\/webstore\b/i;

export function isRestrictedScriptUrl(url?: string): boolean {
  if (!url) return false;
  return RESTRICTED_URL_RE.test(url) || CWS_HOST_RE.test(url);
}

export function registerTranslateContextMenus(): void {
  try {
    if (typeof chrome === 'undefined' || !chrome.contextMenus?.create) return;
    const createAll = () => {
      const entries: chrome.contextMenus.CreateProperties[] = [
        {
          id: CONTEXT_MENU_TRANSLATE_SELECTION,
          title: 'Laly 翻译选中文本',
          contexts: ['selection'],
        },
        {
          id: CONTEXT_MENU_TRANSLATE_PAGE,
          title: 'Laly 双语翻译当前页面（开/关）',
          contexts: ['page'],
        },
        {
          id: CONTEXT_MENU_TRANSLATE_PAGE_REPLACE,
          title: 'Laly 整文替换当前页面（开/关）',
          contexts: ['page'],
        },
      ];
      for (const item of entries) {
        try {
          chrome.contextMenus.create(item, () => {
            void chrome.runtime?.lastError;
          });
        } catch {
          // Ignore duplicate creation errors
        }
      }
    };
    if (typeof chrome.contextMenus.removeAll === 'function') {
      chrome.contextMenus.removeAll(createAll);
    } else {
      createAll();
    }
  } catch {
    // Ignore when contextMenus API is unavailable
  }
}

async function ensurePageScriptInjected(
  tabId: number
): Promise<{ ok: boolean; errorCode?: PageTranslateStatus['errorCode']; errorMessage?: string }> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
    return {
      ok: false,
      errorCode: 'PERMISSION_REQUIRED',
      errorMessage: '当前环境不支持 scripting 注入，请更新 Chrome 版本',
    };
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['page-translate.js'],
    });
    return { ok: true };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    if (/chrome:\/\/|extensions gallery|cannot access|restricted/i.test(raw)) {
      return {
        ok: false,
        errorCode: 'RESTRICTED_PAGE',
        errorMessage: '当前浏览器内置页面不支持整页翻译，请使用侧边栏快捷翻译',
      };
    }
    return {
      ok: false,
      errorCode: 'PERMISSION_REQUIRED',
      errorMessage: '请点击右上角 Laly 图标或在网页右键选择「Laly 双语翻译当前页面」激活当前页授权',
    };
  }
}

export async function toggleTabPageTranslation(
  tabId: number,
  tabUrl?: string,
  tgt: TranslateTargetLang = 'zh-CN',
  mode: PageTranslateMode = 'bilingual'
): Promise<PageTranslateStatus> {
  if (isRestrictedScriptUrl(tabUrl)) {
    return {
      active: false,
      mode,
      tgt,
      translatedCount: 0,
      pendingCount: 0,
      pausedUntil: null,
      errorCode: 'RESTRICTED_PAGE',
      errorMessage: '当前浏览器内置页面不支持整页翻译，请使用侧边栏快捷翻译',
    };
  }

  const injected = await ensurePageScriptInjected(tabId);
  if (!injected.ok) {
    return {
      active: false,
      mode,
      tgt,
      translatedCount: 0,
      pendingCount: 0,
      pausedUntil: null,
      errorCode: injected.errorCode,
      errorMessage: injected.errorMessage,
    };
  }

  try {
    const res = (await chrome.tabs.sendMessage(tabId, {
      type: 'LALY_PAGE_CTRL_TOGGLE',
      tgt,
      mode,
    })) as PageTranslateStatus | undefined;
    if (res && typeof res.active === 'boolean') return res;
  } catch {
    // Fall through
  }

  return {
    active: false,
    mode,
    tgt,
    translatedCount: 0,
    pendingCount: 0,
    pausedUntil: null,
    errorCode: 'NETWORK',
    errorMessage: '无法与当前页面通信，请刷新页面后重试',
  };
}

export async function queryTabPageTranslationStatus(tabId: number): Promise<PageTranslateStatus> {
  try {
    const res = (await chrome.tabs.sendMessage(tabId, {
      type: 'LALY_PAGE_CTRL_STATUS',
    })) as PageTranslateStatus | undefined;
    if (res && typeof res.active === 'boolean') return res;
  } catch {
    // Not injected yet
  }
  return {
    active: false,
    mode: 'bilingual',
    tgt: 'zh-CN',
    translatedCount: 0,
    pendingCount: 0,
    pausedUntil: null,
  };
}

async function resolveActiveTab(): Promise<chrome.tabs.Tab | null> {
  try {
    const tabs =
      (await chrome.tabs?.query?.({
        active: true,
        lastFocusedWindow: true,
      })) ?? [];
    return tabs[0] ?? null;
  } catch {
    return null;
  }
}

export async function handleTranslateContextMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab
): Promise<void> {
  if (info.menuItemId === CONTEXT_MENU_TRANSLATE_PAGE) {
    if (typeof tab?.id === 'number') {
      await toggleTabPageTranslation(tab.id, tab.url, 'zh-CN', 'bilingual');
    }
    return;
  }

  if (info.menuItemId === CONTEXT_MENU_TRANSLATE_PAGE_REPLACE) {
    if (typeof tab?.id === 'number') {
      await toggleTabPageTranslation(tab.id, tab.url, 'zh-CN', 'replace');
    }
    return;
  }

  if (info.menuItemId === CONTEXT_MENU_TRANSLATE_SELECTION) {
    const selectedText = String(info.selectionText ?? '').trim();
    if (!selectedText) return;
    const tgt = pickToggleTargetLang(selectedText);

    if (typeof tab?.id === 'number' && !isRestrictedScriptUrl(tab.url)) {
      const injected = await ensurePageScriptInjected(tab.id);
      if (injected.ok) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            type: 'LALY_PAGE_CTRL_SELECTION',
            text: selectedText,
            tgt: tgt === 'en' ? 'en' : 'zh-CN',
          });
          return;
        } catch {
          // Fall back to sidepanel
        }
      }
    }

    await chrome.storage?.local
      ?.set?.({
        [PENDING_TRANSLATE_TEXT_KEY]: { text: selectedText, ts: Date.now() },
        [PENDING_PANEL_INTENT_KEY]: {
          source: 'context_menu_translate',
          targetSection: 'translate',
          ts: Date.now(),
        },
      })
      .catch(() => {});
    if (typeof tab?.windowId === 'number' && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
    }
  }
}

export function handleTranslateRuntimeMessage(
  msg: Record<string, unknown>,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (res?: unknown) => void
): boolean {
  if (msg.type === 'LALY_TRANSLATE_BATCH') {
    const src = (typeof msg.src === 'string' ? msg.src : 'auto') as TranslateSourceLang;
    const tgt = (typeof msg.tgt === 'string' ? msg.tgt : 'zh-CN') as TranslateTargetLang;
    const rawItems = Array.isArray(msg.items) ? msg.items : [];
    const items: TranslateInputItem[] = rawItems
      .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
      .map((it) => ({ id: String(it.id ?? ''), text: String(it.text ?? '') }))
      .filter((it) => it.id && it.text);

    translateBatch({ src, tgt, items, bypassCache: Boolean(msg.bypassCache) })
      .then((res) => sendResponse(res))
      .catch(() =>
        sendResponse({
          ok: false,
          src,
          tgt,
          items: [],
          errorCode: 'NETWORK',
          errorMessage: '翻译服务请求异常，请稍后重试',
        })
      );
    return true;
  }

  if (msg.type === 'LALY_PAGE_TRANSLATE_TOGGLE') {
    const tgt = (typeof msg.tgt === 'string' ? msg.tgt : 'zh-CN') as TranslateTargetLang;
    const mode = (typeof msg.mode === 'string' ? msg.mode : 'bilingual') as PageTranslateMode;
    (async () => {
      const tab = await resolveActiveTab();
      if (typeof tab?.id !== 'number') {
        sendResponse({
          active: false,
          mode,
          tgt,
          translatedCount: 0,
          pendingCount: 0,
          pausedUntil: null,
          errorCode: 'RESTRICTED_PAGE',
          errorMessage: '未找到可翻译的活动标签页',
        });
        return;
      }
      sendResponse(await toggleTabPageTranslation(tab.id, tab.url, tgt, mode));
    })();
    return true;
  }

  if (msg.type === 'LALY_PAGE_TRANSLATE_STATUS') {
    (async () => {
      const tab = await resolveActiveTab();
      if (typeof tab?.id !== 'number') {
        sendResponse({
          active: false,
          mode: 'bilingual',
          tgt: 'zh-CN',
          translatedCount: 0,
          pendingCount: 0,
          pausedUntil: null,
        });
        return;
      }
      sendResponse(await queryTabPageTranslationStatus(tab.id));
    })();
    return true;
  }

  if (msg.type === 'LALY_PAGE_GET_SELECTION') {
    (async () => {
      const tab = await resolveActiveTab();
      if (typeof tab?.id !== 'number' || isRestrictedScriptUrl(tab.url)) {
        sendResponse({ ok: false, text: '', errorMessage: '当前页面不支持读取选中文本，请直接粘贴翻译' });
        return;
      }
      const injected = await ensurePageScriptInjected(tab.id);
      if (!injected.ok) {
        sendResponse({ ok: false, text: '', errorMessage: injected.errorMessage });
        return;
      }
      try {
        const res = (await chrome.tabs.sendMessage(tab.id, {
          type: 'LALY_PAGE_CTRL_GET_SELECTION',
        })) as { text?: string } | undefined;
        const text = String(res?.text ?? '').trim();
        sendResponse({
          ok: Boolean(text),
          text,
          errorMessage: text ? undefined : '当前网页未检测到选中文本，请先划选一段文字',
        });
      } catch {
        sendResponse({ ok: false, text: '', errorMessage: '读取网页选中文本失败，请刷新页面后重试' });
      }
    })();
    return true;
  }

  if (msg.type === 'LALY_CONSUME_PENDING_TRANSLATE_TEXT') {
    (async () => {
      try {
        const stored = await chrome.storage.local.get([PENDING_TRANSLATE_TEXT_KEY]);
        const entry = stored[PENDING_TRANSLATE_TEXT_KEY] as { text?: string; ts?: number } | undefined;
        await chrome.storage.local.remove(PENDING_TRANSLATE_TEXT_KEY);
        const fresh = entry?.text && (!entry.ts || Date.now() - entry.ts < 60_000);
        sendResponse({ text: fresh ? entry.text : '' });
      } catch {
        sendResponse({ text: '' });
      }
    })();
    return true;
  }

  return false;
}
