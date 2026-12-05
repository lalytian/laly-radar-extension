import { useAppStore } from '../../store/useAppStore';
import { extractTabHostname } from './activity';

export const LALY_TAB_MIME = 'application/x-laly-tab';
export const LALY_BOOKMARK_MIME = 'application/x-laly-bookmark';
export const LALY_MAIN_TAB_MIME = 'application/x-laly-main-tab';

export type TabDropSourceKind = 'open_tab' | 'stashed_item' | 'external_url';

export interface TabDropItem {
  url: string;
  title: string;
  tabId?: number;
  windowId?: number;
  groupId?: number;
  favIconUrl?: string;
  pinned?: boolean;
  source: TabDropSourceKind;
  stashGroupId?: string;
  stashItemId?: string;
}

export interface TabDropPayload {
  sourceKind: TabDropSourceKind;
  items: TabDropItem[];
}

export interface DragLikeEvent {
  dataTransfer?: {
    types?: readonly string[] | DOMStringList;
    getData?: (format: string) => string;
    setData?: (format: string, data: string) => void;
    effectAllowed?: string;
    dropEffect?: string;
  } | null;
}

export function setActiveInternalDrag(payload: TabDropPayload | null): void {
  useAppStore.getState().setActiveDragSession(payload);
}

export function getActiveInternalDrag(): TabDropPayload | null {
  return useAppStore.getState().activeDragSession;
}

export function clearActiveInternalDrag(): void {
  useAppStore.getState().clearActiveDragSession();
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** Allow strictly http: and https: URLs from drag payloads. */
export function sanitizeDropUrl(raw?: string | null): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || hasControlChars(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function normalizeDropUrlKey(url: string): string {
  try {
    const parsed = new URL(url);
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${cleanPath}${parsed.search}${parsed.hash}`;
  } catch {
    return url.trim();
  }
}

function sanitizeTabDropItem(raw: unknown, fallbackSource: TabDropSourceKind): TabDropItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const url = sanitizeDropUrl(typeof obj.url === 'string' ? obj.url : null);
  if (!url) return null;
  const title =
    String(obj.title ?? '').trim() || extractTabHostname(url) || url;
  const source: TabDropSourceKind =
    obj.source === 'open_tab' || obj.source === 'stashed_item' || obj.source === 'external_url'
      ? obj.source
      : fallbackSource;
  const favIconUrl = sanitizeDropUrl(typeof obj.favIconUrl === 'string' ? obj.favIconUrl : null);

  return {
    url,
    title,
    source,
    ...(typeof obj.tabId === 'number' && Number.isInteger(obj.tabId) && obj.tabId > 0
      ? { tabId: obj.tabId }
      : {}),
    ...(typeof obj.windowId === 'number' && Number.isInteger(obj.windowId)
      ? { windowId: obj.windowId }
      : {}),
    ...(typeof obj.groupId === 'number' && Number.isInteger(obj.groupId)
      ? { groupId: obj.groupId }
      : {}),
    ...(favIconUrl ? { favIconUrl } : {}),
    ...(typeof obj.pinned === 'boolean' ? { pinned: obj.pinned } : {}),
    ...(typeof obj.stashGroupId === 'string' && obj.stashGroupId.trim()
      ? { stashGroupId: obj.stashGroupId.trim() }
      : {}),
    ...(typeof obj.stashItemId === 'string' && obj.stashItemId.trim()
      ? { stashItemId: obj.stashItemId.trim() }
      : {}),
  };
}

function dedupeDropItems(items: TabDropItem[]): TabDropItem[] {
  const seen = new Set<string>();
  const out: TabDropItem[] = [];
  for (const item of items) {
    const key =
      typeof item.tabId === 'number'
        ? `tab:${item.tabId}`
        : `url:${normalizeDropUrlKey(item.url)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/** Serialize one or more internal tabs/stashed items onto a DragEvent. */
export function writeTabDragData(
  e: DragLikeEvent,
  items: TabDropItem[],
  sourceKind: TabDropSourceKind,
  options?: { plainTextOverride?: string }
): void {
  const clean = dedupeDropItems(
    items
      .map((item) => sanitizeTabDropItem({ ...item, source: sourceKind }, sourceKind))
      .filter((x): x is TabDropItem => x !== null)
  );
  if (clean.length === 0) return;

  const payload: TabDropPayload = { sourceKind, items: clean };
  setActiveInternalDrag(payload);

  const dt = e.dataTransfer;
  if (!dt) return;
  try {
    dt.effectAllowed = 'copyMove';
    dt.setData?.(LALY_TAB_MIME, JSON.stringify(payload));
    dt.setData?.('text/uri-list', clean.map((i) => i.url).join('\r\n'));
    dt.setData?.(
      'text/plain',
      options?.plainTextOverride ?? clean.map((i) => i.url).join('\n')
    );
  } catch {
    // Ignore restricted/synthetic DataTransfer errors
  }
}

function listTransferTypes(e: DragLikeEvent): string[] {
  const raw = e.dataTransfer?.types;
  if (!raw) return [];
  try {
    return Array.from(raw);
  } catch {
    return [];
  }
}

/** Check during dragover (without reading getData) whether this drag carries tabs or URLs. */
export function hasTabOrUrlDragTypes(e: DragLikeEvent): boolean {
  const types = listTransferTypes(e);
  if (types.includes(LALY_BOOKMARK_MIME) || types.includes(LALY_MAIN_TAB_MIME)) {
    return false;
  }
  if (useAppStore.getState().activeDragSession?.items.length) {
    return true;
  }
  return (
    types.includes(LALY_TAB_MIME) ||
    types.includes('text/uri-list') ||
    types.includes('text/html') ||
    types.includes('text/plain')
  );
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAnchorTitlesFromHtml(html: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!html) return map;
  const anchorRe = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRe.exec(html)) !== null) {
    const cleanUrl = sanitizeDropUrl(match[1]);
    if (!cleanUrl) continue;
    const label = stripHtmlTags(match[2] ?? '');
    if (label) {
      map.set(normalizeDropUrlKey(cleanUrl), label);
    }
  }
  return map;
}

/** Read dropped payload from active internal drag, LALY_TAB_MIME, or external Chrome URL drag. */
export function readTabDropPayload(e: DragLikeEvent): TabDropPayload | null {
  const activeDrag = useAppStore.getState().activeDragSession;
  if (activeDrag && activeDrag.items.length > 0) {
    return activeDrag;
  }
  const dt = e.dataTransfer;
  if (!dt || typeof dt.getData !== 'function') return null;

  let rawJson = '';
  try {
    rawJson = dt.getData(LALY_TAB_MIME) || '';
  } catch {
    rawJson = '';
  }
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        sourceKind?: TabDropSourceKind;
        items?: unknown[];
      };
      const kind: TabDropSourceKind =
        parsed.sourceKind === 'open_tab' || parsed.sourceKind === 'stashed_item'
          ? parsed.sourceKind
          : 'external_url';
      const items = dedupeDropItems(
        (Array.isArray(parsed.items) ? parsed.items : [])
          .map((row) => sanitizeTabDropItem(row, kind))
          .filter((x): x is TabDropItem => x !== null)
      );
      if (items.length > 0) return { sourceKind: kind, items };
    } catch {
      // Fall through to URL parsing
    }
  }

  let uriList = '';
  let html = '';
  let plain = '';
  try {
    uriList = dt.getData('text/uri-list') || '';
    html = dt.getData('text/html') || '';
    plain = dt.getData('text/plain') || '';
  } catch {
    // Ignore unavailable DataTransfer fields
  }

  const titleByUrl = extractAnchorTitlesFromHtml(html);
  const candidates: string[] = [];
  for (const line of uriList.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    candidates.push(trimmed);
  }
  if (candidates.length === 0) {
    for (const line of plain.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed) candidates.push(trimmed);
    }
  }

  const externalItems: TabDropItem[] = [];
  for (const rawUrl of candidates) {
    const cleanUrl = sanitizeDropUrl(rawUrl);
    if (!cleanUrl) continue;
    const key = normalizeDropUrlKey(cleanUrl);
    const title = titleByUrl.get(key) || extractTabHostname(cleanUrl) || cleanUrl;
    externalItems.push({
      url: cleanUrl,
      title,
      source: 'external_url',
    });
  }

  const deduped = dedupeDropItems(externalItems);
  if (deduped.length === 0) return null;
  return { sourceKind: 'external_url', items: deduped };
}

/** Enrich dropped external URLs with matching live tabs in the current window when tabs API is permitted. */
export async function resolveLiveTabsForDrop(items: TabDropItem[]): Promise<TabDropItem[]> {
  if (items.length === 0) return [];
  const needsLookup = items.some((i) => typeof i.tabId !== 'number');
  if (!needsLookup || typeof chrome === 'undefined' || typeof chrome.tabs?.query !== 'function') {
    return items;
  }

  let openTabs: chrome.tabs.Tab[] = [];
  try {
    openTabs = await chrome.tabs.query({ currentWindow: true });
  } catch {
    return items;
  }

  const byUrlKey = new Map<string, chrome.tabs.Tab>();
  for (const tab of openTabs) {
    if (typeof tab.id !== 'number' || tab.id <= 0) continue;
    const cleanUrl = sanitizeDropUrl(tab.url || tab.pendingUrl);
    if (!cleanUrl) continue;
    const key = normalizeDropUrlKey(cleanUrl);
    const existing = byUrlKey.get(key);
    if (!existing || (tab.active && !existing.active)) {
      byUrlKey.set(key, tab);
    }
  }

  return items.map((item) => {
    if (typeof item.tabId === 'number' && item.tabId > 0) {
      return item;
    }
    const matched = byUrlKey.get(normalizeDropUrlKey(item.url));
    if (!matched || typeof matched.id !== 'number') {
      return item;
    }
    const favIconUrl = sanitizeDropUrl(matched.favIconUrl) ?? item.favIconUrl;
    const title = String(matched.title ?? '').trim() || item.title;
    return {
      ...item,
      tabId: matched.id,
      windowId: matched.windowId ?? item.windowId,
      groupId: typeof matched.groupId === 'number' ? matched.groupId : item.groupId,
      title,
      ...(favIconUrl ? { favIconUrl } : {}),
      pinned: Boolean(matched.pinned),
    };
  });
}
