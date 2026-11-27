import React, { useEffect, useRef, useState } from 'react';
import { t } from '../lib/i18n';
import type { ClaimBadgeItem, Lang, RadarCard } from '../types/radar';
import { RadarCardItem } from './RadarCardItem';

const PAGE_SIZE = 25;

interface InfiniteCardListProps {
  lang: Lang;
  cards: RadarCard[];
  emptyText?: string;
  resetKey: string;
  favoritedKeys?: Set<string>;
  onToggleFavorite?: (card: RadarCard) => void;
  todayClaimedKeys?: Set<string>;
  claimBadgesMap?: Map<string, ClaimBadgeItem>;
  navIconByHost?: Map<string, string>;
  onAutoStampCard?: (card: RadarCard) => void;
  onToggleTodayStamp?: (card: RadarCard) => void;
  onTogglePermanentBadge?: (card: RadarCard) => void;
}

export const InfiniteCardList: React.FC<InfiniteCardListProps> = ({
  lang,
  cards,
  emptyText,
  resetKey,
  favoritedKeys,
  onToggleFavorite,
  todayClaimedKeys,
  claimBadgesMap,
  navIconByHost,
  onAutoStampCard,
  onToggleTodayStamp,
  onTogglePermanentBadge,
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [resetKey]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || visibleCount >= cards.length) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(cards.length, prev + PAGE_SIZE));
        }
      },
      { rootMargin: '220px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cards.length, visibleCount]);

  if (cards.length === 0) {
    return (
      <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
        {emptyText ?? t(lang, 'emptyDefault')}
      </div>
    );
  }

  const slice = cards.slice(0, visibleCount);
  const hasMore = visibleCount < cards.length;

  return (
    <div className="p-3 space-y-2.5">
      {slice.map((card) => (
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
        />
      ))}
      {hasMore && (
        <div ref={sentinelRef} className="py-3 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(cards.length, prev + PAGE_SIZE))}
            className="rounded-lg border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer"
            style={{ borderColor: 'var(--line)', background: 'var(--paper)', color: 'var(--muted)' }}
          >
            {t(lang, 'loadMore')} ({t(lang, 'loadedPrefix')} {slice.length} / {cards.length})
          </button>
        </div>
      )}
    </div>
  );
};
