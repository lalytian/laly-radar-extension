import { useMemo } from 'react';
import type { AiHotspotsHours } from '../adapters/aiHotspots';
import type { DealQuickMode } from '../adapters/deals';
import {
  getRawPoolChannelLabel,
  RAW_POOL_CHANNELS,
  type RawPoolChannel,
  type RawPoolHours,
  type RawPoolStage,
} from '../adapters/rawPool';
import type { SortOption, SubTabOption } from '../components/FilterControls';
import { DEAL_SORT_LABELS, t } from '../lib/i18n';
import type { DealSortMode, FilterChip, Lang } from '../types/radar';
import type { FilterConfig } from './types';
import type { AppDataSlotsController } from './useAppDataSlots';
import type { AppFiltersController } from './useAppFilters';

export interface UseDealsFilterConfigOptions {
  lang: Lang;
  sub: string;
  dealSort: DealSortMode;
  filters: AppFiltersController;
  dataSlots: AppDataSlotsController;
  onSelectSubTab: (sub: string) => void;
  onSelectDealSort: (nextSort: string) => void;
}

export function useDealsFilterConfig({
  lang,
  sub,
  dealSort,
  filters,
  dataSlots,
  onSelectSubTab,
  onSelectDealSort,
}: UseDealsFilterConfigOptions): FilterConfig {
  const {
    dealsClues,
    dealsGames,
    dealsTools,
    dealsMustGrab,
    radarCounts,
    aiHotspots,
    rawPool,
  } = dataSlots;

  const {
    aiHotspotsHours,
    setAiHotspotsHours,
    aiHotspotsEntity,
    setAiHotspotsEntity,
    rawPoolChannel,
    setRawPoolChannel,
    rawPoolStage,
    setRawPoolStage,
    rawPoolHours,
    setRawPoolHours,
    setRawPoolPage,
    setRawPoolCursor,
    setRawPoolCursorStack,
    dealCategory,
    setDealCategory,
    dealQuickMode,
    setDealQuickMode,
    setDealsCluesPage,
  } = filters;

  return useMemo(() => {
    const subTabsList: SubTabOption[] = [
      {
        key: 'must_grab',
        label: t(lang, 'dealsMustGrabTab'),
        count: dealsMustGrab.data?.totalCount ?? radarCounts?.mustgrab,
      },
      {
        key: 'ai_hotspots',
        label: t(lang, 'dealsAiHotspotsTab'),
        count:
          aiHotspots.data?.badgeCount ??
          aiHotspots.data?.items.length ??
          radarCounts?.hotspots,
      },
      {
        key: 'clues',
        label: t(lang, 'dealsCluesTab'),
        count:
          dealsClues.data?.totalCount ??
          radarCounts?.clues ??
          dealsGames.data?.byPool?.clues ??
          dealsTools.data?.byPool?.clues,
      },
      {
        key: 'games',
        label: t(lang, 'dealsGamesTab'),
        count:
          dealsGames.data?.totalCount ??
          radarCounts?.games ??
          dealsClues.data?.byPool?.games ??
          dealsTools.data?.byPool?.games,
      },
      {
        key: 'tools',
        label: t(lang, 'dealsToolsTab'),
        count:
          dealsTools.data?.totalCount ??
          radarCounts?.tools ??
          dealsClues.data?.byPool?.tools ??
          dealsGames.data?.byPool?.tools,
      },
      {
        key: 'ai_daily',
        label: lang === 'zh' ? '每日免费领' : 'Daily Free',
      },
      {
        key: 'raw',
        label: t(lang, 'dealsRawTab'),
        count: rawPool.data?.meta.total ?? dealsClues.data?.rawPoolTotal ?? radarCounts?.raw,
      },
    ];

    if (sub === 'ai_daily') {
      return {
        subTabs: subTabsList,
        activeSubTab: 'ai_daily',
        onSelectSubTab,
        quickPlaceholder: lang === 'zh' ? '筛选每日免费领…' : 'Filter daily free…',
      };
    }

    if (sub === 'ai_hotspots') {
      const entityCounts = new Map<string, number>();
      for (const item of aiHotspots.data?.items ?? []) {
        if (!item.entity) continue;
        entityCounts.set(item.entity, (entityCounts.get(item.entity) ?? 0) + 1);
      }
      const entityChips: FilterChip[] = Array.from(entityCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([entity, count]) => ({
          key: entity,
          label: entity,
          count,
        }));
      const hoursOptions: SortOption[] = [
        { key: '24', label: t(lang, 'aiHotspotsHours24') },
        { key: '48', label: t(lang, 'aiHotspotsHours48') },
        { key: '72', label: t(lang, 'aiHotspotsHours72') },
        { key: '168', label: t(lang, 'aiHotspotsHours168') },
      ];
      return {
        subTabs: subTabsList,
        activeSubTab: 'ai_hotspots',
        onSelectSubTab,
        sortOptions: hoursOptions,
        activeSort: String(aiHotspotsHours),
        onSelectSort: (val: string) => {
          const parsed = Number(val);
          if (parsed === 24 || parsed === 48 || parsed === 72 || parsed === 168) {
            setAiHotspotsHours(parsed as AiHotspotsHours);
          }
        },
        primaryChips: entityChips,
        activePrimary: aiHotspotsEntity,
        onSelectPrimary: setAiHotspotsEntity,
        primaryAllLabel: t(lang, 'allLabel'),
        primaryAllCount: aiHotspots.data?.items.length,
        quickPlaceholder: t(lang, 'aiHotspotsPlaceholder'),
      };
    }

    if (sub === 'raw') {
      const byChannel = rawPool.data?.meta.by_channel;
      const channelChips: FilterChip[] = RAW_POOL_CHANNELS.map((ch) => ({
        key: ch,
        label: getRawPoolChannelLabel(ch, lang),
        count:
          byChannel && typeof byChannel[ch] === 'number'
            ? byChannel[ch]
            : (rawPool.data?.cards ?? []).filter((c) => c.filterKeys.status === ch).length,
      }));
      const stageChips: FilterChip[] = [
        {
          key: 'raw_only',
          label: t(lang, 'rawPoolStageRawOnly'),
          count: rawPool.data?.meta.raw_only_total ?? 0,
        },
        {
          key: 'refined',
          label: t(lang, 'rawPoolStageRefined'),
          count: rawPool.data?.meta.refined_total ?? 0,
        },
      ];
      const hoursOptions: SortOption[] = [
        { key: '0', label: t(lang, 'rawPoolHoursAll') },
        { key: '24', label: t(lang, 'rawPoolHours24') },
        { key: '72', label: t(lang, 'rawPoolHours72') },
        { key: '168', label: t(lang, 'rawPoolHours168') },
        { key: '720', label: t(lang, 'rawPoolHours720') },
      ];
      return {
        subTabs: subTabsList,
        activeSubTab: 'raw',
        onSelectSubTab,
        sortOptions: hoursOptions,
        activeSort: String(rawPoolHours),
        onSelectSort: (val: string) => {
          setRawPoolPage(1);
          setRawPoolCursor('');
          setRawPoolCursorStack({});
          setRawPoolHours(Number(val) as RawPoolHours);
        },
        primaryChips: channelChips,
        activePrimary: rawPoolChannel || 'all',
        onSelectPrimary: (k: string) => {
          setRawPoolPage(1);
          setRawPoolCursor('');
          setRawPoolCursorStack({});
          setRawPoolChannel(k === 'all' ? '' : (k as RawPoolChannel));
        },
        primaryAllLabel: t(lang, 'rawPoolAllChannels'),
        primaryAllCount: rawPool.data?.total ?? rawPool.data?.meta.total,
        secondaryChips: stageChips,
        activeSecondary: rawPoolStage || 'all',
        onSelectSecondary: (k: string) => {
          setRawPoolPage(1);
          setRawPoolCursor('');
          setRawPoolCursorStack({});
          setRawPoolStage(k === 'all' ? '' : (k as RawPoolStage));
        },
        secondaryLabel: t(lang, 'rawPoolStagePrefix'),
        quickPlaceholder: t(lang, 'rawPoolPlaceholder'),
      };
    }

    const activeData =
      sub === 'must_grab'
        ? dealsMustGrab.data
        : sub === 'games'
          ? dealsGames.data
          : sub === 'tools'
            ? dealsTools.data
            : dealsClues.data;
    const sortLabels = DEAL_SORT_LABELS[lang];
    const sortOptions: SortOption[] = [
      { key: 'newest', label: sortLabels.newest },
      { key: 'score', label: sortLabels.score },
      { key: 'expires', label: sortLabels.expires },
      { key: 'server', label: sortLabels.server },
    ];
    const quickChips: FilterChip[] | undefined =
      sub === 'clues'
        ? [
            { key: 'freebie', label: t(lang, 'dealQuickFreebie'), count: 0 },
            { key: 'social', label: t(lang, 'dealQuickSocial'), count: 0 },
            { key: 'has_code', label: t(lang, 'dealQuickHasCode'), count: 0 },
          ]
        : undefined;
    return {
      subTabs: subTabsList,
      activeSubTab: sub,
      onSelectSubTab,
      sortOptions,
      activeSort: dealSort,
      onSelectSort: onSelectDealSort,
      primaryChips: activeData?.categoryChips ?? [],
      activePrimary: dealCategory,
      onSelectPrimary: (k: string) => {
        setDealsCluesPage(1);
        setDealCategory(k);
      },
      primaryAllLabel:
        sub === 'games' || sub === 'tools' ? t(lang, 'allLabel') : t(lang, 'allCategories'),
      primaryAllCount: activeData?.totalCount,
      secondaryChips: quickChips,
      activeSecondary: dealQuickMode === 'all' ? 'all' : dealQuickMode,
      onSelectSecondary: (k: string) => {
        setDealsCluesPage(1);
        setDealQuickMode(k === 'all' ? 'all' : (k as DealQuickMode));
      },
      secondaryLabel: t(lang, 'dealQuickPrefix'),
      quickPlaceholder: t(lang, 'quickPlaceholderDeals'),
    };
  }, [
    lang,
    sub,
    dealSort,
    dealsClues.data,
    dealsGames.data,
    dealsTools.data,
    dealsMustGrab.data,
    radarCounts,
    aiHotspots.data,
    rawPool.data,
    aiHotspotsHours,
    aiHotspotsEntity,
    rawPoolChannel,
    rawPoolStage,
    rawPoolHours,
    dealCategory,
    dealQuickMode,
    onSelectSubTab,
    onSelectDealSort,
    setAiHotspotsHours,
    setAiHotspotsEntity,
    setRawPoolChannel,
    setRawPoolStage,
    setRawPoolHours,
    setRawPoolPage,
    setRawPoolCursor,
    setRawPoolCursorStack,
    setDealCategory,
    setDealQuickMode,
    setDealsCluesPage,
  ]);
}
