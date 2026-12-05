import React, { useEffect, useRef, useState } from 'react';
import { t } from '../lib/i18n';
import type { ClaimBadgeItem, Lang, RadarCard } from '../types/radar';
import { RadarCardItem } from './RadarCardItem';

const PAGE_SIZE = 25;

import type { ResetVoteEntry } from '../lib/resetEnhancements';

interface InfiniteCardListProps {
  lang: Lang;
  cards: RadarCard[];
  emptyText?: string;
  resetKey: string;
  serverHasMore?: boolean;
  loadingMore?: boolean;
  serverTotalCount?: number;
  onLoadMore?: () => void;
  favoritedKeys?: Set<string>;
  onToggleFavorite?: (card: RadarCard) => void;
  todayClaimedKeys?: Set<string>;
  claimBadgesMap?: Map<string, ClaimBadgeItem>;
  navIconByHost?: Map<string, string>;
  onAutoStampCard?: (card: RadarCard) => void;
  onToggleTodayStamp?: (card: RadarCard) => void;
  onTogglePermanentBadge?: (card: RadarCard) => void;
  onQuickRemind?: (card: RadarCard) => void;
  onQuickReport?: (card: RadarCard) => void;
  resetVoteMap?: Record<string, ResetVoteEntry>;
  onResetVote?: (eventId: string, vote: 'yes' | 'no') => void;
  disableClientPaging?: boolean;
  footer?: React.ReactNode;
}

export const InfiniteCardList = React.memo<InfiniteCardListProps>(({
  lang,
  cards,
  emptyText,
  resetKey,
  serverHasMore,
  loadingMore,
  serverTotalCount,
  onLoadMore,
  favoritedKeys,
  onToggleFavorite,
  todayClaimedKeys,
  claimBadgesMap,
  navIconByHost,
  onAutoStampCard,
  onToggleTodayStamp,
  onTogglePermanentBadge,
  onQuickRemind,
  onQuickReport,
  resetVoteMap,
  onResetVote,
  disableClientPaging = false,
  footer,
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const prevLoadingMoreRef = useRef(false);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [resetKey]);

  useEffect(() => {
    if (prevLoadingMoreRef.current && !loadingMore) {
      setVisibleCount((prev) => Math.min(cards.length, prev + PAGE_SIZE));
    }
    prevLoadingMoreRef.current = Boolean(loadingMore);
  }, [loadingMore, cards.length]);

  useEffect(() => {
    const el = sentinelRef.current;
    const hasMore = visibleCount < cards.length || Boolean(serverHasMore);
    if (!el || !hasMore) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (visibleCount < cards.length) {
          setVisibleCount((prev) => Math.min(cards.length, prev + PAGE_SIZE));
        } else if (serverHasMore && !loadingMore && onLoadMore) {
          onLoadMore();
        }
      },
      { rootMargin: '260px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cards.length, visibleCount, serverHasMore, loadingMore, onLoadMore]);

  if (cards.length === 0) {
    return (
      <div className="p-3 space-y-2.5">
        <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
          {emptyText ?? t(lang, 'emptyDefault')}
        </div>
        {footer}
      </div>
    );
  }

  const slice = disableClientPaging ? cards : cards.slice(0, visibleCount);
  const hasMore =
    !disableClientPaging && (visibleCount < cards.length || Boolean(serverHasMore));
  const displayTotal = Math.max(serverTotalCount ?? cards.length, cards.length);

  const handleLoadMoreClick = () => {
    if (visibleCount < cards.length) {
      setVisibleCount((prev) => Math.min(cards.length, prev + PAGE_SIZE));
    } else if (serverHasMore && !loadingMore && onLoadMore) {
      onLoadMore();
    }
  };

  return (
    <div className="p-3 space-y-2.5">
      {slice.map((card) => {
        const resetEventId = card.id.startsWith('reset:')
          ? card.id.slice('reset:'.length)
          : '';
        return (
          <RadarCardItem
            key={card.id}
            lang={lang}
            card={card}
            favorited={Boolean(card.favKey && favoritedKeys?.has(card.favKey))}
            onToggleFavorite={onToggleFavorite}
            todayClaimedKeys={todayClaimedKeys}
            claimBadgesMap={claimBadgesMap}
            navIconByHost={navIconByHost}
            onAutoStampCard={onAutoStampCard}
            onToggleTodayStamp={onToggleTodayStamp}
            onTogglePermanentBadge={onTogglePermanentBadge}
            onQuickRemind={onQuickRemind}
            onQuickReport={onQuickReport}
            resetVoteState={resetEventId && resetVoteMap ? resetVoteMap[resetEventId] : undefined}
            onResetVote={onResetVote}
          />
        );
      })}
      {hasMore && (
        <div ref={sentinelRef} className="py-3 text-center">
          <button
            type="button"
            disabled={Boolean(loadingMore) && visibleCount >= cards.length}
            onClick={handleLoadMoreClick}
            className="rounded-lg border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer disabled:opacity-60"
            style={{ borderColor: 'var(--line)', background: 'var(--paper)', color: 'var(--muted)' }}
          >
            {loadingMore && visibleCount >= cards.length
              ? lang === 'zh'
                ? '正在加载更多...'
                : 'Loading more...'
              : `${t(lang, 'loadMore')} (${t(lang, 'loadedPrefix')} ${slice.length} / ${displayTotal})`}
          </button>
        </div>
      )}
      {footer}
    </div>
  );
});

InfiniteCardList.displayName = 'InfiniteCardList';
