import React, { useEffect, useMemo } from 'react';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import {
  KEEP_ALIVE_TAB_IDS,
  isKeepAliveTab,
} from '../store/workspaceSlice';
import type { KeepAliveTabId } from '../store/types';
import { useAppStore } from '../store/useAppStore';
import type { Lang, MainTabId } from '../types/radar';

const BookmarksView = lazyWithRetry(() =>
  import('../features/browser-bookmarks/BookmarksView').then((m) => ({ default: m.BookmarksView }))
);
const TabStashView = lazyWithRetry(() =>
  import('../features/tab-stash/TabStashView').then((m) => ({ default: m.TabStashView }))
);
const TabFreezerView = lazyWithRetry(() =>
  import('../features/tab-freezer/TabFreezerView').then((m) => ({ default: m.TabFreezerView }))
);
const NotesView = lazyWithRetry(() =>
  import('../components/NotesView').then((m) => ({ default: m.NotesView }))
);

export interface VisitedKeepAliveHostProps {
  lang: Lang;
  activeTab: MainTabId;
  enabledTabs: MainTabId[];
  hiddenAll: boolean;
  favoritedUrlSet: Set<string>;
  onToggleUrlFavorite: (item: { title: string; url: string; sourceTab: 'bookmarks' }) => void;
  onEnsureUrlFavorite: (item: {
    title: string;
    url: string;
    sourceTab: 'tab-stash' | 'tab-freezer';
  }) => void;
}

export const VisitedKeepAliveHost: React.FC<VisitedKeepAliveHostProps> = ({
  lang,
  activeTab,
  enabledTabs,
  hiddenAll,
  favoritedUrlSet,
  onToggleUrlFavorite,
  onEnsureUrlFavorite,
}) => {
  const visitedTabs = useAppStore((s) => s.visitedKeepAliveTabs);

  useEffect(() => {
    if (!hiddenAll && isKeepAliveTab(activeTab)) {
      useAppStore.getState().markKeepAliveTabVisited(activeTab);
    }
  }, [activeTab, hiddenAll]);

  const mountedTabs = useMemo(() => {
    const enabledSet = new Set<MainTabId>(enabledTabs);
    const activeVisited = new Set<KeepAliveTabId>(visitedTabs);
    if (!hiddenAll && isKeepAliveTab(activeTab) && enabledSet.has(activeTab)) {
      activeVisited.add(activeTab);
    }
    return KEEP_ALIVE_TAB_IDS.filter((id) => enabledSet.has(id) && activeVisited.has(id));
  }, [visitedTabs, enabledTabs, activeTab, hiddenAll]);

  if (mountedTabs.length === 0) return null;

  return (
    <React.Suspense
      fallback={
        <div className="px-4 py-8 text-center text-xs" style={{ color: 'var(--muted)' }}>
          {lang === 'zh' ? '正在加载视图…' : 'Loading view...'}
        </div>
      }
    >
      {mountedTabs.map((tabId) => {
        const isCurrent = !hiddenAll && activeTab === tabId;
        return (
          <div
            key={tabId}
            data-keepalive-tab={tabId}
            className={isCurrent ? 'flex h-full min-h-0 flex-1 flex-col overflow-hidden' : 'hidden'}
          >
            {tabId === 'bookmarks' && (
              <BookmarksView
                lang={lang}
                isActive={isCurrent}
                favoritedUrlSet={favoritedUrlSet}
                onToggleLalyFavorite={(item) =>
                  onToggleUrlFavorite({ ...item, sourceTab: 'bookmarks' })
                }
              />
            )}
            {tabId === 'tab-stash' && (
              <TabStashView
                lang={lang}
                isActive={isCurrent}
                favoritedUrlSet={favoritedUrlSet}
                onSaveToLalyFavorite={(item) =>
                  onEnsureUrlFavorite({ ...item, sourceTab: 'tab-stash' })
                }
              />
            )}
            {tabId === 'tab-freezer' && (
              <TabFreezerView
                lang={lang}
                isActive={isCurrent}
                favoritedUrlSet={favoritedUrlSet}
                onSaveToLalyFavorite={(item) =>
                  onEnsureUrlFavorite({ ...item, sourceTab: 'tab-freezer' })
                }
              />
            )}
            {tabId === 'notes' && <NotesView lang={lang} isActive={isCurrent} />}
          </div>
        );
      })}
    </React.Suspense>
  );
};
