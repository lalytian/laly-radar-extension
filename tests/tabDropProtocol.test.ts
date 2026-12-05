import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LALY_BOOKMARK_MIME,
  LALY_MAIN_TAB_MIME,
  LALY_TAB_MIME,
  clearActiveInternalDrag,
  getActiveInternalDrag,
  hasTabOrUrlDragTypes,
  readTabDropPayload,
  resolveLiveTabsForDrop,
  sanitizeDropUrl,
  writeTabDragData,
  type DragLikeEvent,
} from '../src/features/browser-tools/tabDropProtocol';

function createDragEventMock(initial: Record<string, string> = {}): DragLikeEvent & {
  store: Map<string, string>;
} {
  const store = new Map<string, string>(Object.entries(initial));
  const dataTransfer = {
    get types() {
      return Array.from(store.keys());
    },
    setData(format: string, data: string) {
      store.set(format, data);
    },
    getData(format: string) {
      return store.get(format) ?? '';
    },
    effectAllowed: 'none',
    dropEffect: 'none',
  };
  return { store, dataTransfer };
}

describe('browser-tools/tabDropProtocol', () => {
  afterEach(() => {
    clearActiveInternalDrag();
    vi.unstubAllGlobals();
  });

  it('sanitizes drop URLs strictly to http/https and rejects unsafe schemes or control chars', () => {
    expect(sanitizeDropUrl('https://github.com/trending')).toBe('https://github.com/trending');
    expect(sanitizeDropUrl('  http://localhost:3000/test  ')).toBe('http://localhost:3000/test');
    expect(sanitizeDropUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeDropUrl('chrome://settings')).toBeNull();
    expect(sanitizeDropUrl('file:///etc/passwd')).toBeNull();
    expect(sanitizeDropUrl('https://example.com/\nbad')).toBeNull();
    expect(sanitizeDropUrl('not a url')).toBeNull();
  });

  it('serializes and restores internal single and multi-select drag payloads with deduping and override', () => {
    const ev = createDragEventMock();
    writeTabDragData(
      ev,
      [
        { url: 'https://a.example.com/', title: 'Tab A', tabId: 11, source: 'open_tab' },
        { url: 'https://a.example.com/', title: 'Dup A', tabId: 11, source: 'open_tab' },
        { url: 'https://b.example.com/docs', title: 'Tab B', tabId: 12, source: 'open_tab' },
        { url: 'chrome://extensions', title: 'Filtered', tabId: 13, source: 'open_tab' },
      ],
      'open_tab',
      { plainTextOverride: '11' }
    );

    expect(ev.store.get('text/plain')).toBe('11');
    expect(ev.store.get(LALY_TAB_MIME)).toBeTruthy();
    expect(getActiveInternalDrag()?.items.map((i) => i.tabId)).toEqual([11, 12]);

    // Simulated drop after activeInternalDrag cleared (reads from LALY_TAB_MIME)
    clearActiveInternalDrag();
    const restored = readTabDropPayload(ev);
    expect(restored?.sourceKind).toBe('open_tab');
    expect(restored?.items.map((i) => i.url)).toEqual([
      'https://a.example.com/',
      'https://b.example.com/docs',
    ]);
  });

  it('gates dragover detection safely for internal bookmark/main-tab drags vs external URLs', () => {
    expect(hasTabOrUrlDragTypes(createDragEventMock({ [LALY_BOOKMARK_MIME]: '101' }))).toBe(false);
    expect(hasTabOrUrlDragTypes(createDragEventMock({ [LALY_MAIN_TAB_MIME]: 'bookmarks' }))).toBe(false);
    expect(
      hasTabOrUrlDragTypes(
        createDragEventMock({ [LALY_BOOKMARK_MIME]: '101', 'text/uri-list': 'https://example.com/' })
      )
    ).toBe(false);

    expect(hasTabOrUrlDragTypes(createDragEventMock({ 'text/uri-list': '' }))).toBe(true);
    expect(hasTabOrUrlDragTypes(createDragEventMock({ [LALY_TAB_MIME]: '' }))).toBe(true);
    expect(hasTabOrUrlDragTypes(createDragEventMock({ 'text/plain': '' }))).toBe(true);
  });

  it('parses external Chrome text/uri-list + HTML anchor titles + comments and plain text fallback', () => {
    const extEvent = createDragEventMock({
      'text/uri-list': '# comment line\r\nhttps://example.com/guide\r\njavascript:void(0)',
      'text/html': '<a href="https://example.com/guide/">Guide Docs</a>',
    });
    const parsed = readTabDropPayload(extEvent);
    expect(parsed?.sourceKind).toBe('external_url');
    expect(parsed?.items).toEqual([
      { url: 'https://example.com/guide', title: 'Guide Docs', source: 'external_url' },
    ]);

    const plainOnly = createDragEventMock({ 'text/plain': 'https://plain.example.com/x\nnot-url' });
    expect(readTabDropPayload(plainOnly)?.items).toEqual([
      { url: 'https://plain.example.com/x', title: 'plain.example.com', source: 'external_url' },
    ]);
  });

  it('resolves live browser tabs by normalized URL (preferring active tab) and no-ops without tabs API', async () => {
    const rawItems = [{ url: 'https://Example.COM/docs/', title: 'Dropped', source: 'external_url' as const }];
    expect(await resolveLiveTabsForDrop(rawItems)).toEqual(rawItems);

    vi.stubGlobal('chrome', {
      tabs: {
        query: vi.fn(async () => [
          { id: 21, windowId: 1, groupId: -1, active: false, url: 'https://example.com/docs', title: 'Inactive' },
          { id: 22, windowId: 1, groupId: 7, active: true, pinned: true, url: 'https://example.com/docs/', title: 'Active Docs' },
        ]),
      },
    });

    const resolved = await resolveLiveTabsForDrop(rawItems);
    expect(resolved).toEqual([
      {
        url: 'https://Example.COM/docs/',
        title: 'Active Docs',
        tabId: 22,
        windowId: 1,
        groupId: 7,
        pinned: true,
        source: 'external_url',
      },
    ]);
  });
});
