import React from 'react';
import type { RankingsCategory, RankingsResult } from '../adapters/rankings';
import type { AiNewsFavoritePayload } from './types';
import type { QuickActionTarget } from '../components/CardQuickActionModal';
import type { RepoTogglePayload } from '../components/GithubTrendingView';
import { InfiniteCardList } from '../components/InfiniteCardList';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import type {
  ClaimBadgeItem,
  FavoriteItem,
  Lang,
  MainTabId,
  RadarCard,
  TrendingRepoItem,
} from '../types/radar';
import type { AsyncSlot } from './types';

const AiNewsView = lazyWithRetry(() =>
  import('../components/AiNewsView').then((m) => ({ default: m.AiNewsView }))
);
const GithubTrendingView = lazyWithRetry(() =>
  import('../components/GithubTrendingView').then((m) => ({ default: m.GithubTrendingView }))
);
const RankingsView = lazyWithRetry(() =>
  import('../components/RankingsView').then((m) => ({ default: m.RankingsView }))
);

export interface BlogAndNewsTabViewProps {
  lang: Lang;
  activeTab: MainTabId;
  subTab: string;
  signedIn: boolean;
  accessToken?: string;
  getAccessToken: () => Promise<string | undefined>;
  quickFilter: string;
  trendingLang: string;
  trendingSort: string;
  filteredTrendingItems: TrendingRepoItem[];
  allTrendingMap: Map<string, TrendingRepoItem>;
  savedRepoFavs: FavoriteItem[];
  favoritedKeys: Set<string>;
  onToggleFavoriteRepo: (repo: RepoTogglePayload) => void;
  onRefreshTrending: () => void;
  onToggleFavoriteEvent: (ev: AiNewsFavoritePayload) => void;
  rankingsData: AsyncSlot<RankingsResult>;
  navIconByHost: Map<string, string>;
  filteredCards: RadarCard[];
  listResetKey: string;
  todayClaimedKeys: Set<string>;
  claimBadgesMap: Map<string, ClaimBadgeItem>;
  onToggleFavorite: (card: RadarCard) => void;
  onAutoStampCard: (card: RadarCard) => void;
  onToggleTodayStamp: (card: RadarCard) => void;
  onTogglePermanentBadge: (card: RadarCard) => void;
  onQuickRemind: (target: QuickActionTarget) => void;
  onQuickReport: (target: QuickActionTarget) => void;
}

export const BlogAndNewsTabView: React.FC<BlogAndNewsTabViewProps> = ({
  lang,
  activeTab,
  subTab,
  signedIn,
  accessToken,
  getAccessToken,
  quickFilter,
  trendingLang,
  trendingSort,
  filteredTrendingItems,
  allTrendingMap,
  savedRepoFavs,
  favoritedKeys,
  onToggleFavoriteRepo,
  onRefreshTrending,
  onToggleFavoriteEvent,
  rankingsData,
  navIconByHost,
  filteredCards,
  listResetKey,
  todayClaimedKeys,
  claimBadgesMap,
  onToggleFavorite,
  onAutoStampCard,
  onToggleTodayStamp,
  onTogglePermanentBadge,
  onQuickRemind,
  onQuickReport,
}) => {
  if (activeTab === 'ai-news') {
    return (
      <AiNewsView
        lang={lang}
        signedIn={signedIn}
        getAccessToken={getAccessToken}
        favoritedKeys={favoritedKeys}
        onToggleFavoriteEvent={onToggleFavoriteEvent}
        onQuickRemind={onQuickRemind}
        onQuickReport={onQuickReport}
      />
    );
  }

  if (activeTab === 'trending') {
    return (
      <GithubTrendingView
        lang={lang}
        mode={subTab === 'watchlist' ? 'watchlist' : 'hot'}
        items={filteredTrendingItems}
        allTrendingMap={allTrendingMap}
        savedRepoFavs={savedRepoFavs}
        favoritedKeys={favoritedKeys}
        accessToken={accessToken}
        onToggleFavoriteRepo={onToggleFavoriteRepo}
        onRefreshTrending={onRefreshTrending}
        quickFilter={quickFilter}
        resetKey={`${lang}:${subTab}:${trendingLang}:${trendingSort}:${quickFilter}`}
      />
    );
  }

  if (activeTab === 'rankings' && rankingsData.data) {
    const rankCat: RankingsCategory =
      subTab === 'general' || subTab === 'coding' || subTab === 'traffic' ? subTab : 'all';
    return (
      <RankingsView
        lang={lang}
        categoryFilter={rankCat}
        data={rankingsData.data}
        quickFilter={quickFilter}
        navIconByHost={navIconByHost}
      />
    );
  }

  return (
    <InfiniteCardList
      lang={lang}
      cards={filteredCards}
      resetKey={listResetKey}
      favoritedKeys={favoritedKeys}
      onToggleFavorite={onToggleFavorite}
      todayClaimedKeys={todayClaimedKeys}
      claimBadgesMap={claimBadgesMap}
      navIconByHost={navIconByHost}
      onAutoStampCard={onAutoStampCard}
      onToggleTodayStamp={onToggleTodayStamp}
      onTogglePermanentBadge={onTogglePermanentBadge}
      onQuickRemind={(card) =>
        onQuickRemind({ id: card.id, title: card.title, url: card.url, sourceModule: activeTab })
      }
      onQuickReport={(card) =>
        onQuickReport({
          id: card.id,
          title: card.title,
          url: card.url,
          sourceModule: activeTab,
          targetType: 'deal',
        })
      }
    />
  );
};
