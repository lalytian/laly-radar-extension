import type {
  ApiEnvelope,
  ApiErrorCode,
  ApiErrorPayload,
  ApiPaginationMeta,
  BlogFeedItemV2,
  BlogFeedResponseV2,
  FavoriteDtoV2,
  FavoriteItemType,
} from './contracts';

export type {
  ApiEnvelope,
  ApiErrorCode,
  ApiErrorPayload,
  ApiPaginationMeta,
  BlogFeedItemV2,
  BlogFeedResponseV2,
  FavoriteDtoV2,
  FavoriteItemType,
};

export type AuthProvider = 'google' | 'github';
export type AuthRole = 'user' | 'admin';

export interface AuthUser {
  id: string;
  display_name: string;
  email?: string | null;
  avatar_url?: string | null;
  role: AuthRole;
  providers?: AuthProvider[];
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_at: number; // epoch ms
  user: AuthUser;
}

export type Lang = 'zh' | 'en';
export type LangPref = 'auto' | Lang;
export type DealSortMode = 'newest' | 'score' | 'expires' | 'server';
export type BlogSortMode = 'newest' | 'views' | 'pinned';
export type TrendingSortMode = 'delta24h' | 'delta7d' | 'stars' | 'newest';
export type ClaimBadgeMode = 'daily' | 'claimed' | 'permanent';
export type ClaimSourceTab = 'deals' | 'ai-cn' | 'ai-global' | 'cloud-cn' | 'cloud-global';

export interface ClaimLogItem {
  claim_key: string;
  claim_date: string; // YYYY-MM-DD (local date)
  source_tab: ClaimSourceTab | '';
  title: string;
  vendor: string;
  url: string;
  created_at?: string | null;
  updated_at: string;
  deleted_at?: string | null;
}

export interface ClaimBadgeItem {
  claim_key: string;
  badge_mode: ClaimBadgeMode;
  source_tab: ClaimSourceTab | '';
  title: string;
  vendor: string;
  url: string;
  created_at?: string | null;
  updated_at: string;
  deleted_at?: string | null;
}

export interface FavoriteItem extends FavoriteDtoV2 {
  item_key: string;
  source_site: string;
}

export interface TrendingRepoItem {
  id: string;
  full_name: string;
  description: string;
  aiSummary?: string;
  homepage?: string;
  html_url: string;
  language?: string;
  topics: string[];
  stars: number;
  delta24h: number | null;
  delta72h: number | null;
  delta7d: number | null;
  enteredAt: number;
  observedAt: number;
  stale?: boolean;
  searchText: string;
}

export interface NoteImageMeta {
  id: string;
  mimeType: string;
  width: number;
  height: number;
  size: number;
  createdAt: number;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  images?: NoteImageMeta[];
  createdAt: number;
  updatedAt: number;
}

export type MainTabId =
  | 'deals'
  | 'ai-news'
  | 'reset'
  | 'trending'
  | 'rankings'
  | 'ai-cn'
  | 'ai-global'
  | 'cloud-cn'
  | 'cloud-global'
  | 'relays'
  | 'nav'
  | 'blog'
  | 'bookmarks'
  | 'tab-stash'
  | 'tab-freezer'
  | 'ip-check'
  | 'qr-shortlink'
  | 'totp-calc'
  | 'notes'
  | 'saved'
  | 'subscriptions'
  | 'wooden-fish'
  | 'weapon-forge'
  | 'gold-mines'
  | 'game-mall';

export type SearchEngineId =
  | 'pool'
  | 'penetrate'
  | 'google'
  | 'baidu'
  | 'bing'
  | 'ddg'
  | 'github';

export type SearchMarkType =
  | 'reviewed'
  | 'useful'
  | 'false_lead'
  | 'follow_up'
  | 'pinned';

export interface SearchHitMark {
  id?: number;
  signal_id: number;
  mark_type: SearchMarkType;
  note?: string | null;
  marked_by?: string;
  created_at?: string;
}

export type PoolLayerKey = 'raw_signals' | 'primary_filtered_pool' | 'classified_pool';

export interface PoolHitRow {
  id: number;
  signal_id: number;
  title?: string;
  body_excerpt?: string;
  source_key?: string;
  legacy_ref?: string;
  l0_l1_stage?: string;
  filter_status?: string;
  drop_reason?: string;
  primary_track?: string;
  region?: string;
  event_type?: string;
  evidence_level?: string;
  url?: string;
  created_at?: string;
  marks: SearchHitMark[];
}

export interface PoolLayerResult {
  count_hint?: number;
  rows: PoolHitRow[];
  error?: string;
}

export interface DeepSearchPublicSummary {
  offers_matched?: number;
  specs_matched?: number;
  hint?: string;
  error?: string;
}

export interface DeepSearchResponse {
  query: string;
  mode: 'public' | 'penetrated';
  user?: string;
  public_summary?: DeepSearchPublicSummary;
  total: number;
  marked_total: number;
  layers: Record<PoolLayerKey, PoolLayerResult>;
}

export type BadgeTone =
  | 'accent'
  | 'warn'
  | 'muted'
  | 'blue'
  | 'danger'
  | 'purple';

export interface CardBadge {
  text: string;
  tone?: BadgeTone;
}

export interface DetailBlock {
  label: string;
  text: string;
}

export interface PricingTable {
  headers: string[];
  rows: string[][];
}

export interface RadarCard {
  id: string;
  title: string;
  vendor?: string;
  badges: CardBadge[];
  summary?: string;
  metaLine?: string;
  warningText?: string;
  detailBlocks?: DetailBlock[];
  pricingTable?: PricingTable;
  url?: string;
  iconUrl?: string;
  createdAt?: string;
  expiresAt?: string;
  expired?: boolean;
  pinned?: boolean;
  views?: number;
  score?: number;
  clicks?: number;
  categoryId?: number;
  categoryName?: string;
  navSiteId?: number;
  favKey?: string;
  claimKey?: string;
  claimSourceTab?: ClaimSourceTab;
  filterKeys: {
    category?: string;
    pool?: string;
    subcat?: string;
    boards?: string[];
    kind?: string;
    status?: string;
    tags?: string[];
    daily?: boolean;
    rec?: boolean;
    noCard?: boolean;
    hasFree?: boolean;
    renewSame?: boolean;
    oldUserOk?: boolean;
    provisionType?: string;
    gate?: string;
    zeroTrap?: boolean;
    cnAccess?: boolean;
    noKeepalive?: boolean;
    commercial?: boolean;
  };
  searchText: string;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  offset: number | null;
  has_prev: boolean;
  has_more: boolean;
  has_next?: boolean;
  next_cursor?: string | null;
  max_jump_page?: number | null;
  mode?: 'offset' | 'cursor';
}

export interface FilterChip {
  key: string;
  label: string;
  count: number;
  tone?: BadgeTone;
}

export interface GithubRepoItem {
  id?: number;
  full_name: string;
  description?: string | null;
  translatedDesc?: string | null;
  stargazers_count: number;
  language?: string | null;
  html_url: string;
  topics?: string[];
  tracked?: boolean;
}

export type SearchState =
  | null
  | {
      mode: 'pool';
      query: string;
      cards: RadarCard[];
      sourceLabel: string;
      notice?: string;
    }
  | {
      mode: 'github';
      query: string;
      total: number;
      page: number;
      pages: number;
      items: GithubRepoItem[];
      loading: boolean;
      loadingMore: boolean;
      error?: string;
    }
  | {
      mode: 'penetrate';
      query: string;
      loading: boolean;
      error?: string;
      authError?: boolean;
      data?: DeepSearchResponse;
      publicRawCards?: RadarCard[];
      publicRawTotal?: number;
      publicRawError?: string;
    };
