import { useCallback, useMemo, useState } from 'react';
import type React from 'react';
import type { RepoTogglePayload } from '../components/GithubTrendingView';
import {
  addFavoriteFolder,
  loadFavoriteFolders,
  normalizeBookmarkFavoriteKey,
  normalizeRepoKey,
  normalizeSiteKey,
  normalizeUrlForBookmarkMatch,
  saveNavSiteFavIds,
  syncFavoritesWithAccount,
  toggleFavoriteItem,
  updateFavoriteFolder,
} from '../lib/favorites';
import type { PetRoutableEvent } from '../lib/petEventRouter';
import { extractHostname } from '../lib/vendorIcons';
import type { AuthSession, FavoriteItem, Lang, MainTabId, RadarCard } from '../types/radar';
import type { AiNewsFavoritePayload, UiTouchedFlags } from './types';
import { useAppClaims } from './useAppClaims';

export interface UseAppFavoritesAndClaimsOptions {
  lang: Lang;
  activeTab: MainTabId;
  clockTick: number;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  resolveFreshJwt: () => Promise<string | null>;
  firePetEvent: (ev: PetRoutableEvent) => void;
}

export function useAppFavoritesAndClaims(opts: UseAppFavoritesAndClaimsOptions) {
  const { lang, activeTab, authSessionRef, uiTouchedRef, resolveFreshJwt, firePetEvent } = opts;

  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [favFolders, setFavFolders] = useState<string[]>(['日常高频', 'AI 工作流', '云主机']);
  const [favoritesSyncing, setFavoritesSyncing] = useState(false);
  const [navSiteFavIds, setNavSiteFavIds] = useState<string[]>([]);

  const claims = useAppClaims(opts);

  const runCloudFavoriteSync = useCallback(
    async (explicitToken?: string) => {
      setFavoritesSyncing(true);
      try {
        const jwt =
          explicitToken !== undefined ? explicitToken : (await resolveFreshJwt()) ?? undefined;
        const merged = await syncFavoritesWithAccount(jwt);
        setFavorites(merged);
      } finally {
        setFavoritesSyncing(false);
      }
    },
    [resolveFreshJwt]
  );

  const favoritedKeys = useMemo(() => new Set(favorites.map((f) => f.item_key)), [favorites]);

  const favoritedUrlSet = useMemo(() => {
    const set = new Set<string>();
    for (const fav of favorites) {
      if (fav.url) {
        const key = normalizeUrlForBookmarkMatch(fav.url);
        if (key) set.add(key);
      }
    }
    return set;
  }, [favorites]);

  const handleToggleFavoriteCard = async (card: RadarCard) => {
    const key = card.favKey || (card.url ? normalizeSiteKey(card.url, card.navSiteId) : '');
    if (!key) return;
    const itemType: FavoriteItem['item_type'] = key.startsWith('repo:')
      ? 'repo'
      : key.startsWith('event:')
        ? 'event'
        : key.startsWith('deal:')
          ? 'deal'
          : key.startsWith('post:')
            ? 'post'
            : 'site';
    const sourceSite =
      itemType === 'repo'
        ? 'trending.lalyvip.com'
        : itemType === 'event'
          ? 'lalyvip.com/ai-news'
          : itemType === 'post'
            ? 'halo.lalyvip.com'
            : key.startsWith('deal:reset:')
              ? 'lalyvip.com/reset'
              : key.startsWith('deal:ai:cn:')
                ? 'ai.lalyvip.com'
                : key.startsWith('deal:ai:global:')
                  ? 'aiglobal.lalyvip.com'
                  : key.startsWith('deal:cloud:')
                    ? 'cloud.lalyvip.com'
                    : itemType === 'deal'
                      ? 'deal.lalyvip.com'
                      : 'lalyvip.com';

    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: key,
        item_type: itemType,
        source_site: sourceSite,
        title: card.title,
        url: card.url || '',
        ...(itemType === 'post'
          ? {
              badge: card.badges[0]?.text || '博客',
              route: '/blog',
            }
          : {}),
        meta:
          typeof card.navSiteId === 'number'
            ? { nav_site_id: card.navSiteId }
            : itemType === 'repo'
              ? { full_name: card.title, stars: card.score }
              : {
                  source_tab: card.claimSourceTab || activeTab,
                  vendor: card.vendor || '',
                  summary: (card.summary || card.metaLine || '').slice(0, 220),
                  badges: card.badges.slice(0, 3).map((b) => b.text),
                },
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);

    if (res.favorited) {
      firePetEvent({
        channelId: 'saved',
        kind: 'favorite',
        title: lang === 'zh' ? `已收藏 ${card.title.slice(0, 14)}` : `Saved ${card.title.slice(0, 14)}`,
      });
    }

    if (typeof card.navSiteId === 'number') {
      const sid = String(card.navSiteId);
      const nextIds = res.favorited
        ? Array.from(new Set([...navSiteFavIds, sid])).sort()
        : navSiteFavIds.filter((id) => id !== sid);
      uiTouchedRef.current.navSiteFavIds = true;
      setNavSiteFavIds(nextIds);
      void saveNavSiteFavIds(nextIds);
    }
  };

  const handleToggleFavoriteRepo = async (repo: RepoTogglePayload) => {
    const key = normalizeRepoKey(repo.full_name);
    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: key,
        item_type: 'repo',
        source_site: 'trending.lalyvip.com',
        title: repo.full_name,
        url: repo.html_url,
        meta: {
          full_name: repo.full_name,
          stars: repo.stars,
          language: repo.language,
          description: repo.description,
        },
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);
  };

  const handleToggleFavoriteEvent = async (ev: AiNewsFavoritePayload) => {
    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: ev.favKey,
        item_type: 'event',
        source_site: 'lalyvip.com/ai-news',
        title: ev.title,
        url: ev.url || 'https://lalyvip.com/#ai_news',
        meta: { summary: ev.summary || '' },
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);
  };

  const handleToggleUrlFavorite = async (item: {
    title: string;
    url: string;
    sourceTab: 'bookmarks' | 'tab-stash' | 'tab-freezer' | 'relays';
  }) => {
    const rawKey = normalizeBookmarkFavoriteKey(item.url);
    if (!rawKey) return;
    const isRelay = item.sourceTab === 'relays';
    const key = isRelay ? `relay:${rawKey.replace(/^site:/, '')}` : rawKey;
    const host = extractHostname(item.url) || 'chrome-bookmarks';
    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: key,
        item_type: isRelay ? 'relay' : 'site',
        source_site: host,
        title: item.title || host,
        url: item.url,
        meta: {
          source_tab: item.sourceTab,
        },
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);
  };

  const handleEnsureUrlFavorite = async (item: {
    title: string;
    url: string;
    sourceTab: 'bookmarks' | 'tab-stash' | 'tab-freezer';
  }) => {
    const matchKey = normalizeUrlForBookmarkMatch(item.url);
    if (!matchKey || favoritedUrlSet.has(matchKey)) return;
    await handleToggleUrlFavorite(item);
  };

  const handleRemoveSavedFavorite = async (item: FavoriteItem) => {
    const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
    const res = await toggleFavoriteItem(
      {
        item_key: item.item_key,
        item_type: item.item_type,
        source_site: item.source_site,
        title: item.title,
        url: item.url,
        meta: item.meta,
      },
      jwt,
      Boolean(authSessionRef.current)
    );
    uiTouchedRef.current.favorites = true;
    setFavorites(res.items);

    const navSiteId = item.meta?.nav_site_id;
    if (navSiteId !== undefined && navSiteId !== null) {
      const sid = String(navSiteId);
      const nextIds = navSiteFavIds.filter((id) => id !== sid);
      uiTouchedRef.current.navSiteFavIds = true;
      setNavSiteFavIds(nextIds);
      void saveNavSiteFavIds(nextIds);
    }
  };

  const handleAddFavFolder = useCallback(
    async (name: string) => {
      const next = await addFavoriteFolder(name, favorites);
      setFavFolders(next);
    },
    [favorites]
  );

  const handleChangeFavoriteFolder = useCallback(
    async (item: FavoriteItem, folder: string) => {
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const nextItems = await updateFavoriteFolder(
        item.item_key,
        folder,
        jwt,
        Boolean(authSessionRef.current)
      );
      uiTouchedRef.current.favorites = true;
      setFavorites(nextItems);
      setFavFolders(await loadFavoriteFolders(nextItems));
    },
    [authSessionRef, uiTouchedRef, resolveFreshJwt]
  );

  return {
    favorites,
    setFavorites,
    favFolders,
    setFavFolders,
    favoritesSyncing,
    navSiteFavIds,
    setNavSiteFavIds,
    favoritedKeys,
    favoritedUrlSet,
    runCloudFavoriteSync,
    handleToggleFavoriteCard,
    handleToggleFavoriteRepo,
    handleToggleFavoriteEvent,
    handleToggleUrlFavorite,
    handleEnsureUrlFavorite,
    handleRemoveSavedFavorite,
    handleAddFavFolder,
    handleChangeFavoriteFolder,
    ...claims,
  };
}

export type AppFavoritesAndClaimsController = ReturnType<typeof useAppFavoritesAndClaims>;
