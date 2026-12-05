import React from 'react';
import { DynamicChannelView } from '../components/DynamicChannelView';
import { GameChannelViewport } from '../features/game-platform/GameChannelViewport';
import { isAnyGameTab } from '../features/game-platform/gameMeta';
import type { DynamicChannelDef } from '../lib/channelMarket';
import type { ClaimBadgeTarget } from '../lib/claims';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import type {
  ClaimBadgeItem,
  ClaimLogItem,
  FavoriteItem,
  Lang,
  MainTabId,
  TrendingRepoItem,
} from '../types/radar';

const RelaysView = lazyWithRetry(() =>
  import('../components/RelaysView').then((m) => ({ default: m.RelaysView }))
);
const SavedFavoritesView = lazyWithRetry(() =>
  import('../components/SavedFavoritesView').then((m) => ({ default: m.SavedFavoritesView }))
);
const NotesView = lazyWithRetry(() =>
  import('../components/NotesView').then((m) => ({ default: m.NotesView }))
);
const ClaimCalendarView = lazyWithRetry(() =>
  import('../components/ClaimCalendarView').then((m) => ({ default: m.ClaimCalendarView }))
);
const SubscriptionsView = lazyWithRetry(() =>
  import('../components/SubscriptionsView').then((m) => ({ default: m.SubscriptionsView }))
);
const BookmarksView = lazyWithRetry(() =>
  import('../features/browser-bookmarks/BookmarksView').then((m) => ({ default: m.BookmarksView }))
);
const TabStashView = lazyWithRetry(() =>
  import('../features/tab-stash/TabStashView').then((m) => ({ default: m.TabStashView }))
);
const TabFreezerView = lazyWithRetry(() =>
  import('../features/tab-freezer/TabFreezerView').then((m) => ({ default: m.TabFreezerView }))
);
const IpCheckView = lazyWithRetry(() =>
  import('../features/ip-check/IpCheckView').then((m) => ({ default: m.IpCheckView }))
);
const QrShortlinkView = lazyWithRetry(() =>
  import('../features/qr-shortlink/QrShortlinkView').then((m) => ({ default: m.QrShortlinkView }))
);
const TotpCalcView = lazyWithRetry(() =>
  import('../features/totp-calc/TotpCalcView').then((m) => ({ default: m.TotpCalcView }))
);

export interface ToolsTabRouterProps {
  lang: Lang;
  calendarOpen: boolean;
  activeDynamicTabObj: DynamicChannelDef | null;
  activeTab: MainTabId;
  signedIn: boolean;
  getAccessToken: () => Promise<string | undefined>;
  onLogin?: () => void;
  favoritedUrlSet: Set<string>;
  favorites: FavoriteItem[];
  favFolders: string[];
  favoritesSyncing: boolean;
  allTrendingMap: Map<string, TrendingRepoItem>;
  navIconByHost: Map<string, string>;
  claimLogs: ClaimLogItem[];
  claimBadges: ClaimBadgeItem[];
  claimsSyncing: boolean;
  claimsCloudUnavailable: boolean;
  todayKey: string;
  subscriptionDayFilter: string | null;
  onCloseCalendar: () => void;
  onOpenCalendar: () => void;
  onSyncCloudClaims: () => void;
  onUnstampByKey: (claimKey: string, dateKey: string) => void;
  onTogglePermanentByMeta: (target: ClaimBadgeTarget, currentlyPermanent: boolean) => void;
  onOpenSubscriptions: (day?: string) => void;
  onClearSubscriptionDayFilter: () => void;
  onToggleUrlFavorite: (item: {
    title: string;
    url: string;
    sourceTab: 'bookmarks' | 'tab-stash' | 'tab-freezer' | 'relays';
  }) => void;
  onEnsureUrlFavorite: (item: {
    title: string;
    url: string;
    sourceTab: 'bookmarks' | 'tab-stash' | 'tab-freezer';
  }) => void;
  onSyncCloudFavorites: () => void;
  onRemoveSavedFavorite: (item: FavoriteItem) => void;
  onAddFavFolder: (name: string) => void;
  onChangeFavoriteFolder: (item: FavoriteItem, folder: string) => void;
  onOpenGameMall: () => void;
  onSelectTab: (tab: MainTabId) => void;
}

export const ToolsTabRouter: React.FC<ToolsTabRouterProps> = ({
  lang,
  calendarOpen,
  activeDynamicTabObj,
  activeTab,
  signedIn,
  getAccessToken,
  onLogin,
  favoritedUrlSet,
  favorites,
  favFolders,
  favoritesSyncing,
  allTrendingMap,
  navIconByHost,
  claimLogs,
  claimBadges,
  claimsSyncing,
  claimsCloudUnavailable,
  todayKey,
  subscriptionDayFilter,
  onCloseCalendar,
  onOpenCalendar,
  onSyncCloudClaims,
  onUnstampByKey,
  onTogglePermanentByMeta,
  onOpenSubscriptions,
  onClearSubscriptionDayFilter,
  onToggleUrlFavorite,
  onEnsureUrlFavorite,
  onSyncCloudFavorites,
  onRemoveSavedFavorite,
  onAddFavFolder,
  onChangeFavoriteFolder,
  onOpenGameMall,
  onSelectTab,
}) => {
  if (calendarOpen) {
    return (
      <ClaimCalendarView
        lang={lang}
        logs={claimLogs}
        badges={claimBadges}
        navIconByHost={navIconByHost}
        signedIn={signedIn}
        syncing={claimsSyncing}
        cloudUnavailable={claimsCloudUnavailable}
        todayKey={todayKey}
        getAccessToken={getAccessToken}
        onSyncCloud={onSyncCloudClaims}
        onClose={onCloseCalendar}
        onUnstamp={onUnstampByKey}
        onTogglePermanent={onTogglePermanentByMeta}
        onOpenSubscriptions={onOpenSubscriptions}
      />
    );
  }

  if (activeDynamicTabObj) {
    return <DynamicChannelView lang={lang} channel={activeDynamicTabObj} />;
  }

  if (activeTab === 'bookmarks') {
    return (
      <BookmarksView
        lang={lang}
        favoritedUrlSet={favoritedUrlSet}
        onToggleLalyFavorite={(item) => onToggleUrlFavorite({ ...item, sourceTab: 'bookmarks' })}
      />
    );
  }

  if (activeTab === 'tab-stash') {
    return (
      <TabStashView
        lang={lang}
        isActive={activeTab === 'tab-stash'}
        favoritedUrlSet={favoritedUrlSet}
        onSaveToLalyFavorite={(item) => onEnsureUrlFavorite({ ...item, sourceTab: 'tab-stash' })}
      />
    );
  }

  if (activeTab === 'tab-freezer') {
    return (
      <TabFreezerView
        lang={lang}
        isActive={activeTab === 'tab-freezer'}
        favoritedUrlSet={favoritedUrlSet}
        onSaveToLalyFavorite={(item) => onEnsureUrlFavorite({ ...item, sourceTab: 'tab-freezer' })}
      />
    );
  }

  if (activeTab === 'notes') {
    return <NotesView lang={lang} />;
  }

  if (activeTab === 'relays') {
    return (
      <RelaysView
        lang={lang}
        signedIn={signedIn}
        getAccessToken={getAccessToken}
        favoritedUrlSet={favoritedUrlSet}
        onToggleFavorite={(item) => onToggleUrlFavorite({ ...item, sourceTab: 'relays' })}
      />
    );
  }

  if (activeTab === 'saved') {
    return (
      <SavedFavoritesView
        lang={lang}
        favorites={favorites}
        folders={favFolders}
        signedIn={signedIn}
        syncing={favoritesSyncing}
        trendingMap={allTrendingMap}
        navIconByHost={navIconByHost}
        claimLogs={claimLogs}
        claimBadges={claimBadges}
        todayKey={todayKey}
        onSyncCloud={onSyncCloudFavorites}
        onRemoveFavorite={onRemoveSavedFavorite}
        onAddFolder={onAddFavFolder}
        onChangeItemFolder={onChangeFavoriteFolder}
        onOpenCalendar={onOpenCalendar}
        onTogglePermanent={onTogglePermanentByMeta}
      />
    );
  }

  if (activeTab === 'subscriptions') {
    return (
      <SubscriptionsView
        lang={lang}
        signedIn={signedIn}
        getAccessToken={getAccessToken}
        initialDayFilter={subscriptionDayFilter}
        onClearDayFilter={onClearSubscriptionDayFilter}
        onOpenCalendar={onOpenCalendar}
      />
    );
  }

  if (activeTab === 'ip-check') {
    return (
      <React.Suspense
        fallback={
          <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '正在加载 IP 检测…' : 'Loading IP Check…'}
          </div>
        }
      >
        <div className="h-full overflow-y-auto radar-scroll">
          <IpCheckView
            lang={lang}
            signedIn={signedIn}
            getAccessToken={getAccessToken}
            onLogin={onLogin}
          />
        </div>
      </React.Suspense>
    );
  }

  if (activeTab === 'qr-shortlink') {
    return (
      <React.Suspense
        fallback={
          <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '正在加载二维码 & 短链…' : 'Loading QR & Shortlink…'}
          </div>
        }
      >
        <div className="h-full overflow-y-auto radar-scroll">
          <QrShortlinkView
            lang={lang}
            signedIn={signedIn}
            getAccessToken={getAccessToken}
            onLogin={onLogin}
            onOpenTotpTab={() => onSelectTab('totp-calc')}
          />
        </div>
      </React.Suspense>
    );
  }

  if (activeTab === 'totp-calc') {
    return (
      <React.Suspense
        fallback={
          <div className="p-4 text-[12px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh' ? '正在加载 2FA 换算…' : 'Loading 2FA Calc…'}
          </div>
        }
      >
        <div className="h-full overflow-y-auto radar-scroll">
          <TotpCalcView lang={lang} />
        </div>
      </React.Suspense>
    );
  }

  if (isAnyGameTab(activeTab)) {
    return (
      <GameChannelViewport
        activeTab={activeTab}
        lang={lang}
        onOpenMall={onOpenGameMall}
        onSelectTab={onSelectTab}
      />
    );
  }

  return null;
};
