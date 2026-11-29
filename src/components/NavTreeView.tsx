import React, { useEffect, useState } from 'react';
import { ExternalLink, ChevronRight, Star } from 'lucide-react';
import { matchesNavTokens } from '../adapters/goNav';
import type { NavTreeGroup } from '../adapters/navBootstrap';
import { formatVendorInitial, openExternalUrl } from '../lib/format';
import { t, translateFuliTag } from '../lib/i18n';
import type { BadgeTone, Lang, RadarCard } from '../types/radar';

interface NavTreeViewProps {
  lang: Lang;
  groups: NavTreeGroup[];
  activeTag: string;
  quickFilter: string;
  favoritedKeys?: Set<string>;
  onToggleFavorite?: (card: RadarCard) => void;
}

function navBadgeClass(tone?: BadgeTone): string {
  switch (tone) {
    case 'accent':
      return 'laly-badge laly-badge-accent';
    case 'warn':
      return 'laly-badge laly-badge-warn';
    case 'danger':
      return 'laly-badge laly-badge-danger';
    case 'blue':
      return 'laly-badge laly-badge-blue';
    case 'purple':
      return 'laly-badge laly-badge-purple';
    default:
      return 'laly-badge laly-badge-muted';
  }
}

const SiteIcon: React.FC<{ title: string; iconUrl?: string }> = ({ title, iconUrl }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [iconUrl]);

  if (!iconUrl || failed) {
    return (
      <span
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold"
        style={{ background: 'var(--soft)', color: 'var(--accent)' }}
      >
        {formatVendorInitial(title)}
      </span>
    );
  }

  return (
    <img
      src={iconUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-6 w-6 shrink-0 rounded-md object-cover border"
      style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
    />
  );
};

export const NavSiteRow: React.FC<{
  lang: Lang;
  card: RadarCard;
  favorited?: boolean;
  onToggleFavorite?: (card: RadarCard) => void;
  showCardBadges?: boolean;
}> = ({ lang, card, favorited = false, onToggleFavorite, showCardBadges = false }) => {
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    openExternalUrl(card.url);
  };

  return (
    <a
      href={card.url || '#'}
      onClick={handleClick}
      className="group flex items-start gap-2.5 px-3 py-2 border-t transition-colors hover:bg-[var(--soft)]"
      style={{ borderColor: 'var(--line)' }}
    >
      <SiteIcon title={card.title} iconUrl={card.iconUrl} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-[12.5px] font-semibold group-hover:underline">
            {card.title}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {onToggleFavorite && card.favKey && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleFavorite(card);
                }}
                title={favorited ? t(lang, 'favoriteRemove') : t(lang, 'favoriteAdd')}
                aria-label={favorited ? t(lang, 'favoriteRemove') : t(lang, 'favoriteAdd')}
                className="inline-flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer hover:bg-[var(--bg)]"
                style={{ color: favorited ? '#d97706' : 'var(--muted)' }}
              >
                <Star className={`h-3.5 w-3.5 ${favorited ? 'fill-current' : ''}`} />
              </button>
            )}
            <ExternalLink
              className="h-3 w-3 shrink-0 opacity-45 group-hover:opacity-100"
              style={{ color: 'var(--accent)' }}
            />
          </div>
        </div>
        {card.summary && (
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug" style={{ color: 'var(--muted)' }}>
            {card.summary}
          </p>
        )}
        {showCardBadges ? (
          card.badges.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {card.badges.slice(0, 4).map((b, idx) => (
                <span key={`${card.id}:nb:${idx}`} className={navBadgeClass(b.tone)}>
                  {b.text}
                </span>
              ))}
            </div>
          )
        ) : (
          (card.filterKeys.tags?.length ?? 0) > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {card.filterKeys.tags!.slice(0, 4).map((tag) => (
                <span key={tag} className="laly-badge laly-badge-muted">
                  {translateFuliTag(tag, lang)}
                </span>
              ))}
            </div>
          )
        )}
      </div>
    </a>
  );
};

export const NavTreeView: React.FC<NavTreeViewProps> = ({
  lang,
  groups,
  activeTag,
  quickFilter,
  favoritedKeys,
  onToggleFavorite,
}) => {
  const q = quickFilter.trim().toLowerCase();

  const filteredGroups = groups
    .map((g) => {
      const matched = g.cards.filter((c) => {
        if (activeTag !== 'all' && !(c.filterKeys.tags ?? []).includes(activeTag)) return false;
        if (q && !matchesNavTokens(c.searchText, q)) return false;
        return true;
      });
      return {
        category: g.category,
        cards: matched,
        rawCount: g.cards.length,
      };
    })
    .filter((g) => g.cards.length > 0);

  if (filteredGroups.length === 0) {
    return (
      <div className="p-8 text-center text-[12px]" style={{ color: 'var(--muted)' }}>
        {t(lang, 'emptyNavTree')}
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2.5">
      {filteredGroups.map((g, idx) => (
        <details
          key={g.category.id}
          open={idx === 0 || activeTag !== 'all' || Boolean(q)}
          className="rounded-xl border overflow-hidden group"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <summary className="flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer select-none list-none hover:bg-[var(--soft)]">
            <div className="flex items-center gap-1.5 min-w-0">
              <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-90" />
              <span className="truncate text-[13px] font-bold">{g.category.name}</span>
            </div>
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              {g.cards.length === g.rawCount ? g.rawCount : `${g.cards.length}/${g.rawCount}`}
            </span>
          </summary>
          <div>
            {g.cards.map((card) => (
              <NavSiteRow
                key={card.id}
                lang={lang}
                card={card}
                favorited={Boolean(card.favKey && favoritedKeys?.has(card.favKey))}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </details>
      ))}
    </div>
  );
};
