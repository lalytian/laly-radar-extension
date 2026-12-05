import { useCallback } from 'react';
import type React from 'react';
import { fetchAiGuide } from '../adapters/aiGuide';
import { fetchBlogPosts } from '../adapters/blog';
import { fetchCloudProviders } from '../adapters/cloudProviders';
import { fetchGithubTrending } from '../adapters/githubTrending';
import {
  clearGoSearchCache,
  fetchGoBoard,
  fetchGoMeta,
  GO_BOARD_PAGE_SIZE,
  GO_CACHE_TTL_MS,
} from '../adapters/goNav';
import { fetchNavBootstrap } from '../adapters/navBootstrap';
import { fetchRankings } from '../adapters/rankings';
import { fetchResetRadar } from '../adapters/resetRadar';
import { getValidAccessToken } from '../lib/auth';
import {
  BLOG_CACHE_TTL_MS,
  CACHE_TTL_MS,
  RANKINGS_CACHE_TTL_MS,
  RESET_CACHE_TTL_MS,
  TRENDING_CACHE_TTL_MS,
} from '../lib/cache';
import {
  fetchResetPlatforms,
  fetchResetSubscriptions,
  loadLocalResetVotes,
  submitResetEventVote,
  toggleResetSubscription,
  type ResetVoteEntry,
} from '../lib/resetEnhancements';
import { isLocalWorkspaceTab } from '../lib/tabRegistry';
import type { AuthSession, DealSortMode, Lang, MainTabId } from '../types/radar';
import { loadDealsTab } from './dealsTabLoader';
import { reloadCachedTabsForLangHelper } from './langReloadHelper';
import { isSlotStale } from './types';
import type { AppCoreLoaders } from './useAppCoreLoaders';
import type { AppFiltersController } from './useAppFilters';

export interface UseAppFeedLoadersOptions {
  lang: Lang;
  enabledTabs: MainTabId[];
  dealSort: DealSortMode;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  filters: AppFiltersController;
  core: AppCoreLoaders;
}

export function useAppFeedLoaders({
  lang,
  enabledTabs,
  dealSort,
  authSessionRef,
  filters,
  core,
}: UseAppFeedLoadersOptions) {
  const ensureCurrentTabLoaded = useCallback(
    (tab: MainTabId, currentSubTab: string, forceRefresh = false, targetLang: Lang = lang) => {
      if (!enabledTabs.includes(tab)) return;
      if (isLocalWorkspaceTab(tab) || tab === 'relays' || tab === 'ai-news' || tab === 'subscriptions') {
        if (
          tab === 'saved' &&
          enabledTabs.includes('trending') &&
          isSlotStale(core.trendingData, TRENDING_CACHE_TTL_MS) &&
          !core.trendingData.loading
        ) {
          void core.loadSlot(core.setTrendingData, () => fetchGithubTrending({ forceRefresh: false }));
        }
        return;
      }
      if (tab === 'deals') {
        loadDealsTab(currentSubTab, forceRefresh, targetLang, dealSort, filters, core);
        return;
      }
      if (tab === 'ai-cn') {
        if (forceRefresh || (isSlotStale(core.aiCn, CACHE_TTL_MS) && !core.aiCn.loading)) {
          void core.loadSlot(core.setAiCn, () =>
            fetchAiGuide('cn', { forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'ai-global') {
        if (forceRefresh || (isSlotStale(core.aiGlobal, CACHE_TTL_MS) && !core.aiGlobal.loading)) {
          void core.loadSlot(core.setAiGlobal, () =>
            fetchAiGuide('global', { forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'cloud-cn') {
        if (forceRefresh || (isSlotStale(core.cloudCn, CACHE_TTL_MS) && !core.cloudCn.loading)) {
          void core.loadSlot(core.setCloudCn, () =>
            fetchCloudProviders('cn', { forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'cloud-global') {
        if (
          forceRefresh ||
          (isSlotStale(core.cloudGlobal, CACHE_TTL_MS) && !core.cloudGlobal.loading)
        ) {
          void core.loadSlot(core.setCloudGlobal, () =>
            fetchCloudProviders('global', { forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'nav') {
        if (currentSubTab === 'go') {
          if (forceRefresh) {
            clearGoSearchCache();
          }
          if (forceRefresh || (isSlotStale(core.goMeta, GO_CACHE_TTL_MS) && !core.goMeta.loading)) {
            void core.loadSlot(core.setGoMeta, () => fetchGoMeta({ forceRefresh }));
          }
          const alreadyFetchingSameBoard =
            core.goBoard.loading && core.goBoardInFlightSigRef.current === core.goBoardQuerySig;
          const boardQueryChanged = Boolean(
            core.goBoard.data && core.goBoard.data.querySignature !== core.goBoardQuerySig
          );
          if (
            forceRefresh ||
            (boardQueryChanged && !alreadyFetchingSameBoard) ||
            (isSlotStale(core.goBoard, GO_CACHE_TTL_MS) && !core.goBoard.loading)
          ) {
            const reqSig = core.goBoardQuerySig;
            core.goBoardInFlightSigRef.current = reqSig;
            void core.loadSlot(core.setGoBoard, async () => {
              try {
                return await fetchGoBoard(core.effectiveGoSlug, {
                  category: core.effectiveGoCategory,
                  group: core.effectiveGoGroup,
                  sort: filters.goSort,
                  page: 1,
                  limit: GO_BOARD_PAGE_SIZE,
                  forceRefresh,
                  lang: targetLang,
                });
              } finally {
                if (core.goBoardInFlightSigRef.current === reqSig) {
                  core.goBoardInFlightSigRef.current = null;
                }
              }
            });
          }
        } else if (forceRefresh || (isSlotStale(core.navData, CACHE_TTL_MS) && !core.navData.loading)) {
          void core.loadSlot(core.setNavData, () =>
            fetchNavBootstrap({ forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'trending') {
        if (
          forceRefresh ||
          (isSlotStale(core.trendingData, TRENDING_CACHE_TTL_MS) && !core.trendingData.loading)
        ) {
          void core.loadSlot(core.setTrendingData, () => fetchGithubTrending({ forceRefresh }));
        }
        return;
      }
      if (tab === 'blog') {
        if (
          forceRefresh ||
          (isSlotStale(core.blogData, BLOG_CACHE_TTL_MS) && !core.blogData.loading)
        ) {
          void core.loadSlot(core.setBlogData, () =>
            fetchBlogPosts({ forceRefresh, lang: targetLang })
          );
        }
        return;
      }
      if (tab === 'reset') {
        if (
          forceRefresh ||
          (isSlotStale(core.resetData, RESET_CACHE_TTL_MS) && !core.resetData.loading)
        ) {
          void core.loadSlot(core.setResetData, async () => {
            const res = await fetchResetRadar({
              forceRefresh,
              lang: targetLang,
              accessToken: authSessionRef.current?.access_token,
            });
            if (res.voteMap && Object.keys(res.voteMap).length > 0) {
              const normalizedVotes: Record<string, ResetVoteEntry> = {};
              for (const [k, v] of Object.entries(res.voteMap)) {
                normalizedVotes[k] = {
                  myVote: v.myVote ?? undefined,
                  yesCount: v.yesCount,
                  noCount: v.noCount,
                };
              }
              core.setResetVoteMap((prev) => ({ ...normalizedVotes, ...prev }));
            }
            return res;
          });
        }
        const metaStale =
          core.resetMetaFetchedAtRef.current === 0 ||
          Date.now() - core.resetMetaFetchedAtRef.current >= RESET_CACHE_TTL_MS;
        if (forceRefresh || (metaStale && !core.resetMetaLoadingRef.current)) {
          core.resetMetaLoadingRef.current = true;
          void (async () => {
            try {
              const jwt = authSessionRef.current
                ? (await getValidAccessToken()) ?? undefined
                : undefined;
              const [platformsRes, subs, votes] = await Promise.all([
                fetchResetPlatforms(),
                fetchResetSubscriptions(jwt),
                loadLocalResetVotes(),
              ]);
              if (platformsRes.items.length > 0) core.setResetPlatforms(platformsRes.items);
              core.setResetSubscribedKeys(new Set(subs.keys));
              core.setResetVoteMap((prev) => ({ ...prev, ...votes }));
              core.resetMetaFetchedAtRef.current = Date.now();
            } finally {
              core.resetMetaLoadingRef.current = false;
            }
          })();
        }
        return;
      }
      if (tab === 'rankings') {
        if (
          forceRefresh ||
          (isSlotStale(core.rankingsData, RANKINGS_CACHE_TTL_MS) && !core.rankingsData.loading)
        ) {
          void core.loadSlot(core.setRankingsData, () => fetchRankings({ forceRefresh }));
        }
      }
    },
    [lang, enabledTabs, dealSort, authSessionRef, filters, core]
  );

  const reloadCachedTabsForLang = useCallback(
    (nextLang: Lang) => {
      reloadCachedTabsForLangHelper(nextLang, enabledTabs, dealSort, filters, core);
    },
    [enabledTabs, dealSort, filters, core]
  );

  const handleToggleResetSubscribe = useCallback(
    async (productKey: string) => {
      const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
      const res = await toggleResetSubscription(
        productKey,
        core.resetSubscribedKeys.has(productKey),
        jwt
      );
      core.setResetSubscribedKeys(new Set(res.keys));
    },
    [authSessionRef, core]
  );

  const handleSubmitResetVote = useCallback(
    async (eventId: string, vote: 'yes' | 'no') => {
      const jwt = authSessionRef.current ? (await getValidAccessToken()) ?? undefined : undefined;
      const cur = core.resetVoteMap[eventId]?.myVote;
      const nextChoice = cur === vote ? 'none' : vote;
      const res = await submitResetEventVote(eventId, nextChoice, jwt);
      if (!res.ok) {
        core.setResetVoteHint(
          res.reason === 'auth_required'
            ? lang === 'zh'
              ? '请先在右上角账号中心登录后再进行实测投票'
              : 'Sign in required to vote'
            : lang === 'zh'
              ? '投票失败，请稍后重试'
              : 'Vote failed'
        );
        return;
      }
      core.setResetVoteHint(null);
      core.setResetVoteMap((prev) => ({
        ...prev,
        [eventId]: {
          myVote: res.myVote,
          yesCount: res.yesCount,
          noCount: res.noCount,
        },
      }));
    },
    [authSessionRef, core, lang]
  );

  return {
    ensureCurrentTabLoaded,
    reloadCachedTabsForLang,
    handleToggleResetSubscribe,
    handleSubmitResetVote,
  };
}
