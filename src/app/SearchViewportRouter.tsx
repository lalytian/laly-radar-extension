import React from 'react';
import type { RepoTogglePayload } from '../components/GithubTrendingView';
import { InfiniteCardList } from '../components/InfiniteCardList';
import { t } from '../lib/i18n';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import type {
  AuthProvider,
  AuthSession,
  ClaimBadgeItem,
  Lang,
  RadarCard,
  SearchHitMark,
  SearchState,
} from '../types/radar';

const GithubSearchView = lazyWithRetry(() =>
  import('../components/GithubSearchView').then((m) => ({ default: m.GithubSearchView }))
);
const DeepSearchView = lazyWithRetry(() =>
  import('../components/DeepSearchView').then((m) => ({ default: m.DeepSearchView }))
);

export interface SearchViewportRouterProps {
  lang: Lang;
  searchState: NonNullable<SearchState>;
  radarToken: string;
  operatorName: string;
  authSession: AuthSession | null;
  authBusy: boolean;
  authError: string | null;
  favoritedKeys: Set<string>;
  todayClaimedKeys: Set<string>;
  claimBadgesMap: Map<string, ClaimBadgeItem>;
  navIconByHost: Map<string, string>;
  resolveFreshJwt: () => Promise<string | null>;
  onSaveRadarSettings: (token: string, operator: string) => void;
  onLogin: (provider: AuthProvider) => void;
  onRunDeepSearch: (query: string) => void;
  onUpdateDeepMarks: (signalId: number, marks: SearchHitMark[]) => void;
  onRunGithubSearch: (query: string, page: number) => void;
  onJumpToRawPool: (rawQuery: string) => void;
  onToggleFavorite: (card: RadarCard) => void;
  onToggleFavoriteRepo: (repo: RepoTogglePayload) => void;
  onAutoStampCard: (card: RadarCard) => void;
  onToggleTodayStamp: (card: RadarCard) => void;
  onTogglePermanentBadge: (card: RadarCard) => void;
}

export const SearchViewportRouter: React.FC<SearchViewportRouterProps> = ({
  lang,
  searchState,
  radarToken,
  operatorName,
  authSession,
  authBusy,
  authError,
  favoritedKeys,
  todayClaimedKeys,
  claimBadgesMap,
  navIconByHost,
  resolveFreshJwt,
  onSaveRadarSettings,
  onLogin,
  onRunDeepSearch,
  onUpdateDeepMarks,
  onRunGithubSearch,
  onJumpToRawPool,
  onToggleFavorite,
  onToggleFavoriteRepo,
  onAutoStampCard,
  onToggleTodayStamp,
  onTogglePermanentBadge,
}) => {
  if (searchState.mode === 'pool') {
    return (
      <InfiniteCardList
        lang={lang}
        cards={searchState.cards}
        emptyText={`${t(lang, 'emptyPoolPrefix')} "${searchState.query}"`}
        resetKey={`pool:${lang}:${searchState.query}`}
        favoritedKeys={favoritedKeys}
        onToggleFavorite={onToggleFavorite}
        todayClaimedKeys={todayClaimedKeys}
        claimBadgesMap={claimBadgesMap}
        navIconByHost={navIconByHost}
        onAutoStampCard={onAutoStampCard}
        onToggleTodayStamp={onToggleTodayStamp}
        onTogglePermanentBadge={onTogglePermanentBadge}
      />
    );
  }

  if (searchState.mode === 'penetrate') {
    return (
      <DeepSearchView
        lang={lang}
        query={searchState.query}
        loading={searchState.loading}
        error={searchState.error}
        authError={searchState.authError}
        data={searchState.data}
        radarToken={radarToken}
        accessToken={authSession?.access_token}
        authUser={authSession?.user ?? null}
        authBusy={authBusy}
        loginError={authError}
        operatorName={operatorName}
        onSaveToken={onSaveRadarSettings}
        onLogin={onLogin}
        onRefreshAccessToken={resolveFreshJwt}
        onRetry={() => onRunDeepSearch(searchState.query)}
        onUpdateRowMarks={onUpdateDeepMarks}
        publicRawCards={searchState.publicRawCards}
        publicRawTotal={searchState.publicRawTotal}
        publicRawError={searchState.publicRawError}
        onOpenRawPoolTab={onJumpToRawPool}
      />
    );
  }

  return (
    <GithubSearchView
      lang={lang}
      query={searchState.query}
      items={searchState.items}
      total={searchState.total}
      page={searchState.page}
      pages={searchState.pages}
      loading={searchState.loading}
      loadingMore={searchState.loadingMore}
      error={searchState.error}
      accessToken={authSession?.access_token}
      favoritedKeys={favoritedKeys}
      onToggleFavoriteRepo={onToggleFavoriteRepo}
      onRetry={() => onRunGithubSearch(searchState.query, 1)}
      onLoadMore={() => onRunGithubSearch(searchState.query, searchState.page + 1)}
    />
  );
};
