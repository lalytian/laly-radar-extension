import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, GripVertical, Layers } from 'lucide-react';
import { extractHostname } from '../../lib/vendorIcons';
import type { Lang } from '../../types/radar';
import {
  hasTabsPermission,
  isRestrictedTabUrl,
  requestBrowserToolsPermissions,
  subscribeBrowserToolsPermissionChanges,
} from '../browser-tools';
import {
  clearActiveInternalDrag,
  sanitizeDropUrl,
  writeTabDragData,
  type TabDropItem,
} from '../browser-tools/tabDropProtocol';
import type { BookmarksCopy } from './bookmarksCopy';

interface DrawerTabEntry {
  id: number;
  windowId?: number;
  groupId?: number;
  title: string;
  url: string;
  favIconUrl?: string;
  pinned?: boolean;
}

export interface BookmarkOpenTabsDrawerProps {
  lang: Lang;
  copy: BookmarksCopy;
  isActive?: boolean;
}

export const BookmarkOpenTabsDrawer: React.FC<BookmarkOpenTabsDrawerProps> = ({ copy, isActive = true }) => {
  const [expanded, setExpanded] = useState(false);
  const [hasPerm, setHasPerm] = useState<boolean | null>(null);
  const [grantBusy, setGrantBusy] = useState(false);
  const [tabs, setTabs] = useState<DrawerTabEntry[]>([]);

  const loadTabs = useCallback(async () => {
    const granted = await hasTabsPermission();
    setHasPerm(granted);
    if (!granted || typeof chrome === 'undefined' || typeof chrome.tabs?.query !== 'function') {
      setTabs([]);
      return;
    }
    try {
      const raw = await chrome.tabs.query({ currentWindow: true });
      const entries: DrawerTabEntry[] = [];
      for (const tab of raw) {
        if (typeof tab.id !== 'number' || tab.id <= 0) continue;
        const cleanUrl = sanitizeDropUrl(tab.url || tab.pendingUrl);
        if (!cleanUrl || isRestrictedTabUrl(cleanUrl)) continue;
        entries.push({
          id: tab.id,
          windowId: tab.windowId,
          groupId: typeof tab.groupId === 'number' ? tab.groupId : undefined,
          title: String(tab.title ?? '').trim() || extractHostname(cleanUrl) || cleanUrl,
          url: cleanUrl,
          favIconUrl: sanitizeDropUrl(tab.favIconUrl) ?? undefined,
          pinned: Boolean(tab.pinned),
        });
      }
      setTabs(entries);
    } catch {
      setTabs([]);
    }
  }, []);

  useEffect(() => {
    if (!expanded || !isActive) return;
    void loadTabs();
    const unsubPerm = subscribeBrowserToolsPermissionChanges(() => {
      void loadTabs();
    });
    const refresh = () => void loadTabs();
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.onCreated?.addListener(refresh);
      chrome.tabs.onRemoved?.addListener(refresh);
      chrome.tabs.onUpdated?.addListener(refresh);
    }
    return () => {
      unsubPerm();
      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.onCreated?.removeListener(refresh);
        chrome.tabs.onRemoved?.removeListener(refresh);
        chrome.tabs.onUpdated?.removeListener(refresh);
      }
    };
  }, [expanded, isActive, loadTabs]);

  const handleGrant = async () => {
    setGrantBusy(true);
    try {
      await requestBrowserToolsPermissions();
      await loadTabs();
    } finally {
      setGrantBusy(false);
    }
  };

  return (
    <div
      className="mx-2.5 mt-2 shrink-0 rounded-xl border overflow-hidden"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <button
        type="button"
        data-testid="bookmarks-open-tabs-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-semibold cursor-pointer hover:bg-[var(--soft)] transition-colors"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {expanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
          <Layers className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="truncate">{copy.openTabsDrawerTitle}</span>
        </span>
        {expanded && hasPerm && (
          <span
            className="shrink-0 rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            {tabs.length}
          </span>
        )}
      </button>

      {expanded && (
        <div className="border-t px-2 py-2 space-y-1.5" style={{ borderColor: 'var(--line)' }}>
          {hasPerm === false ? (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="min-w-0 flex-1" style={{ color: 'var(--muted)' }}>
                {copy.openTabsNeedPermHint}
              </span>
              <button
                type="button"
                data-testid="bookmarks-open-tabs-grant"
                disabled={grantBusy}
                onClick={() => void handleGrant()}
                className="shrink-0 rounded-md border px-2 py-1 text-[10.5px] font-semibold cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
                style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--accent)' }}
              >
                {copy.openTabsGrantBtn}
              </button>
            </div>
          ) : tabs.length === 0 ? (
            <p className="text-[11px] text-center py-1" style={{ color: 'var(--muted)' }}>
              {copy.openTabsEmpty}
            </p>
          ) : (
            <>
              <div className="max-h-32 overflow-y-auto radar-scroll space-y-1">
                {tabs.map((tab) => {
                  const dragItem: TabDropItem = {
                    url: tab.url,
                    title: tab.title,
                    tabId: tab.id,
                    windowId: tab.windowId,
                    groupId: tab.groupId,
                    favIconUrl: tab.favIconUrl,
                    pinned: tab.pinned,
                    source: 'open_tab',
                  };
                  return (
                    <div
                      key={tab.id}
                      data-testid={`bookmarks-open-tab-${tab.id}`}
                      draggable
                      onDragStart={(e) => {
                        writeTabDragData(e, [dragItem], 'open_tab');
                      }}
                      onDragEnd={() => {
                        clearActiveInternalDrag();
                      }}
                      title={`${tab.title}\n${tab.url}`}
                      className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] cursor-grab hover:border-[var(--accent)] hover:bg-[var(--soft)]"
                      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
                    >
                      <GripVertical className="h-3 w-3 shrink-0 opacity-60" style={{ color: 'var(--muted)' }} />
                      <span className="min-w-0 flex-1 truncate font-medium">{tab.title}</span>
                      <span className="max-w-[96px] shrink-0 truncate text-[10px]" style={{ color: 'var(--muted)' }}>
                        {extractHostname(tab.url)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                {copy.openTabsDragHint}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
