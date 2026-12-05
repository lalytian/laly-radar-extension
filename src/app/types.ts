import type React from 'react';
import type { QuickActionTarget } from '../components/CardQuickActionModal';
import type {
  FilterTogglePill,
  SortOption,
  SubTabOption,
} from '../components/FilterControls';
import type { FilterChip, Lang, MainTabId, RadarCard } from '../types/radar';

export interface AsyncSlot<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export function emptySlot<T>(): AsyncSlot<T> {
  return { data: null, loading: false, error: null };
}

export function isSlotStale(slot: AsyncSlot<{ fetchedAt: number }>, ttlMs: number): boolean {
  if (slot.error) return false;
  if (!slot.data) return true;
  return Date.now() - slot.data.fetchedAt >= ttlMs;
}

export interface UiTouchedFlags {
  activeTab: boolean;
  enabledTabs: boolean;
  subTabs: Set<MainTabId>;
  searchEngine: boolean;
  searchCollapsed: boolean;
  tabsCollapsed: boolean;
  filtersCollapsed: boolean;
  langPref: boolean;
  dealSort: boolean;
  blogSort: boolean;
  trendingSort: boolean;
  radarToken: boolean;
  operatorName: boolean;
  authSession: boolean;
  favorites: boolean;
  navSiteFavIds: boolean;
  claims: boolean;
  dismissedUpdateVersion: boolean;
  updateInfo: boolean;
}

export function createInitialUiTouchedFlags(): UiTouchedFlags {
  return {
    activeTab: false,
    enabledTabs: false,
    subTabs: new Set<MainTabId>(),
    searchEngine: false,
    searchCollapsed: false,
    tabsCollapsed: false,
    filtersCollapsed: false,
    langPref: false,
    dealSort: false,
    blogSort: false,
    trendingSort: false,
    radarToken: false,
    operatorName: false,
    authSession: false,
    favorites: false,
    navSiteFavIds: false,
    claims: false,
    dismissedUpdateVersion: false,
    updateInfo: false,
  };
}

export type ExternalDrawerIntent = {
  drawer: 'account' | 'notifications' | 'catalog' | 'translate';
  seq: number;
} | null;

export type QuickActionModalState = {
  mode: 'reminder' | 'report';
  target: QuickActionTarget;
} | null;

export interface GoSearchState {
  query: string;
  cards: RadarCard[];
  loading: boolean;
  degradedMessage: string | null;
}

export interface FilterConfig {
  subTabs?: SubTabOption[];
  activeSubTab?: string;
  onSelectSubTab?: (key: string) => void;
  sortOptions?: SortOption[];
  activeSort?: string;
  onSelectSort?: (key: string) => void;
  primaryChips?: FilterChip[];
  activePrimary?: string;
  onSelectPrimary?: (key: string) => void;
  primaryAllLabel?: string;
  primaryAllCount?: number;
  hidePrimaryAll?: boolean;
  secondaryChips?: FilterChip[];
  activeSecondary?: string;
  onSelectSecondary?: (key: string) => void;
  secondaryLabel?: string;
  togglePills?: FilterTogglePill[];
  quickPlaceholder: string;
}

export interface ActiveMetaSummary {
  fetchedAt: number | null;
  loading: boolean;
  error: string | null;
}

export interface AppRefreshContext {
  activeTab: MainTabId;
  enabledTabs: MainTabId[];
  subTabs: Record<MainTabId, string>;
  lang: Lang;
  ensureCurrentTabLoaded: (
    tab: MainTabId,
    currentSubTab: string,
    forceRefresh?: boolean,
    targetLang?: Lang
  ) => void;
}

export type SlotSetter<T> = React.Dispatch<React.SetStateAction<AsyncSlot<T>>>;

export interface AiNewsFavoritePayload {
  favKey: string;
  title: string;
  url?: string;
  summary?: string;
}
