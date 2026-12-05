import { DEFAULT_ENABLED_TABS } from './tabRegistry';

export const ACCOUNT_PREFERENCES_URL = 'https://lalyvip.com/account/api/me/preferences';
export const USER_PREFS_STORAGE_KEY = 'laly_radar_user_prefs_v1';
export const PENDING_PANEL_INTENT_KEY = 'laly_pending_panel_intent_v1';

export type PanelTargetSection =
  | 'permissions'
  | 'notifications'
  | 'market'
  | 'pet'
  | 'account'
  | 'translate';

export interface PendingPanelIntent {
  source?: string;
  targetTab?: string;
  targetSection?: PanelTargetSection;
  focusItemId?: string;
  ts: number;
}

export type BadgeMode = 'all' | 'important' | 'off';
export type PetActivityLevel = 'quiet' | 'important' | 'all';
export type PetTheme = 'moss' | 'cyan' | 'amber';
export type OverflowPolicy = 'latest_2000' | 'folder_only' | 'gzip_snapshot';
export type ClickTargetMode = 'sidepanel' | 'portal';
export type ChromeOptionalPermKey =
  | 'bookmarks'
  | 'favicon'
  | 'tabs'
  | 'tabGroups'
  | 'notifications';

export type OptionalPermissionsMap = Record<ChromeOptionalPermKey, boolean>;

export interface PerChannelRule {
  badge: boolean;
  popup: boolean;
  petCue: boolean;
}

export interface QuietHoursConfig {
  enabled: boolean;
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface UserPreferences {
  version: number;
  updatedAt: string;
  searchDepthFull: boolean;
  channels: {
    syncOrderToCloud: boolean;
    hasCustomizedOrder: boolean;
    enabledIds: string[];
    dynamicEnabledIds: string[];
    updatedAt: string;
  };
  bookmarkSync: {
    cloudSyncEnabled: boolean;
    selectedFolderIds: string[];
    includeTabStash: boolean;
    overflowPolicy: OverflowPolicy;
    privacyFilter: {
      skipPrivateNetworks: boolean;
      stripSensitiveQuery: boolean;
    };
  };
  notifications: {
    telegramBound: boolean;
    overrideEmail: string;
    emailDailyDigestOnly: boolean;
    quietHours: QuietHoursConfig;
    channels: {
      web: { enabled: boolean };
      extension: {
        enabled: boolean;
        badgeMode: BadgeMode;
        osNotify: boolean;
        petAlert: boolean;
        clickTarget: ClickTargetMode;
      };
      email: { enabled: boolean };
      telegram: { enabled: boolean };
    };
    perChannelRules: Record<string, PerChannelRule>;
  };
  pet: {
    enabled: boolean;
    muted: boolean;
    paused: boolean;
    activityLevel: PetActivityLevel;
    theme: PetTheme;
    accessory: string;
  };
}

export const DEFAULT_PER_CHANNEL_RULES: Record<string, PerChannelRule> = {
  deals: { badge: true, popup: false, petCue: true },
  reset: { badge: true, popup: true, petCue: true },
  relays: { badge: false, popup: false, petCue: false },
  reminders: { badge: true, popup: true, petCue: true },
  ai_news: { badge: true, popup: false, petCue: true },
  trending: { badge: true, popup: false, petCue: false },
  rankings: { badge: true, popup: false, petCue: false },
  claims: { badge: false, popup: false, petCue: true },
  bookmarks: { badge: false, popup: false, petCue: true },
  'tab-stash': { badge: false, popup: false, petCue: true },
  'tab-freezer': { badge: false, popup: false, petCue: true },
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  version: 2,
  updatedAt: '',
  searchDepthFull: false,
  channels: {
    syncOrderToCloud: true,
    hasCustomizedOrder: false,
    enabledIds: [...DEFAULT_ENABLED_TABS],
    dynamicEnabledIds: [],
    updatedAt: '',
  },
  bookmarkSync: {
    cloudSyncEnabled: false,
    selectedFolderIds: [],
    includeTabStash: true,
    overflowPolicy: 'latest_2000',
    privacyFilter: {
      skipPrivateNetworks: true,
      stripSensitiveQuery: true,
    },
  },
  notifications: {
    telegramBound: false,
    overrideEmail: '',
    emailDailyDigestOnly: true,
    quietHours: {
      enabled: false,
      start: '23:00',
      end: '08:00',
    },
    channels: {
      web: { enabled: true },
      extension: {
        enabled: true,
        badgeMode: 'all',
        osNotify: false,
        petAlert: true,
        clickTarget: 'sidepanel',
      },
      email: { enabled: false },
      telegram: { enabled: false },
    },
    perChannelRules: { ...DEFAULT_PER_CHANNEL_RULES },
  },
  pet: {
    enabled: true,
    muted: false,
    paused: false,
    activityLevel: 'important',
    theme: 'moss',
    accessory: 'none',
  },
};

function sanitizeHHMM(raw: unknown, fallback: string): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
}

function sanitizeRuleMap(raw: unknown): Record<string, PerChannelRule> {
  const result: Record<string, PerChannelRule> = {};
  for (const [k, v] of Object.entries(DEFAULT_PER_CHANNEL_RULES)) {
    result[k] = { ...v };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  for (const [channelId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const obj = val as Record<string, unknown>;
    const base = result[channelId] ?? { badge: true, popup: false, petCue: true };
    result[channelId] = {
      badge: typeof obj.badge === 'boolean' ? obj.badge : base.badge,
      popup: typeof obj.popup === 'boolean' ? obj.popup : base.popup,
      petCue: typeof obj.petCue === 'boolean' ? obj.petCue : base.petCue,
    };
  }
  return result;
}

export function sanitizeUserPreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return structuredClone(DEFAULT_USER_PREFERENCES);
  }
  const top = raw as Record<string, unknown>;
  const obj = (
    top.data && typeof top.data === 'object' && !Array.isArray(top.data) ? top.data : top
  ) as Record<string, unknown>;
  const ext = (
    obj.extension && typeof obj.extension === 'object' && !Array.isArray(obj.extension)
      ? obj.extension
      : obj
  ) as Record<string, unknown>;

  const hasNestedExt = Boolean(
    obj.extension && typeof obj.extension === 'object' && !Array.isArray(obj.extension)
  );
  const ch = (
    ext.channels && typeof ext.channels === 'object'
      ? ext.channels
      : !hasNestedExt && obj.channels && typeof obj.channels === 'object'
        ? obj.channels
        : {}
  ) as Record<string, unknown>;
  const bm = (
    ext.bookmarkSync && typeof ext.bookmarkSync === 'object'
      ? ext.bookmarkSync
      : obj.bookmarkSync && typeof obj.bookmarkSync === 'object'
        ? obj.bookmarkSync
        : {}
  ) as Record<string, unknown>;
  const pf = (
    bm.privacyFilter && typeof bm.privacyFilter === 'object' ? bm.privacyFilter : {}
  ) as Record<string, unknown>;
  const rawNotif =
    obj.notifications && typeof obj.notifications === 'object' && !Array.isArray(obj.notifications)
      ? obj.notifications
      : ext.notifications;
  const notif = (rawNotif && typeof rawNotif === 'object' ? rawNotif : {}) as Record<
    string,
    unknown
  >;
  const qh = (
    notif.quietHours && typeof notif.quietHours === 'object' ? notif.quietHours : {}
  ) as Record<string, unknown>;
  const nch = (
    notif.channels && typeof notif.channels === 'object' ? notif.channels : {}
  ) as Record<string, unknown>;
  const nWeb = (nch.web && typeof nch.web === 'object' ? nch.web : {}) as Record<string, unknown>;
  const rawExtCh =
    nch.extension && typeof nch.extension === 'object'
      ? nch.extension
      : nch.plugin && typeof nch.plugin === 'object'
        ? nch.plugin
        : {};
  const nExt = rawExtCh as Record<string, unknown>;
  const nEmail = (
    nch.email && typeof nch.email === 'object' ? nch.email : {}
  ) as Record<string, unknown>;
  const nTg = (
    nch.telegram && typeof nch.telegram === 'object' ? nch.telegram : {}
  ) as Record<string, unknown>;
  const pet = (
    ext.pet && typeof ext.pet === 'object'
      ? ext.pet
      : obj.pet && typeof obj.pet === 'object'
        ? obj.pet
        : {}
  ) as Record<string, unknown>;

  const overflowPolicy: OverflowPolicy =
    bm.overflowPolicy === 'folder_only'
      ? 'folder_only'
      : bm.overflowPolicy === 'gzip_snapshot'
        ? 'gzip_snapshot'
        : 'latest_2000';

  const rawBadge = nExt.badgeMode;
  const badgeMode: BadgeMode =
    rawBadge === 'important' || rawBadge === 'notifications_only'
      ? 'important'
      : rawBadge === 'off'
        ? 'off'
        : 'all';

  const clickTarget: ClickTargetMode = nExt.clickTarget === 'portal' ? 'portal' : 'sidepanel';

  const rawAct = pet.activityLevel ?? pet.activity;
  const activityLevel: PetActivityLevel =
    rawAct === 'quiet' || rawAct === 'all' ? rawAct : 'important';

  const petTheme: PetTheme =
    pet.theme === 'cyan' || pet.theme === 'amber' ? pet.theme : 'moss';

  const searchDepthVal =
    typeof ext.searchDepthFull === 'boolean'
      ? ext.searchDepthFull
      : typeof obj.searchDepthFull === 'boolean'
        ? obj.searchDepthFull
        : false;
  const folderListRaw = Array.isArray(bm.selectedFolderIds)
    ? bm.selectedFolderIds
    : Array.isArray(bm.folders)
      ? bm.folders
      : [];

  return {
    version:
      typeof obj.version === 'number' && Number.isFinite(obj.version)
        ? Math.max(2, Math.floor(obj.version))
        : 2,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    searchDepthFull: searchDepthVal,
    channels: {
      syncOrderToCloud:
        typeof ch.syncOrderToCloud === 'boolean' ? ch.syncOrderToCloud : true,
      hasCustomizedOrder:
        typeof ch.hasCustomizedOrder === 'boolean' ? ch.hasCustomizedOrder : false,
      enabledIds:
        Array.isArray(ch.enabledIds) && ch.enabledIds.length > 0
          ? Array.from(new Set(ch.enabledIds.map((x) => String(x).trim()).filter(Boolean)))
          : [...DEFAULT_ENABLED_TABS],
      dynamicEnabledIds: Array.isArray(ch.dynamicEnabledIds)
        ? Array.from(new Set(ch.dynamicEnabledIds.map((x) => String(x).trim()).filter(Boolean)))
        : [],
      updatedAt: typeof ch.updatedAt === 'string' ? ch.updatedAt : '',
    },
    bookmarkSync: {
      cloudSyncEnabled:
        typeof bm.cloudSyncEnabled === 'boolean' ? bm.cloudSyncEnabled : false,
      selectedFolderIds: folderListRaw.map((x) => String(x)).filter(Boolean),
      includeTabStash:
        typeof bm.includeTabStash === 'boolean' ? bm.includeTabStash : true,
      overflowPolicy,
      privacyFilter: {
        skipPrivateNetworks:
          typeof pf.skipPrivateNetworks === 'boolean' ? pf.skipPrivateNetworks : true,
        stripSensitiveQuery:
          typeof pf.stripSensitiveQuery === 'boolean' ? pf.stripSensitiveQuery : true,
      },
    },
    notifications: {
      telegramBound: typeof notif.telegramBound === 'boolean' ? notif.telegramBound : false,
      overrideEmail: typeof notif.overrideEmail === 'string' ? notif.overrideEmail.trim() : '',
      emailDailyDigestOnly:
        typeof notif.emailDailyDigestOnly === 'boolean' ? notif.emailDailyDigestOnly : true,
      quietHours: {
        enabled: typeof qh.enabled === 'boolean' ? qh.enabled : false,
        start: sanitizeHHMM(qh.start, '23:00'),
        end: sanitizeHHMM(qh.end, '08:00'),
      },
      channels: {
        web: { enabled: typeof nWeb.enabled === 'boolean' ? nWeb.enabled : true },
        extension: {
          enabled: typeof nExt.enabled === 'boolean' ? nExt.enabled : true,
          badgeMode,
          osNotify: typeof nExt.osNotify === 'boolean' ? nExt.osNotify : false,
          petAlert: typeof nExt.petAlert === 'boolean' ? nExt.petAlert : true,
          clickTarget,
        },
        email: { enabled: typeof nEmail.enabled === 'boolean' ? nEmail.enabled : false },
        telegram: { enabled: typeof nTg.enabled === 'boolean' ? nTg.enabled : false },
      },
      perChannelRules: sanitizeRuleMap(notif.perChannelRules),
    },
    pet: {
      enabled: typeof pet.enabled === 'boolean' ? pet.enabled : true,
      muted: typeof pet.muted === 'boolean' ? pet.muted : false,
      paused: typeof pet.paused === 'boolean' ? pet.paused : false,
      activityLevel,
      theme: petTheme,
      accessory:
        typeof pet.accessory === 'string' && pet.accessory.trim() ? pet.accessory.trim() : 'none',
    },
  };
}

export type DeepPartialPreferences = {
  version?: number;
  updatedAt?: string;
  searchDepthFull?: boolean;
  channels?: Partial<UserPreferences['channels']>;
  bookmarkSync?: Partial<Omit<UserPreferences['bookmarkSync'], 'privacyFilter'>> & {
    privacyFilter?: Partial<UserPreferences['bookmarkSync']['privacyFilter']>;
  };
  notifications?: Partial<Omit<UserPreferences['notifications'], 'quietHours' | 'channels'>> & {
    quietHours?: Partial<QuietHoursConfig>;
    channels?: {
      web?: Partial<UserPreferences['notifications']['channels']['web']>;
      extension?: Partial<UserPreferences['notifications']['channels']['extension']>;
      email?: Partial<UserPreferences['notifications']['channels']['email']>;
      telegram?: Partial<UserPreferences['notifications']['channels']['telegram']>;
    };
  };
  pet?: Partial<UserPreferences['pet']>;
};

export function mergeUserPreferences(
  current: UserPreferences,
  patch: DeepPartialPreferences
): UserPreferences {
  const merged = {
    ...current,
    ...patch,
    updatedAt: patch.updatedAt ?? new Date().toISOString(),
    channels: {
      ...current.channels,
      ...(patch.channels ?? {}),
    },
    bookmarkSync: {
      ...current.bookmarkSync,
      ...(patch.bookmarkSync ?? {}),
      privacyFilter: {
        ...current.bookmarkSync.privacyFilter,
        ...(patch.bookmarkSync?.privacyFilter ?? {}),
      },
    },
    notifications: {
      ...current.notifications,
      ...(patch.notifications ?? {}),
      quietHours: {
        ...current.notifications.quietHours,
        ...(patch.notifications?.quietHours ?? {}),
      },
      channels: {
        web: {
          ...current.notifications.channels.web,
          ...(patch.notifications?.channels?.web ?? {}),
        },
        extension: {
          ...current.notifications.channels.extension,
          ...(patch.notifications?.channels?.extension ?? {}),
        },
        email: {
          ...current.notifications.channels.email,
          ...(patch.notifications?.channels?.email ?? {}),
        },
        telegram: {
          ...current.notifications.channels.telegram,
          ...(patch.notifications?.channels?.telegram ?? {}),
        },
      },
      perChannelRules: {
        ...current.notifications.perChannelRules,
        ...(patch.notifications?.perChannelRules ?? {}),
      },
    },
    pet: {
      ...current.pet,
      ...(patch.pet ?? {}),
    },
  };
  return sanitizeUserPreferences(merged);
}

function parseMinutesOfDay(hhmm: string): number | null {
  const m = hhmm.match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Checks whether `now` falls inside configured quiet hours (inclusive of start, exclusive of end).
 * Supports both cross-midnight windows (e.g. 23:00-08:00) and same-day windows (e.g. 12:30-14:00).
 */
export function isInQuietHours(quietHours: QuietHoursConfig, now: Date = new Date()): boolean {
  if (!quietHours.enabled) return false;
  const startMin = parseMinutesOfDay(quietHours.start);
  const endMin = parseMinutesOfDay(quietHours.end);
  if (startMin === null || endMin === null || startMin === endMin) {
    return false;
  }
  const curMin = now.getHours() * 60 + now.getMinutes();
  if (startMin < endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  return curMin >= startMin || curMin < endMin;
}
