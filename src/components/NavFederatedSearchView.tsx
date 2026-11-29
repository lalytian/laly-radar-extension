import React from 'react';
import { AlertTriangle, Globe, Loader2, Sparkles } from 'lucide-react';
import { t } from '../lib/i18n';
import type { Lang, RadarCard } from '../types/radar';
import { NavSiteRow } from './NavTreeView';

interface NavFederatedSearchViewProps {
  lang: Lang;
  query: string;
  goCards: RadarCard[];
  fuliCards: RadarCard[];
  goLoading: boolean;
  goDegradedMessage?: string | null;
  onRetryGoSearch?: () => void;
  favoritedKeys?: Set<string>;
  onToggleFavorite?: (card: RadarCard) => void;
}

export const NavFederatedSearchView: React.FC<NavFederatedSearchViewProps> = ({
  lang,
  query,
  goCards,
  fuliCards,
  goLoading,
  goDegradedMessage,
  onRetryGoSearch,
  favoritedKeys,
  onToggleFavorite,
}) => {
  const totalHits = goCards.length + fuliCards.length;

  return (
    <div className="p-3 space-y-2.5">
      {goDegradedMessage && (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{
            background: 'var(--warn-bg)',
            borderColor: 'var(--line)',
            color: 'var(--warn-fg)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{goDegradedMessage}</span>
          </div>
          {onRetryGoSearch && (
            <button
              type="button"
              onClick={onRetryGoSearch}
              className="shrink-0 rounded border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{
                background: 'var(--paper)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              {t(lang, 'navGoDegradedRetry')}
            </button>
          )}
        </div>
      )}

      {goLoading && (
        <div
          className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{
            background: 'var(--soft)',
            borderColor: 'var(--line)',
            color: 'var(--accent)',
          }}
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          <span>{t(lang, 'navGoSearching')}</span>
        </div>
      )}

      {goCards.length > 0 && (
        <section
          className="rounded-xl border overflow-hidden"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <header
            className="flex items-center justify-between gap-2 px-3 py-2"
            style={{ background: 'var(--soft)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate text-[12.5px] font-bold">
                {t(lang, 'navGoSearchSection')}
              </span>
            </div>
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums"
              style={{ background: 'var(--paper)', color: 'var(--accent)' }}
            >
              {goCards.length}
            </span>
          </header>
          <div>
            {goCards.map((card) => (
              <NavSiteRow
                key={card.id}
                lang={lang}
                card={card}
                showCardBadges
                favorited={Boolean(card.favKey && favoritedKeys?.has(card.favKey))}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}

      {fuliCards.length > 0 && (
        <section
          className="rounded-xl border overflow-hidden"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <header
            className="flex items-center justify-between gap-2 px-3 py-2"
            style={{ background: 'var(--bg)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate text-[12.5px] font-bold">
                {t(lang, 'navFuliSearchSection')}
              </span>
            </div>
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums"
              style={{ background: 'var(--soft)', color: 'var(--accent)' }}
            >
              {fuliCards.length}
            </span>
          </header>
          <div>
            {fuliCards.map((card) => (
              <NavSiteRow
                key={card.id}
                lang={lang}
                card={card}
                showCardBadges
                favorited={Boolean(card.favKey && favoritedKeys?.has(card.favKey))}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}

      {!goLoading && totalHits === 0 && (
        <div
          className="rounded-xl border p-8 text-center text-[12px]"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--muted)',
          }}
        >
          {t(lang, 'emptyPoolPrefix')} “{query.trim()}”
        </div>
      )}
    </div>
  );
};
