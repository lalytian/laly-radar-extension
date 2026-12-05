import type { PanelTargetSection } from '../lib/preferences';

export const ALARM_NAME = 'laly-radar-poll';
export const CHANNELS_ALARM_NAME = 'laly-channels-poll';
export const REMINDER_ALARM_NAME = 'laly-reminders-check';
export const CHANNELS_LAST_CHECKED_KEY = 'laly_channels_last_checked_v1';

export const PULSE_URL = 'https://lalyvip.com/deal/api/plugin/pulse';
export const PULSE_ETAG_KEY = 'laly_pulse_etag_v1';
export const RADAR_COUNTS_CACHE_KEY = 'cache:v1:deals:counts';
export const SEEN_KEY = 'laly_badge_seen_ids';
export const LATEST_KEY = 'laly_badge_latest_ids';
export const MUST_GRAB_UNSEEN_KEY = 'laly_must_grab_unseen_count_v1';
export const AI_HOTSPOTS_ETAG_KEY = 'laly_ai_hotspots_etag_v1';
export const AI_HOTSPOTS_SEEN_KEY = 'laly_ai_hotspots_seen_keys_v1';
export const AI_HOTSPOTS_LATEST_KEY = 'laly_ai_hotspots_latest_keys_v1';
export const AI_HOTSPOTS_UNSEEN_KEY = 'laly_ai_hotspots_unseen_count_v1';
export const CLUES_HEAD_KEY = 'laly_deals_latest_head_id';
export const DEALS_BACKOFF_UNTIL_KEY = 'laly_deals_backoff_until_v1';
export const CWS_PENDING_UPDATE_KEY = 'laly_cws_pending_update_v1';
export const UI_PREFS_KEY = 'laly_radar_ui_prefs';
export const AUTH_SESSION_KEY = 'laly_radar_auth_session';

export const VALID_TARGET_SECTIONS = new Set<PanelTargetSection>([
  'permissions',
  'notifications',
  'market',
  'pet',
  'account',
]);
