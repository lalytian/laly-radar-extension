import React, { useEffect, useRef, useState } from 'react';
import { storageGet, storageSet } from '../lib/cache';
import {
  DEFAULT_USER_PREFERENCES,
  isInQuietHours,
  type DeepPartialPreferences,
  type OptionalPermissionsMap,
  type UserPreferences,
} from '../lib/preferences';
import {
  getCompatibleDynamicChannels,
  type ChannelsManifestV1,
} from '../lib/channelMarket';
import type { NotificationItem } from '../lib/notifications';
import type { AuthProvider, AuthSession, Lang, MainTabId, SearchEngineId } from '../types/radar';
import type { UpdateCheckResult } from '../lib/updateCheck';
import { TabCatalogPanel } from './TabCatalogPanel';
import { NotificationDrawer } from './NotificationDrawer';
import { QuickTranslateDrawer } from '../features/translate/QuickTranslateDrawer';
import { HeaderAccountDrawer } from './header/HeaderAccountDrawer';
import { HeaderSearchForm } from './header/HeaderSearchForm';
import { HeaderToolbarRow, type HeaderDrawerMode } from './header/HeaderToolbarRow';
import {
  CATALOG_SEEN_DATE_KEY,
  LALY_GITHUB_URL,
  LALY_PORTAL_URL,
  computeToolbarLayout,
  getCatalogLocalDateKey,
  isCatalogSeenToday,
  type ToolbarLayoutFlags,
  type ToolbarLayoutInput,
} from './header/toolbarLayout';

export {
  LALY_PORTAL_URL,
  LALY_GITHUB_URL,
  CATALOG_SEEN_DATE_KEY,
  getCatalogLocalDateKey,
  isCatalogSeenToday,
  computeToolbarLayout,
  type ToolbarLayoutInput,
  type ToolbarLayoutFlags,
};

interface TopSearchHeaderProps {
  lang: Lang;
  onToggleLang: () => void;
  cacheFetchedAt: number | null;
  loading: boolean;
  onRefresh: () => void;
  mainQuery: string;
  onMainQueryChange: (val: string) => void;
  searchEngine: SearchEngineId;
  onSearchEngineChange: (engine: SearchEngineId) => void;
  onMainSearch: () => void;
  githubQuery: string;
  onGithubQueryChange: (val: string) => void;
  onGithubSearch: () => void;
  searchCollapsed: boolean;
  onToggleSearchCollapsed: () => void;
  hasActiveSearch: boolean;
  radarToken: string;
  operatorName: string;
  onSaveRadarSettings: (token: string, operator: string) => void;
  authSession: AuthSession | null;
  authBusy: boolean;
  authError: string | null;
  onLogin: (provider: AuthProvider) => void;
  onLogout: () => void;
  onRefreshAuth: () => void;
  onClearAuthError: () => void;
  calendarOpen: boolean;
  todayClaimCount: number;
  onToggleCalendar: () => void;
  installedVersion: string;
  updateInfo: UpdateCheckResult | null;
  updateChecking: boolean;
  updateStatusNote: 'latest' | 'found' | 'error' | null;
  onCheckUpdate: () => void;
  onOpenUpdateRelease: () => void;
  petEnabled: boolean;
  onTogglePet: () => void;
  enabledTabs: MainTabId[];
  activeTab: MainTabId;
  prefsLoaded?: boolean;
  onToggleTab: (tabId: MainTabId) => void;
  onMoveTab: (tabId: MainTabId, direction: 'up' | 'down') => void;
  onResetDefaultTabs: () => void;
  onSelectAllTabs: () => void;
  notifications?: NotificationItem[];
  notifUnreadCount?: number;
  onSelectNotification?: (item: NotificationItem) => void;
  onMarkAllNotificationsRead?: () => void;
  onClearReadNotifications?: () => void;
  optionalPermissions?: OptionalPermissionsMap;
  onPermissionsChanged?: () => void;
  userPrefs?: UserPreferences;
  onUpdateUserPrefs?: (patch: DeepPartialPreferences) => void;
  syncingSnapshot?: boolean;
  lastSnapshotSyncAt?: string | null;
  snapshotStatusMsg?: string | null;
  onSyncSnapshotNow?: () => void;
  onWipeCloudSnapshots?: () => void;
  getAccessToken?: () => Promise<string | undefined>;
  channelsManifest?: ChannelsManifestV1 | null;
  enabledDynamicChannels?: string[];
  onToggleDynamicChannel?: (id: string) => void;
  onApplyChannelBundle?: (channelIds: string[]) => void;
  onRefreshChannelMarket?: () => void;
  marketRefreshing?: boolean;
  externalDrawerIntent?: { drawer: 'account' | 'notifications' | 'catalog' | 'translate'; seq: number } | null;
}

export const TopSearchHeader: React.FC<TopSearchHeaderProps> = ({
  lang,
  onToggleLang,
  cacheFetchedAt,
  loading,
  onRefresh,
  mainQuery,
  onMainQueryChange,
  searchEngine,
  onSearchEngineChange,
  onMainSearch,
  githubQuery,
  onGithubQueryChange,
  onGithubSearch,
  searchCollapsed,
  onToggleSearchCollapsed,
  hasActiveSearch,
  radarToken,
  operatorName,
  onSaveRadarSettings,
  authSession,
  authBusy,
  authError,
  onLogin,
  onLogout,
  onRefreshAuth,
  onClearAuthError,
  calendarOpen,
  todayClaimCount,
  onToggleCalendar,
  installedVersion,
  updateInfo,
  updateChecking,
  updateStatusNote,
  onCheckUpdate,
  onOpenUpdateRelease,
  petEnabled,
  onTogglePet,
  enabledTabs,
  activeTab,
  prefsLoaded = true,
  onToggleTab,
  onMoveTab,
  onResetDefaultTabs,
  onSelectAllTabs,
  notifications = [],
  notifUnreadCount = 0,
  onSelectNotification,
  onMarkAllNotificationsRead,
  onClearReadNotifications,
  optionalPermissions = {
    bookmarks: false,
    favicon: false,
    tabs: false,
    tabGroups: false,
    notifications: false,
  },
  onPermissionsChanged,
  userPrefs = DEFAULT_USER_PREFERENCES,
  onUpdateUserPrefs,
  syncingSnapshot = false,
  lastSnapshotSyncAt = null,
  snapshotStatusMsg = null,
  onSyncSnapshotNow,
  onWipeCloudSnapshots,
  getAccessToken,
  channelsManifest = null,
  enabledDynamicChannels = [],
  onToggleDynamicChannel,
  onApplyChannelBundle,
  onRefreshChannelMarket,
  marketRefreshing = false,
  externalDrawerIntent = null,
}) => {
  const [activeDrawer, setActiveDrawer] = useState<HeaderDrawerMode>('none');
  const [catalogSeenLoaded, setCatalogSeenLoaded] = useState(false);
  const [catalogSeenToday, setCatalogSeenToday] = useState(false);
  const [showCatalogHint, setShowCatalogHint] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [portalLogoFailed, setPortalLogoFailed] = useState(false);

  const portalLogoSrc =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('icons/icon32.png')
      : './icons/icon32.png';

  useEffect(() => {
    setAvatarFailed(false);
  }, [authSession?.user?.avatar_url]);

  useEffect(() => {
    let cancelled = false;
    void storageGet<string>(CATALOG_SEEN_DATE_KEY).then((saved) => {
      if (cancelled) return;
      setCatalogSeenToday(isCatalogSeenToday(saved));
      setCatalogSeenLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!externalDrawerIntent) return;
    setActiveDrawer(externalDrawerIntent.drawer);
  }, [externalDrawerIntent]);

  useEffect(() => {
    if (activeDrawer !== 'catalog' && activeDrawer !== 'notifications' && activeDrawer !== 'translate') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveDrawer('none');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeDrawer]);

  useEffect(() => {
    if (!catalogSeenLoaded || catalogSeenToday || activeDrawer !== 'none') {
      setShowCatalogHint(false);
      return;
    }

    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const triggerHint = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setShowCatalogHint(true);
      if (hideTimer !== null) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        hideTimer = null;
        setShowCatalogHint(false);
      }, 3400);
    };

    const initialTimer = setTimeout(triggerHint, 3000);
    const repeatInterval = setInterval(triggerHint, 20000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(repeatInterval);
      if (hideTimer !== null) clearTimeout(hideTimer);
    };
  }, [catalogSeenLoaded, catalogSeenToday, activeDrawer]);

  const handleMainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onMainSearch();
  };

  const handleGithubSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGithubSearch();
  };

  const markCatalogSeen = () => {
    if (!catalogSeenToday) {
      setCatalogSeenToday(true);
      setShowCatalogHint(false);
      void storageSet(CATALOG_SEEN_DATE_KEY, getCatalogLocalDateKey());
    }
  };

  const isSignedIn = Boolean(authSession?.user);
  const enabledDynObjects = (() => {
    const compat = getCompatibleDynamicChannels(channelsManifest, installedVersion);
    const set = new Set(enabledDynamicChannels);
    return compat.filter((d) => set.has(d.id));
  })();
  void radarToken;
  void operatorName;
  void onSaveRadarSettings;
  const prevSignedInRef = useRef<boolean>(isSignedIn);
  const toolbarRowRef = useRef<HTMLDivElement | null>(null);
  const [rowWidth, setRowWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(0, window.innerWidth - 24) : 366
  );

  useEffect(() => {
    const el = toolbarRowRef.current;
    if (!el) return;

    const updateWidth = (nextWidth: number) => {
      if (Number.isFinite(nextWidth) && nextWidth > 0) {
        const rounded = Math.round(nextWidth);
        setRowWidth((prev) => (prev === rounded ? prev : rounded));
      }
    };

    updateWidth(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          updateWidth(entry.contentRect.width);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    const handleResize = () => updateWidth(el.getBoundingClientRect().width);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!prevSignedInRef.current && isSignedIn) {
      setActiveDrawer('none');
    }
    prevSignedInRef.current = isSignedIn;
  }, [isSignedIn]);

  const toolbarLayout = computeToolbarLayout({
    rowWidth,
    lang,
    catalogOpen: activeDrawer === 'catalog',
    hasClaimBadge: todayClaimCount > 0,
    showTokenTool: false,
  });

  return (
    <header
      className="relative z-40 shrink-0 border-b px-3 pt-2 pb-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <HeaderToolbarRow
        toolbarRowRef={toolbarRowRef}
        lang={lang}
        toolbarLayout={toolbarLayout}
        activeDrawer={activeDrawer}
        searchCollapsed={searchCollapsed}
        hasActiveSearch={hasActiveSearch}
        isSignedIn={isSignedIn}
        authSession={authSession}
        avatarFailed={avatarFailed}
        portalLogoFailed={portalLogoFailed}
        portalLogoSrc={portalLogoSrc}
        catalogSeenToday={catalogSeenToday}
        showCatalogHint={showCatalogHint}
        petEnabled={petEnabled}
        notifUnreadCount={notifUnreadCount}
        calendarOpen={calendarOpen}
        todayClaimCount={todayClaimCount}
        loading={loading}
        cacheFetchedAt={cacheFetchedAt}
        onAvatarError={() => setAvatarFailed(true)}
        onPortalLogoError={() => setPortalLogoFailed(true)}
        onToggleAccountDrawer={() => {
          onClearAuthError();
          setActiveDrawer((d) => (d === 'account' ? 'none' : 'account'));
        }}
        onToggleCatalogDrawer={() => {
          markCatalogSeen();
          setActiveDrawer((d) => (d === 'catalog' ? 'none' : 'catalog'));
        }}
        onTogglePet={onTogglePet}
        onToggleNotificationsDrawer={() =>
          setActiveDrawer((d) => (d === 'notifications' ? 'none' : 'notifications'))
        }
        onToggleTranslateDrawer={() =>
          setActiveDrawer((d) => (d === 'translate' ? 'none' : 'translate'))
        }
        onToggleCalendar={onToggleCalendar}
        onToggleLang={onToggleLang}
        onToggleSearchCollapsed={onToggleSearchCollapsed}
        onRefresh={onRefresh}
      />

      {/* 频道自选抽屉 */}
      {activeDrawer === 'catalog' && (
        <TabCatalogPanel
          lang={lang}
          enabledTabs={enabledTabs}
          activeTab={activeTab}
          prefsLoaded={prefsLoaded}
          installedVersion={installedVersion}
          channelsManifest={channelsManifest}
          enabledDynamicChannels={enabledDynamicChannels}
          onToggleTab={onToggleTab}
          onMoveTab={onMoveTab}
          onResetDefault={onResetDefaultTabs}
          onSelectAll={onSelectAllTabs}
          onToggleDynamicChannel={onToggleDynamicChannel}
          onApplyBundle={onApplyChannelBundle}
          onRefreshMarket={onRefreshChannelMarket}
          marketRefreshing={marketRefreshing}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {/* 消息通知抽屉 */}
      {activeDrawer === 'notifications' && (
        <NotificationDrawer
          lang={lang}
          items={notifications}
          quietHoursActive={isInQuietHours(userPrefs.notifications.quietHours)}
          onSelectItem={(item) => {
            onSelectNotification?.(item);
            setActiveDrawer('none');
          }}
          onMarkAllRead={() => onMarkAllNotificationsRead?.()}
          onClearRead={() => onClearReadNotifications?.()}
          onOpenSettings={() => setActiveDrawer('account')}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {/* 账号登录抽屉 */}
      {activeDrawer === 'account' && (
        <HeaderAccountDrawer
          lang={lang}
          isSignedIn={isSignedIn}
          authSession={authSession}
          avatarFailed={avatarFailed}
          authBusy={authBusy}
          authError={authError}
          installedVersion={installedVersion}
          updateInfo={updateInfo}
          updateChecking={updateChecking}
          updateStatusNote={updateStatusNote}
          optionalPermissions={optionalPermissions}
          userPrefs={userPrefs}
          enabledTabs={enabledTabs}
          enabledDynObjects={enabledDynObjects}
          syncingSnapshot={syncingSnapshot}
          lastSnapshotSyncAt={lastSnapshotSyncAt}
          snapshotStatusMsg={snapshotStatusMsg}
          getAccessToken={getAccessToken}
          onAvatarError={() => setAvatarFailed(true)}
          onClose={() => setActiveDrawer('none')}
          onLogin={onLogin}
          onLogout={onLogout}
          onRefreshAuth={onRefreshAuth}
          onPermissionsChanged={onPermissionsChanged}
          onUpdateUserPrefs={onUpdateUserPrefs}
          onOpenChannelCatalog={() => {
            markCatalogSeen();
            setActiveDrawer('catalog');
          }}
          onSyncSnapshotNow={onSyncSnapshotNow}
          onWipeCloudSnapshots={onWipeCloudSnapshots}
          onCheckUpdate={onCheckUpdate}
          onOpenUpdateRelease={onOpenUpdateRelease}
        />
      )}

      {/* 快捷翻译 & 双语译页抽屉 */}
      {activeDrawer === 'translate' && (
        <QuickTranslateDrawer
          lang={lang}
          isSignedIn={isSignedIn}
          onOpenAccountDrawer={() => setActiveDrawer('account')}
          onClose={() => setActiveDrawer('none')}
        />
      )}

      {!searchCollapsed && (
        <HeaderSearchForm
          lang={lang}
          mainQuery={mainQuery}
          onMainQueryChange={onMainQueryChange}
          searchEngine={searchEngine}
          onSearchEngineChange={onSearchEngineChange}
          onMainSubmit={handleMainSubmit}
          githubQuery={githubQuery}
          onGithubQueryChange={onGithubQueryChange}
          onGithubSubmit={handleGithubSubmit}
        />
      )}
    </header>
  );
};
