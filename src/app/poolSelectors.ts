import type { AiGuideResult } from '../adapters/aiGuide';
import type { AiHotspotsResult } from '../adapters/aiHotspots';
import type { BlogResult } from '../adapters/blog';
import type { CloudResult } from '../adapters/cloudProviders';
import type { DealsResult } from '../adapters/deals';
import type { GoBoardResult, GoMetaResult } from '../adapters/goNav';
import { trendingRepoToSearchCard, type TrendingResult } from '../adapters/githubTrending';
import type { NavResult } from '../adapters/navBootstrap';
import { rankingsToSearchCards, type RankingsResult } from '../adapters/rankings';
import type { RawPoolResult } from '../adapters/rawPool';
import type { ResetRadarResult } from '../adapters/resetRadar';
import { isLocalWorkspaceTab } from '../lib/tabRegistry';
import type { FavoriteItem, Lang, MainTabId, RadarCard } from '../types/radar';
import type { ActiveMetaSummary, AsyncSlot } from './types';

export interface PoolSelectorSlots {
  dealsClues: AsyncSlot<DealsResult>;
  dealsGames: AsyncSlot<DealsResult>;
  dealsTools: AsyncSlot<DealsResult>;
  dealsMustGrab: AsyncSlot<DealsResult>;
  aiHotspots: AsyncSlot<AiHotspotsResult>;
  rawPool: AsyncSlot<RawPoolResult>;
  aiCn: AsyncSlot<AiGuideResult>;
  aiGlobal: AsyncSlot<AiGuideResult>;
  cloudCn: AsyncSlot<CloudResult>;
  cloudGlobal: AsyncSlot<CloudResult>;
  navData: AsyncSlot<NavResult>;
  goMeta: AsyncSlot<GoMetaResult>;
  goBoard: AsyncSlot<GoBoardResult>;
  trendingData: AsyncSlot<TrendingResult>;
  blogData: AsyncSlot<BlogResult>;
  resetData: AsyncSlot<ResetRadarResult>;
  rankingsData: AsyncSlot<RankingsResult>;
}

export function computeCurrentPoolCards(
  activeTab: MainTabId,
  subTabs: Record<MainTabId, string>,
  slots: PoolSelectorSlots,
  favorites: FavoriteItem[],
  favoritedKeys: Set<string>,
  lang: Lang
): RadarCard[] {
  const sub = subTabs[activeTab];
  switch (activeTab) {
    case 'deals':
      if (sub === 'raw') return slots.rawPool.data?.cards ?? [];
      if (sub === 'games') return slots.dealsGames.data?.cards ?? [];
      if (sub === 'tools') return slots.dealsTools.data?.cards ?? [];
      return sub === 'must_grab'
        ? (slots.dealsMustGrab.data?.cards ?? [])
        : (slots.dealsClues.data?.cards ?? []);
    case 'ai-cn': {
      const d = slots.aiCn.data;
      if (!d) return [];
      if (sub === 'activities') return d.activities;
      if (sub === 'pricing') return d.pricing;
      return d.benefits;
    }
    case 'ai-global': {
      const d = slots.aiGlobal.data;
      if (!d) return [];
      if (sub === 'activities') return d.activities;
      if (sub === 'pricing') return d.pricing;
      return d.benefits;
    }
    case 'cloud-cn':
      return slots.cloudCn.data?.cards ?? [];
    case 'cloud-global':
      return slots.cloudGlobal.data?.cards ?? [];
    case 'nav': {
      if (sub === 'go') {
        return slots.goBoard.data?.cards ?? [];
      }
      const fuliAll = slots.navData.data?.allCards ?? [];
      if (sub === 'favs') {
        const favFolderByKey = new Map(
          favorites.map((f) => [f.item_key, (f.folder || 'default').trim() || 'default'])
        );
        const favCards = fuliAll
          .filter((c) => c.favKey && favoritedKeys.has(c.favKey))
          .map((c) => ({
            ...c,
            filterKeys: {
              ...c.filterKeys,
              category: favFolderByKey.get(c.favKey!) || 'default',
            },
          }));
        const presentKeys = new Set(favCards.map((c) => c.favKey).filter(Boolean));
        const extraSiteCards: RadarCard[] = favorites
          .filter((f) => f.item_type === 'site' && !presentKeys.has(f.item_key))
          .map((f) => {
            const goLabel = lang === 'zh' ? '全量导航' : 'Full Directory';
            const folder = (f.folder || 'default').trim() || 'default';
            return {
              id: `nav:fav:${f.item_key}`,
              title: f.title || f.url,
              badges: [{ text: goLabel, tone: 'blue' }],
              url: f.url,
              favKey: f.item_key,
              filterKeys: { category: folder },
              searchText: [f.title, f.url, f.source_site, folder]
                .filter(Boolean)
                .join(' ')
                .toLowerCase(),
            };
          });
        return [...favCards, ...extraSiteCards];
      }
      return fuliAll;
    }
    case 'trending':
      return (slots.trendingData.data?.items ?? []).map((item) =>
        trendingRepoToSearchCard(item, lang)
      );
    case 'blog': {
      const all = slots.blogData.data?.cards ?? [];
      if (sub === 'originals') return all.filter((c) => c.filterKeys.kind === 'originals');
      if (sub === 'guides') return all.filter((c) => c.filterKeys.kind === 'guides');
      return all;
    }
    case 'reset': {
      const all = slots.resetData.data?.cards ?? [];
      if (sub === 'teaser' || sub === 'reset' || sub === 'card') {
        return all.filter((c) => c.filterKeys.kind === sub);
      }
      return all;
    }
    case 'rankings':
      return slots.rankingsData.data ? rankingsToSearchCards(slots.rankingsData.data, lang) : [];
    case 'relays':
    case 'ai-news':
    case 'subscriptions':
    case 'bookmarks':
    case 'tab-stash':
    case 'tab-freezer':
    case 'ip-check':
    case 'qr-shortlink':
    case 'totp-calc':
    case 'notes':
    case 'saved':
    case 'wooden-fish':
    case 'weapon-forge':
    case 'gold-mines':
    case 'game-mall':
      return [];
  }
}

export function computeActiveMeta(
  activeTab: MainTabId,
  subTabs: Record<MainTabId, string>,
  slots: PoolSelectorSlots
): ActiveMetaSummary {
  if (
    isLocalWorkspaceTab(activeTab) ||
    activeTab === 'relays' ||
    activeTab === 'ai-news' ||
    activeTab === 'subscriptions'
  ) {
    return { fetchedAt: null, loading: false, error: null };
  }
  const sub = subTabs[activeTab];
  if (activeTab === 'nav' && sub === 'go') {
    return {
      fetchedAt: slots.goBoard.data?.fetchedAt ?? slots.goMeta.data?.fetchedAt ?? null,
      loading: slots.goMeta.loading || slots.goBoard.loading,
      error: slots.goMeta.error ?? slots.goBoard.error ?? null,
    };
  }
  if (activeTab === 'deals' && sub === 'ai_daily') {
    return { fetchedAt: null, loading: false, error: null };
  }
  const slot: AsyncSlot<{ fetchedAt: number }> | undefined =
    activeTab === 'deals'
      ? sub === 'raw'
        ? slots.rawPool
        : sub === 'ai_hotspots'
          ? slots.aiHotspots
          : sub === 'must_grab'
            ? slots.dealsMustGrab
            : sub === 'games'
              ? slots.dealsGames
              : sub === 'tools'
                ? slots.dealsTools
                : slots.dealsClues
      : activeTab === 'reset'
        ? slots.resetData
        : activeTab === 'rankings'
          ? slots.rankingsData
          : activeTab === 'ai-cn'
            ? slots.aiCn
            : activeTab === 'ai-global'
              ? slots.aiGlobal
              : activeTab === 'cloud-cn'
                ? slots.cloudCn
                : activeTab === 'cloud-global'
                  ? slots.cloudGlobal
                  : activeTab === 'trending'
                    ? slots.trendingData
                    : activeTab === 'blog'
                      ? slots.blogData
                      : slots.navData;
  return {
    fetchedAt: slot?.data?.fetchedAt ?? null,
    loading: Boolean(slot?.loading),
    error: slot?.error ?? null,
  };
}
