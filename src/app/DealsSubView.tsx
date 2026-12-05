import React from 'react';
import type { AiHotspotsResult } from '../adapters/aiHotspots';
import { isDealsPagedSubTab, type DealsResult } from '../adapters/deals';
import type { RawPoolDisplayLang, RawPoolResult } from '../adapters/rawPool';
import { AiHotspotsView } from '../components/AiHotspotsView';
import type { QuickActionTarget } from '../components/CardQuickActionModal';
import { DailyClaimsView } from '../components/DailyClaimsView';
import { InfiniteCardList } from '../components/InfiniteCardList';
import { PaginationBar } from '../components/PaginationBar';
import { openExternalUrl } from '../lib/format';
import { t } from '../lib/i18n';
import type { PageSizeOption } from '../lib/pagination';
import type { ClaimBadgeItem, Lang, RadarCard } from '../types/radar';
import type { AsyncSlot } from './types';

export interface DealsSubViewProps {
  lang: Lang;
  dealsSubTab: string;
  aiHotspots: AsyncSlot<AiHotspotsResult>;
  filteredAiHotspots: AiHotspotsResult['items'];
  aiHotspotsIncludeDead: boolean;
  onToggleIncludeDead: () => void;
  dailyFallbackCards: RadarCard[];
  dealsClues: AsyncSlot<DealsResult>;
  dealsGames: AsyncSlot<DealsResult>;
  dealsTools: AsyncSlot<DealsResult>;
  dealsCluesQuerySig: string;
  debouncedDealQuery: string;
  rawPool: AsyncSlot<RawPoolResult>;
  rawPoolQuerySig: string;
  rawPoolPage: number;
  rawPoolPageSize: PageSizeOption;
  rawPoolDisplayLang: RawPoolDisplayLang;
  onSetRawPoolLangOverride: (lang: RawPoolDisplayLang) => void;
  quickFilter: string;
  onJumpToRawPool: (q: string) => void;
  filteredCards: RadarCard[];
  listResetKey: string;
  favoritedKeys: Set<string>;
  todayClaimedKeys: Set<string>;
  claimBadgesMap: Map<string, ClaimBadgeItem>;
  navIconByHost: Map<string, string>;
  onToggleFavorite: (card: RadarCard) => void;
  onAutoStampCard: (card: RadarCard) => void;
  onToggleTodayStamp: (card: RadarCard) => void;
  onTogglePermanentBadge: (card: RadarCard) => void;
  onQuickRemind: (target: QuickActionTarget) => void;
  onQuickReport: (target: QuickActionTarget) => void;
  onDealsCluesPageChange: (page: number) => void;
  onDealsCluesPageSizeChange: (size: PageSizeOption) => void;
  onRawPoolPageChange: (page: number) => void;
  onRawPoolNextCursor: () => void;
  onRawPoolPrevCursor: () => void;
  onRawPoolPageSizeChange: (size: PageSizeOption) => void;
}

export const DealsSubView: React.FC<DealsSubViewProps> = ({
  lang,
  dealsSubTab,
  aiHotspots,
  filteredAiHotspots,
  aiHotspotsIncludeDead,
  onToggleIncludeDead,
  dailyFallbackCards,
  dealsClues,
  dealsGames,
  dealsTools,
  dealsCluesQuerySig,
  debouncedDealQuery,
  rawPool,
  rawPoolQuerySig,
  rawPoolPage,
  rawPoolPageSize,
  rawPoolDisplayLang,
  onSetRawPoolLangOverride,
  quickFilter,
  onJumpToRawPool,
  filteredCards,
  listResetKey,
  favoritedKeys,
  todayClaimedKeys,
  claimBadgesMap,
  navIconByHost,
  onToggleFavorite,
  onAutoStampCard,
  onToggleTodayStamp,
  onTogglePermanentBadge,
  onQuickRemind,
  onQuickReport,
  onDealsCluesPageChange,
  onDealsCluesPageSizeChange,
  onRawPoolPageChange,
  onRawPoolNextCursor,
  onRawPoolPrevCursor,
  onRawPoolPageSizeChange,
}) => {
  if (dealsSubTab === 'ai_daily') {
    return (
      <DailyClaimsView
        lang={lang}
        fallbackCards={dailyFallbackCards}
        todayClaimedKeys={todayClaimedKeys}
        claimBadgesMap={claimBadgesMap}
        navIconByHost={navIconByHost}
        onToggleStampCard={onToggleTodayStamp}
        onTogglePermanentCard={onTogglePermanentBadge}
        onQuickRemind={onQuickRemind}
        onQuickReport={onQuickReport}
      />
    );
  }

  if (dealsSubTab === 'ai_hotspots' && aiHotspots.data) {
    return (
      <AiHotspotsView
        lang={lang}
        items={filteredAiHotspots}
        totalItems={aiHotspots.data.items.length}
        badgeCount={aiHotspots.data.badgeCount}
        from304={aiHotspots.data.from304}
        includeDead={aiHotspotsIncludeDead}
        onToggleIncludeDead={onToggleIncludeDead}
      />
    );
  }

  const isDealsPaged = isDealsPagedSubTab(dealsSubTab);
  const activeDealsPagedSlot =
    dealsSubTab === 'games' ? dealsGames : dealsSubTab === 'tools' ? dealsTools : dealsClues;
  const isDealsPagedSynced =
    isDealsPaged && activeDealsPagedSlot.data?.querySignature === dealsCluesQuerySig;
  const isDealsRaw = dealsSubTab === 'raw';
  const isDealsRawSynced =
    isDealsRaw &&
    Boolean(
      rawPool.data &&
        rawPool.data.querySignature === rawPoolQuerySig &&
        rawPool.data.pagination.page === rawPoolPage &&
        rawPool.data.pagination.page_size === rawPoolPageSize
    );

  const showRawDeepDigBanner =
    isDealsPagedSynced &&
    Boolean(debouncedDealQuery) &&
    (activeDealsPagedSlot.data?.rawPoolHits ?? 0) > 0 &&
    ((activeDealsPagedSlot.data?.matchedTotal ?? 0) <= 15 ||
      (activeDealsPagedSlot.data?.rawPoolHits ?? 0) >
        (activeDealsPagedSlot.data?.matchedTotal ?? 0));

  return (
    <>
      {showRawDeepDigBanner && (
        <div
          className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-[11.5px]"
          style={{
            background: 'var(--soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          <button
            type="button"
            onClick={() => onJumpToRawPool(quickFilter.trim())}
            className="min-w-0 flex-1 text-left font-semibold cursor-pointer hover:underline"
          >
            {t(lang, 'rawPoolHintPrefix')} {activeDealsPagedSlot.data?.rawPoolHits}{' '}
            {t(lang, 'rawPoolHintSuffix')}
          </button>
          <a
            href={`https://lalyvip.com/deal/?tab=raw&q=${encodeURIComponent(quickFilter.trim())}`}
            onClick={(e) => {
              e.preventDefault();
              openExternalUrl(
                `https://lalyvip.com/deal/?tab=raw&q=${encodeURIComponent(quickFilter.trim())}`
              );
            }}
            className="shrink-0 rounded border px-1.5 py-0.5 text-[10.5px] font-medium hover:opacity-80"
            style={{
              background: 'var(--paper)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            {t(lang, 'rawPoolOpenWeb')}
          </a>
        </div>
      )}
      {isDealsRaw && (
        <div
          className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-lg border px-2 py-1 text-[11px]"
          style={{
            background: 'var(--soft)',
            borderColor: 'var(--line)',
          }}
        >
          <div className="flex shrink-0 items-center gap-1">
            <span className="mr-0.5 text-[10.5px]" style={{ color: 'var(--muted)' }}>
              {t(lang, 'rawPoolLangLabel')}
            </span>
            {(
              [
                ['zh', t(lang, 'rawPoolLangZh')],
                ['en', t(lang, 'rawPoolLangEn')],
                ['orig', t(lang, 'rawPoolLangOrig')],
              ] as const
            ).map(([mode, label]) => {
              const active = rawPoolDisplayLang === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  data-testid={`raw-lang-${mode}`}
                  onClick={() => onSetRawPoolLangOverride(mode)}
                  className="rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors"
                  style={
                    active
                      ? {
                          background: 'var(--accent)',
                          borderColor: 'var(--accent)',
                          color: '#fff',
                        }
                      : {
                          background: 'var(--paper)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
          {((rawPool.data?.meta.translated_zh_total ?? 0) > 0 ||
            (rawPool.data?.meta.translated_en_total ?? 0) > 0) && (
            <span
              className="truncate text-[10.5px] tabular-nums"
              style={{ color: 'var(--muted)' }}
            >
              {lang === 'zh'
                ? `${t(lang, 'rawPoolTranslatedStat')} ${(rawPool.data?.meta.translated_zh_total ?? 0).toLocaleString()} 中 · ${(rawPool.data?.meta.translated_en_total ?? 0).toLocaleString()} EN`
                : `${(rawPool.data?.meta.translated_zh_total ?? 0).toLocaleString()} ZH · ${(rawPool.data?.meta.translated_en_total ?? 0).toLocaleString()} EN`}
            </span>
          )}
        </div>
      )}
      <InfiniteCardList
        lang={lang}
        cards={filteredCards}
        resetKey={listResetKey}
        disableClientPaging={isDealsPaged || isDealsRaw}
        footer={
          isDealsPagedSynced && activeDealsPagedSlot.data ? (
            <PaginationBar
              lang={lang}
              pagination={activeDealsPagedSlot.data.pagination}
              loading={activeDealsPagedSlot.loading}
              itemCount={filteredCards.length}
              onPageChange={onDealsCluesPageChange}
              onPageSizeChange={onDealsCluesPageSizeChange}
            />
          ) : isDealsRawSynced && rawPool.data ? (
            <PaginationBar
              lang={lang}
              pagination={rawPool.data.pagination}
              loading={rawPool.loading}
              itemCount={filteredCards.length}
              onPageChange={onRawPoolPageChange}
              onNextCursor={onRawPoolNextCursor}
              onPrevCursor={onRawPoolPrevCursor}
              onPageSizeChange={onRawPoolPageSizeChange}
            />
          ) : undefined
        }
        favoritedKeys={favoritedKeys}
        onToggleFavorite={onToggleFavorite}
        todayClaimedKeys={todayClaimedKeys}
        claimBadgesMap={claimBadgesMap}
        navIconByHost={navIconByHost}
        onAutoStampCard={onAutoStampCard}
        onToggleTodayStamp={onToggleTodayStamp}
        onTogglePermanentBadge={onTogglePermanentBadge}
        onQuickRemind={(card) =>
          onQuickRemind({ id: card.id, title: card.title, url: card.url, sourceModule: 'deals' })
        }
        onQuickReport={(card) =>
          onQuickReport({
            id: card.id,
            title: card.title,
            url: card.url,
            sourceModule: 'deals',
            targetType: 'deal',
          })
        }
      />
    </>
  );
};
