/**
 * Local TypeScript SSOT drop-in for `@laly/contracts`.
 * Grounded 1:1 in `backend-api-spec-v2-final.md` & `architecture-audit-blueprint.md`.
 */

// --- 1. Global Envelope, Pagination & Error Codes ---

export type ApiErrorCode =
  | 'UNAUTHORIZED' | 'FORBIDDEN' | 'VALIDATION_ERROR' | 'CONFLICT'
  | 'QUOTA_EXCEEDED' | 'LAST_ADMIN_PROTECTED' | 'RATE_LIMITED'
  | 'NOT_FOUND' | 'SESSION_REVOKED' | 'DEVICE_REVOKED' | 'INTERNAL_ERROR';

export interface ApiErrorPayload {
  code: ApiErrorCode | (string & {});
  message: string;
  retry_after?: number;
}

export interface ApiPaginationMeta {
  page?: number;
  page_size?: number;
  total?: number;
  pages?: number;
  total_pages?: number;
  offset?: number | null;
  has_prev?: boolean;
  has_more?: boolean;
  has_next?: boolean;
  next_cursor?: string | null;
  max_jump_page?: number | null;
  mode?: 'offset' | 'cursor';
  facets?: Record<string, unknown>;
}

export interface ApiEnvelope<T, M = ApiPaginationMeta> {
  ok: boolean;
  data: T | null;
  meta?: M;
  error?: ApiErrorPayload | null;
}

// --- 2. Preferences Schema v2 (GET / PATCH /account/api/me/preferences) ---

export type OverflowPolicy = 'latest_2000' | 'folder_only' | 'gzip_snapshot';
export type BadgeMode = 'all' | 'important' | 'off';
export type PetActivityLevel = 'quiet' | 'important' | 'all';
export type PetTheme = 'moss' | 'cyan' | 'amber';
export type ClickTargetMode = 'sidepanel' | 'portal';

export interface QuietHoursConfig {
  enabled: boolean;
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface PerChannelRule {
  badge: boolean;
  popup: boolean;
  petCue: boolean;
}

export interface PushMatrixRuleV2 {
  web: boolean;
  extension: boolean;
  telegram: boolean;
  email: boolean;
}

export interface PreferencesWebSidebarItemV2 {
  id: string;
  visible: boolean;
}

export interface PreferencesWebDomainV2 {
  sidebarMenu?: PreferencesWebSidebarItemV2[];
  defaultSearchPenetration?: boolean;
}

export interface PreferencesExtensionChannelsV2 {
  syncOrderToCloud?: boolean;
  hasCustomizedOrder: boolean;
  enabledIds: string[];
  dynamicEnabledIds: string[];
  updatedAt: string;
}

export interface PreferencesBookmarkSyncV2 {
  cloudSyncEnabled: boolean;
  folders?: string[];
  selectedFolderIds?: string[];
  includeTabStash?: boolean;
  overflowPolicy: OverflowPolicy;
  privacyFilter: {
    skipPrivateNetworks: boolean;
    stripSensitiveQuery: boolean;
  };
}

export interface PreferencesPetV2 {
  enabled: boolean;
  muted: boolean;
  paused: boolean;
  activity?: PetActivityLevel;
  activityLevel?: PetActivityLevel;
  theme: PetTheme;
  accessory: string;
}

export interface PreferencesExtensionDomainV2 {
  searchDepthFull: boolean;
  channels: PreferencesExtensionChannelsV2;
  bookmarkSync: PreferencesBookmarkSyncV2;
  pet: PreferencesPetV2;
}

export interface PreferencesNotificationsChannelsV2 {
  web: { enabled: boolean };
  extension: {
    enabled: boolean;
    badgeMode: BadgeMode;
    osNotify: boolean;
    petAlert: boolean;
    clickTarget?: ClickTargetMode;
  };
  email: { enabled: boolean };
  telegram: { enabled: boolean };
}

export interface PreferencesNotificationsDomainV2 {
  telegramBound: boolean;
  overrideEmail: string;
  emailDailyDigestOnly: boolean;
  quietHours: QuietHoursConfig;
  channels: PreferencesNotificationsChannelsV2;
  pushMatrix?: Record<string, PushMatrixRuleV2>;
  perChannelRules?: Record<string, PerChannelRule>;
}

export interface PreferencesV2 {
  version: 2;
  updatedAt: string;
  web?: PreferencesWebDomainV2;
  extension: PreferencesExtensionDomainV2;
  notifications: PreferencesNotificationsDomainV2;
}

// --- 3. Web <-> Extension Bridge Protocol v2 ---

export type BridgeCapabilityV2 =
  | 'side_panel' | 'permissions_read' | 'tab_stash_read' | 'bookmarks_read';

export interface BridgeMarkerV2 {
  version: string;
  protocolVersion: 2;
  capabilities: BridgeCapabilityV2[];
}

export type BridgeAction =
  | 'GET_PERMISSIONS' | 'GET_TAB_STASH' | 'GET_BOOKMARKS_TREE'
  | 'GET_STATUS' | 'ENABLE_CHANNEL' | 'SYNC_USER_CHANNELS' | 'SYNC_NOW';

export type ChromeOptionalPermKey =
  | 'bookmarks' | 'favicon' | 'tabs' | 'tabGroups' | 'notifications';

export type OptionalPermissionsMap = Record<ChromeOptionalPermKey, boolean>;

export interface BridgeTabStashItem {
  id: string;
  title: string;
  url: string;
  addedAt?: string;
}

export interface BridgeTabStashFolder {
  id: string;
  title: string;
  kind: 'bookmark_folder' | 'stash_group';
  count: number;
  items: BridgeTabStashItem[];
}

export interface BridgeTabStashPayload {
  version: 2;
  totalCount: number;
  filteredCount: number;
  folders: BridgeTabStashFolder[];
}

export interface BridgeRequestMessage {
  type: 'LALY_BRIDGE_REQUEST';
  reqId: string;
  action: BridgeAction;
  channelId?: string;
  enabledIds?: string[];
  dynamicEnabledIds?: string[];
  payload?: Record<string, unknown>;
}

export interface BridgeResponseMessage<T = unknown> {
  source?: 'laly-radar-extension';
  type: 'LALY_BRIDGE_RESPONSE';
  reqId: string;
  ok: boolean;
  data?: T;
  error?: string;
}

export interface LalyOpenSidePanelMessage {
  type: 'LALY_OPEN_SIDE_PANEL';
  tab?: string;
  section?: string;
  focusItemId?: string;
}

export interface LalyAuthChangedMessage {
  source?: string;
  type: 'LALY_AUTH_CHANGED';
  loggedIn: boolean;
}

export type LalyPrefsUpdatedDomain = 'web' | 'extension' | 'notifications';

export interface LalyPrefsUpdatedMessage {
  source?: string;
  type: 'LALY_PREFS_UPDATED';
  domain: LalyPrefsUpdatedDomain;
  updatedAt: string;
}

// --- 4. Plugin Pulse v2 (GET /deal/api/plugin/pulse) ---

export interface PluginPulseCountsV2 {
  mustgrab?: number;
  hotspots?: number;
  games?: number;
  tools?: number;
  clues?: number;
  clues_full?: number;
  vendor?: number;
  raw?: number;
  ai_news?: number;
  resets_pending?: number;
  [key: string]: number | undefined;
}

export interface PluginPulseMustGrabHeadItem {
  id?: string | number;
  event_id?: string;
  title?: string;
  display_title?: string;
  category?: string;
  score?: number;
}

export interface PluginPulseHotspotHeadItem {
  id?: string | number;
  key?: string;
  event_id?: string;
  headline?: string;
  entity?: string;
  status?: string;
}

export interface PluginPulseV2 {
  schema_version: string;
  server_time?: string;
  generated_at?: string;
  counts?: PluginPulseCountsV2;
  radar_counts?: PluginPulseCountsV2;
  ai_news?: { total?: number; items?: Array<Record<string, unknown>> };
  resets_pending?: { total?: number; items?: Array<Record<string, unknown>> };
  must_grab_head?: PluginPulseMustGrabHeadItem[];
  hotspot_head?: PluginPulseHotspotHeadItem[];
  deals_latest_cursor?: string | null;
  clues_head_id?: string | number | null;
  etag?: string;
}

// --- 5. Channels Manifest v2 (GET /plugin/channels.json) ---

export type TabGroupIdV2 = 'radar' | 'guides' | 'resources' | 'browser' | 'workspace' | 'games';
export type DynamicChannelTemplate = 'cards' | 'feed' | 'links' | 'embed';
export type NotifyPriority = 'silent' | 'badge' | 'popup';
export type PetCueAction = 'haul' | 'notify' | 'celebrate' | 'feed';
export type PetCueParcelType = 'md' | 'html' | 'img' | 'json' | 'msg' | 'default';
export type PetCueEntryStyle =
  | 'leap_right' | 'left_wall_super_bounce' | 'pinball_bounce'
  | 'hover_drop' | 'leaf_sway' | 'drone_head' | 'parachute';

export interface I18nText {
  zh: string;
  en: string;
}

export interface ChannelPetCue {
  parcel: PetCueParcelType;
  entryStyle: PetCueEntryStyle;
  action: PetCueAction;
}

export interface ChannelMarketAnnouncement {
  id: string;
  level: 'info' | 'warn' | 'update';
  title?: I18nText | string;
  body?: I18nText | string;
  zh: string;
  en: string;
  actionUrl?: string;
  minExtVersion?: string;
  maxExtVersion?: string;
  expiresAt?: string;
  active?: boolean;
  dismissible: boolean;
}

export interface BuiltinChannelOverride {
  labels?: { zh?: string; en?: string };
  descriptions?: { zh?: string; en?: string };
  badge?: 'NEW' | 'HOT' | 'BETA' | '';
  enabled?: boolean;
  defaultEnabled?: boolean;
  supportsNotify?: boolean;
  defaultNotifyLevel?: NotifyPriority;
  defaultPetCue?: ChannelPetCue;
  deprecated?: boolean;
}

export interface DynamicChannelDef {
  id: string;
  group: TabGroupIdV2;
  template: DynamicChannelTemplate;
  minExtVersion: string;
  labels: I18nText;
  descriptions: I18nText;
  badge?: 'NEW' | 'HOT' | 'BETA' | '';
  defaultEnabled: boolean;
  defaultSubTab: string;
  endpoint: string;
  webUrl: string;
  supportsNotify: boolean;
  defaultNotifyLevel: NotifyPriority;
  defaultPetCue?: ChannelPetCue;
  deprecated?: boolean;
}

export interface FeaturedBundle {
  id: string;
  title: I18nText;
  description: I18nText;
  channelIds: string[];
}

export interface ChannelPollIntervals {
  pulseMinutes: number;
  channelsMinutes: number;
}

export interface ChannelsManifestV2 {
  schemaVersion: 1 | 2;
  revision: string;
  prevRevision?: string;
  updatedAt: string;
  minExtensionVersion?: string;
  recommendedExtensionVersion?: string;
  pollIntervals?: ChannelPollIntervals;
  disabledChannels?: string[];
  announcements: ChannelMarketAnnouncement[];
  builtinOverrides: Record<string, BuiltinChannelOverride>;
  dynamicChannels: DynamicChannelDef[];
  featuredBundles: FeaturedBundle[];
}

export type ChannelsManifestV1 = ChannelsManifestV2;

// --- 6. Account & Feed DTOs (v2 Final) ---

export type FavoriteItemType =
  | 'site' | 'deal' | 'repo' | 'post' | 'event'
  | 'relay' | 'ai_vendor' | 'cloud' | 'vps' | 'nav' | 'daily';

export interface FavoriteDtoV2 {
  id?: string;
  target_id?: string;
  item_key?: string;
  item_type: FavoriteItemType;
  source_site?: string;
  title: string;
  url: string;
  meta?: Record<string, unknown>;
  folder?: string;
  note?: string;
  badge?: string;
  route?: string;
  created_at?: string | null;
  updated_at: string;
  deleted_at?: string | null;
}

export type ReminderMode = 'daily' | 'countdown';
export type ReminderChannel = 'web' | 'extension' | 'email' | 'telegram';

export interface ReminderDtoV2 {
  id: string;
  mode: ReminderMode;
  target: string;
  title?: string;
  source?: string;
  source_module?: string;
  due_date?: string;
  target_date?: string;
  time_text?: string;
  trigger_time_cst?: string;
  days_left?: number;
  notify_days_before?: number;
  channels: ReminderChannel[];
  note?: string;
  active: boolean;
  expired?: boolean;
  done_today?: boolean;
  created_at?: string;
}

export type SubscriptionCurrencyV2 = 'CNY' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'HKD' | 'SGD';
export type SubscriptionCycleV2 = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface SubscriptionDtoV2 {
  id: string;
  name: string;
  category: string;
  price: number;
  currency: SubscriptionCurrencyV2;
  cycle: SubscriptionCycleV2;
  cycle_interval: number;
  next_billing_date: string;
  start_date?: string;
  payment_method: string;
  notify_days: number;
  channels: string[];
  auto_renew: boolean;
  active: boolean;
  paid_cycles: number;
  logo_url?: string;
  url?: string;
  note?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ClaimsResponseV2 {
  today: string;
  today_claimed_keys: string[];
  logs: Record<string, string[]>;
  badges: string[];
}

export type NotificationKind =
  | 'reminder' | 'must_grab' | 'deal' | 'reset' | 'ai_news'
  | 'subscription' | 'dynamic' | 'hotspot' | 'claim' | 'system' | 'ticket';

export interface NotificationDtoV2 {
  id: string | number;
  dedupe_key?: string;
  dedupeKey?: string;
  kind: NotificationKind;
  channel_id?: string;
  channelId?: string;
  important?: boolean;
  title: string;
  body: string;
  target_url?: string;
  targetUrl?: string;
  target_tab?: string;
  targetTab?: string;
  is_read?: boolean;
  read?: boolean;
  created_at?: string;
  createdAt?: string;
}

export interface NotificationsUnreadDtoV2 {
  unread_count?: number;
  unreadCount?: number;
  latest_id?: string | number;
  latestRevision?: string;
  digestItems?: NotificationDtoV2[];
  items?: NotificationDtoV2[];
}

export type FollowTargetType = 'ai_news_event' | 'reset_product' | 'github_repo';

export interface FollowsResponseV2 {
  ai_news_events: string[];
  reset_products: string[];
  github_repos: string[];
}

export type AuthorizedDeviceClientTypeV2 = 'web' | 'extension';

export interface AuthorizedDeviceDtoV2 {
  id: string;
  name: string;
  client_type: AuthorizedDeviceClientTypeV2;
  version?: string;
  last_seen_at: string;
  current: boolean;
}

export interface BlogFeedTermV2 {
  id?: string;
  slug?: string;
  name?: string;
  displayName?: string;
  metadata?: { name?: string };
  spec?: { displayName?: string; slug?: string };
}

export interface BlogFeedItemV2 {
  id?: string;
  post_id?: string;
  slug?: string;
  title: string;
  summary?: string;
  excerpt?: string;
  url?: string;
  permalink?: string;
  published_at?: string;
  publishedAt?: string;
  publishTime?: string;
  created_at?: string;
  author?: string;
  author_name?: string;
  views?: number;
  visit?: number;
  pinned?: boolean;
  is_guide?: boolean;
  categories?: Array<string | BlogFeedTermV2>;
  tags?: Array<string | BlogFeedTermV2>;
}

export interface BlogFeedResponseV2 {
  items: BlogFeedItemV2[];
  total?: number;
  page?: number;
  page_size?: number;
  has_next?: boolean;
  source?: string;
}
