import { storageGet, storageSet } from './cache';
import type { JumpStyle, PetFileType } from '../features/pet-mover/types';
import { JUMP_STYLES } from '../features/pet-mover/types';
import { isValidMainTabId, type TabGroupId } from './tabRegistry';
import type {
  BuiltinChannelOverride,
  ChannelMarketAnnouncement,
  ChannelPetCue,
  ChannelPollIntervals,
  ChannelsManifestV1,
  ChannelsManifestV2,
  DynamicChannelDef,
  DynamicChannelTemplate,
  FeaturedBundle,
  NotifyPriority,
  PetCueAction,
} from '../types/contracts';

export type {
  BuiltinChannelOverride,
  ChannelMarketAnnouncement,
  ChannelPetCue,
  ChannelPollIntervals,
  ChannelsManifestV1,
  ChannelsManifestV2,
  DynamicChannelDef,
  DynamicChannelTemplate,
  FeaturedBundle,
  NotifyPriority,
  PetCueAction,
};

export const CHANNELS_MANIFEST_URL = 'https://lalyvip.com/plugin/channels.json';
export const CHANNELS_MANIFEST_LKG_KEY = 'laly_channels_manifest_lkg_v1';
export const CHANNELS_MANIFEST_ETAG_KEY = 'laly_channels_manifest_etag_v1';
export const CHANNELS_SEEN_DYNAMIC_IDS_KEY = 'laly_channels_seen_dynamic_ids_v1';
export const CHANNELS_DISMISSED_ANN_KEY = 'laly_channels_dismissed_ann_v1';
export const DYNAMIC_ENABLED_IDS_KEY = 'laly_radar_dynamic_enabled_ids_v1';

const VALID_GROUPS = new Set<TabGroupId>([
  'radar',
  'guides',
  'resources',
  'browser',
  'workspace',
  'games',
]);
const GROUP_LABEL_MAP: Record<string, TabGroupId> = {
  radar: 'radar',
  '实时雷达': 'radar',
  guides: 'guides',
  '云与算力': 'guides',
  resources: 'resources',
  '资源': 'resources',
  '导航': 'resources',
  '追踪': 'resources',
  browser: 'browser',
  '浏览器': 'browser',
  '工具': 'browser',
  workspace: 'workspace',
  '个人中心': 'workspace',
  '我的': 'workspace',
  games: 'games',
  '解压': 'games',
};
const VALID_TEMPLATES = new Set<DynamicChannelTemplate>(['cards', 'feed', 'links', 'embed']);
const VALID_PARCELS = new Set<PetFileType>(['md', 'html', 'img', 'json', 'msg', 'default']);
const VALID_JUMP_STYLES = new Set<JumpStyle>(JUMP_STYLES);
const VALID_PET_ACTIONS = new Set<PetCueAction>(['haul', 'notify', 'celebrate', 'feed']);
const DYNAMIC_ID_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/;

export function isDynamicChannelId(id: string): boolean {
  const trimmed = String(id ?? '').trim();
  if (!trimmed || isValidMainTabId(trimmed)) return false;
  return DYNAMIC_ID_RE.test(trimmed);
}

/**
 * Compares dotted numeric semver strings (e.g. "1.0.8" vs "1.1.0").
 * Returns <0 if a < b, 0 if equal, >0 if a > b.
 */
export function compareSemver(a: string, b: string): number {
  const pa = String(a ?? '0').trim().replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b ?? '0').trim().replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

export function isAllowedLalyHttpsUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'lalyvip.com' || host === 'halo.lalyvip.com';
  } catch {
    return false;
  }
}

function sanitizePetCue(raw: unknown): ChannelPetCue | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const parcel = VALID_PARCELS.has(obj.parcel as PetFileType) ? (obj.parcel as PetFileType) : 'json';
  const entryStyle = VALID_JUMP_STYLES.has(obj.entryStyle as JumpStyle)
    ? (obj.entryStyle as JumpStyle)
    : 'parachute';
  const action = VALID_PET_ACTIONS.has(obj.action as PetCueAction)
    ? (obj.action as PetCueAction)
    : 'notify';
  return { parcel, entryStyle, action };
}

function sanitizeBadge(raw: unknown): 'NEW' | 'HOT' | 'BETA' | '' | undefined {
  if (raw === 'NEW' || raw === 'HOT' || raw === 'BETA' || raw === '') return raw;
  return undefined;
}

function sanitizeNotifyPriority(raw: unknown): NotifyPriority {
  if (raw === 'popup' || raw === 'silent') return raw;
  return 'badge';
}

function extractBilingualPair(
  raw: unknown,
  fallbackZh = '',
  fallbackEn = ''
): { zh: string; en: string } {
  if (typeof raw === 'string') {
    const s = raw.trim();
    return { zh: s || fallbackZh, en: s || fallbackEn || fallbackZh };
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const zh = typeof obj.zh === 'string' ? obj.zh.trim() : fallbackZh;
    const en = typeof obj.en === 'string' && obj.en.trim() ? obj.en.trim() : fallbackEn || zh;
    return { zh, en };
  }
  return { zh: fallbackZh, en: fallbackEn || fallbackZh };
}

function normalizeDynamicGroup(rawGroup: unknown): TabGroupId | null {
  const s = typeof rawGroup === 'string' ? rawGroup.trim() : '';
  if (!s) return null;
  if (VALID_GROUPS.has(s as TabGroupId)) return s as TabGroupId;
  return GROUP_LABEL_MAP[s] ?? GROUP_LABEL_MAP[s.toLowerCase()] ?? null;
}

export function validateChannelsManifest(raw: unknown): ChannelsManifestV1 | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1 && obj.schemaVersion !== 2) return null;
  if (typeof obj.revision !== 'string' || !obj.revision.trim()) return null;
  const schemaVersion: 1 | 2 = obj.schemaVersion === 2 ? 2 : 1;

  const announcements: ChannelMarketAnnouncement[] = [];
  if (Array.isArray(obj.announcements)) {
    for (const item of obj.announcements) {
      if (!item || typeof item !== 'object') continue;
      const a = item as Record<string, unknown>;
      if (typeof a.id !== 'string' || !a.id.trim()) continue;
      const bodyPair = extractBilingualPair(
        a.body ?? a.title,
        typeof a.zh === 'string' ? a.zh.trim() : '',
        typeof a.en === 'string' ? a.en.trim() : ''
      );
      const zh = (typeof a.zh === 'string' && a.zh.trim()) || bodyPair.zh;
      const en = (typeof a.en === 'string' && a.en.trim()) || bodyPair.en || zh;
      if (!zh) continue;
      if (a.actionUrl && !isAllowedLalyHttpsUrl(String(a.actionUrl))) continue;
      announcements.push({
        id: a.id.trim(),
        level: a.level === 'warn' || a.level === 'update' ? a.level : 'info',
        ...(a.title ? { title: extractBilingualPair(a.title) } : {}),
        ...(a.body ? { body: extractBilingualPair(a.body) } : {}),
        zh,
        en,
        actionUrl: a.actionUrl ? String(a.actionUrl).trim() : undefined,
        minExtVersion: typeof a.minExtVersion === 'string' ? a.minExtVersion.trim() : undefined,
        maxExtVersion: typeof a.maxExtVersion === 'string' ? a.maxExtVersion.trim() : undefined,
        expiresAt: typeof a.expiresAt === 'string' ? a.expiresAt.trim() : undefined,
        ...(typeof a.active === 'boolean' ? { active: a.active } : {}),
        dismissible: typeof a.dismissible === 'boolean' ? a.dismissible : true,
      });
    }
  }

  const builtinOverrides: Record<string, BuiltinChannelOverride> = {};
  if (obj.builtinOverrides && typeof obj.builtinOverrides === 'object' && !Array.isArray(obj.builtinOverrides)) {
    for (const [id, val] of Object.entries(obj.builtinOverrides as Record<string, unknown>)) {
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      const ov = val as Record<string, unknown>;
      const labelsObj = (ov.labels && typeof ov.labels === 'object' ? ov.labels : undefined) as
        | Record<string, unknown>
        | undefined;
      const descObj = (ov.descriptions && typeof ov.descriptions === 'object' ? ov.descriptions : undefined) as
        | Record<string, unknown>
        | undefined;
      builtinOverrides[id] = {
        labels: labelsObj
          ? {
              zh: typeof labelsObj.zh === 'string' ? labelsObj.zh.trim() : undefined,
              en: typeof labelsObj.en === 'string' ? labelsObj.en.trim() : undefined,
            }
          : undefined,
        descriptions: descObj
          ? {
              zh: typeof descObj.zh === 'string' ? descObj.zh.trim() : undefined,
              en: typeof descObj.en === 'string' ? descObj.en.trim() : undefined,
            }
          : undefined,
        badge: sanitizeBadge(ov.badge),
        enabled: typeof ov.enabled === 'boolean' ? ov.enabled : undefined,
        defaultEnabled:
          typeof ov.defaultEnabled === 'boolean'
            ? ov.defaultEnabled
            : typeof ov.enabled === 'boolean'
              ? ov.enabled
              : undefined,
        supportsNotify: typeof ov.supportsNotify === 'boolean' ? ov.supportsNotify : undefined,
        defaultNotifyLevel: ov.defaultNotifyLevel
          ? sanitizeNotifyPriority(ov.defaultNotifyLevel)
          : undefined,
        defaultPetCue: sanitizePetCue(ov.defaultPetCue),
        deprecated: typeof ov.deprecated === 'boolean' ? ov.deprecated : undefined,
      };
    }
  }

  const dynamicChannels: DynamicChannelDef[] = [];
  const seenDyn = new Set<string>();
  if (Array.isArray(obj.dynamicChannels)) {
    for (const item of obj.dynamicChannels) {
      if (!item || typeof item !== 'object') continue;
      const d = item as Record<string, unknown>;
      const id = typeof d.id === 'string' ? d.id.trim() : '';
      if (!isDynamicChannelId(id) || seenDyn.has(id)) continue;
      const resolvedGroup = normalizeDynamicGroup(d.group);
      if (!resolvedGroup) continue;
      if (!VALID_TEMPLATES.has(d.template as DynamicChannelTemplate)) continue;
      if (!isAllowedLalyHttpsUrl(String(d.endpoint ?? ''))) continue;
      if (d.webUrl && !isAllowedLalyHttpsUrl(String(d.webUrl))) continue;

      const labelPair = extractBilingualPair(d.labels ?? d.name);
      const descPair = extractBilingualPair(d.descriptions ?? d.desc);
      if (!labelPair.zh) continue;

      seenDyn.add(id);
      dynamicChannels.push({
        id,
        group: resolvedGroup,
        template: d.template as DynamicChannelTemplate,
        minExtVersion: typeof d.minExtVersion === 'string' && d.minExtVersion.trim() ? d.minExtVersion.trim() : '1.1.0',
        labels: labelPair,
        descriptions: descPair,
        badge: sanitizeBadge(d.badge),
        defaultEnabled: Boolean(d.defaultEnabled),
        defaultSubTab: typeof d.defaultSubTab === 'string' && d.defaultSubTab.trim() ? d.defaultSubTab.trim() : 'all',
        endpoint: String(d.endpoint).trim(),
        webUrl: isAllowedLalyHttpsUrl(String(d.webUrl ?? '')) ? String(d.webUrl).trim() : 'https://lalyvip.com/',
        supportsNotify: typeof d.supportsNotify === 'boolean' ? d.supportsNotify : true,
        defaultNotifyLevel: sanitizeNotifyPriority(d.defaultNotifyLevel),
        defaultPetCue: sanitizePetCue(d.defaultPetCue),
        deprecated: Boolean(d.deprecated),
      });
    }
  }

  const featuredBundles: FeaturedBundle[] = [];
  if (Array.isArray(obj.featuredBundles)) {
    for (const item of obj.featuredBundles) {
      if (!item || typeof item !== 'object') continue;
      const b = item as Record<string, unknown>;
      const id = typeof b.id === 'string' ? b.id.trim() : '';
      if (!id || !Array.isArray(b.channelIds)) continue;
      const titlePair = extractBilingualPair(b.title);
      if (!titlePair.zh) continue;
      const descPair = extractBilingualPair(b.description);
      const channelIds = b.channelIds.map((x) => String(x).trim()).filter(Boolean);
      if (channelIds.length === 0) continue;
      featuredBundles.push({
        id,
        title: titlePair,
        description: descPair,
        channelIds,
      });
    }
  }

  const rawPoll =
    obj.pollIntervals && typeof obj.pollIntervals === 'object' && !Array.isArray(obj.pollIntervals)
      ? (obj.pollIntervals as Record<string, unknown>)
      : null;
  const pollIntervals: ChannelPollIntervals | undefined = rawPoll
    ? {
        pulseMinutes: Math.min(60, Math.max(2, Number(rawPoll.pulseMinutes) || 5)),
        channelsMinutes: Math.min(1440, Math.max(30, Number(rawPoll.channelsMinutes) || 360)),
      }
    : undefined;

  const disabledChannels = Array.isArray(obj.disabledChannels)
    ? Array.from(new Set(obj.disabledChannels.map((x) => String(x).trim()).filter(Boolean)))
    : undefined;

  return {
    schemaVersion,
    revision: obj.revision.trim(),
    ...(typeof obj.prevRevision === 'string' && obj.prevRevision.trim()
      ? { prevRevision: obj.prevRevision.trim() }
      : {}),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    ...(typeof obj.minExtensionVersion === 'string' && obj.minExtensionVersion.trim()
      ? { minExtensionVersion: obj.minExtensionVersion.trim() }
      : {}),
    ...(typeof obj.recommendedExtensionVersion === 'string' &&
    obj.recommendedExtensionVersion.trim()
      ? { recommendedExtensionVersion: obj.recommendedExtensionVersion.trim() }
      : {}),
    ...(pollIntervals ? { pollIntervals } : {}),
    ...(disabledChannels && disabledChannels.length > 0 ? { disabledChannels } : {}),
    announcements,
    builtinOverrides,
    dynamicChannels,
    featuredBundles,
  };
}

export async function loadCachedChannelsManifest(): Promise<ChannelsManifestV1 | null> {
  const cached = await storageGet<unknown>(CHANNELS_MANIFEST_LKG_KEY);
  return validateChannelsManifest(cached);
}

export async function loadEnabledDynamicChannelIds(): Promise<string[]> {
  const saved = await storageGet<unknown>(DYNAMIC_ENABLED_IDS_KEY);
  if (!Array.isArray(saved)) return [];
  return saved.map((x) => String(x).trim()).filter((id) => isDynamicChannelId(id));
}

export async function saveEnabledDynamicChannelIds(ids: string[]): Promise<string[]> {
  const uniq = Array.from(new Set(ids.map((x) => String(x).trim()).filter((id) => isDynamicChannelId(id))));
  await storageSet(DYNAMIC_ENABLED_IDS_KEY, uniq);
  return uniq;
}

export async function loadDismissedAnnouncementIds(): Promise<string[]> {
  const saved = await storageGet<unknown>(CHANNELS_DISMISSED_ANN_KEY);
  return Array.isArray(saved) ? saved.map((x) => String(x)).filter(Boolean) : [];
}

export async function dismissAnnouncementId(id: string): Promise<string[]> {
  const existing = await loadDismissedAnnouncementIds();
  const next = Array.from(new Set([...existing, id]));
  await storageSet(CHANNELS_DISMISSED_ANN_KEY, next);
  return next;
}

export function getCompatibleDynamicChannels(
  manifest: ChannelsManifestV1 | null,
  extVersion: string
): DynamicChannelDef[] {
  if (!manifest) return [];
  const disabledSet = new Set(manifest.disabledChannels ?? []);
  return manifest.dynamicChannels.filter(
    (ch) => !ch.deprecated && !disabledSet.has(ch.id) && compareSemver(extVersion, ch.minExtVersion) >= 0
  );
}

export function getActiveAnnouncements(
  manifest: ChannelsManifestV1 | null,
  extVersion: string,
  dismissedIds: string[],
  now: Date = new Date()
): ChannelMarketAnnouncement[] {
  if (!manifest) return [];
  const dismissedSet = new Set(dismissedIds);
  const nowMs = now.getTime();
  return manifest.announcements.filter((ann) => {
    if (ann.active === false) return false;
    if (dismissedSet.has(ann.id)) return false;
    if (ann.expiresAt) {
      const exp = Date.parse(ann.expiresAt);
      if (Number.isFinite(exp) && exp <= nowMs) return false;
    }
    if (ann.minExtVersion && compareSemver(extVersion, ann.minExtVersion) < 0) return false;
    if (ann.maxExtVersion && compareSemver(extVersion, ann.maxExtVersion) > 0) return false;
    return true;
  });
}

export async function fetchChannelsManifest(opts: {
  force?: boolean;
  extVersion?: string;
} = {}): Promise<{
  manifest: ChannelsManifestV1 | null;
  updated: boolean;
  newDynamicIds: string[];
}> {
  const lkg = await loadCachedChannelsManifest();
  const etag = opts.force ? '' : ((await storageGet<string>(CHANNELS_MANIFEST_ETAG_KEY)) ?? '');
  const extVersion = opts.extVersion ?? '1.2.0';

  try {
    const res = await fetch(CHANNELS_MANIFEST_URL, {
      headers: {
        Accept: 'application/json',
        ...(etag ? { 'If-None-Match': etag } : {}),
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 304) {
      return { manifest: lkg, updated: false, newDynamicIds: [] };
    }
    if (!res.ok) {
      return { manifest: lkg, updated: false, newDynamicIds: [] };
    }

    const raw = (await res.json()) as unknown;
    const validated = validateChannelsManifest(raw);
    if (!validated) {
      return { manifest: lkg, updated: false, newDynamicIds: [] };
    }

    const nextEtag = res.headers?.get?.('etag')?.trim() || validated.revision;
    await storageSet(CHANNELS_MANIFEST_LKG_KEY, validated);
    if (nextEtag) {
      await storageSet(CHANNELS_MANIFEST_ETAG_KEY, nextEtag);
    }

    const seenIdsRaw = await storageGet<unknown>(CHANNELS_SEEN_DYNAMIC_IDS_KEY);
    const seenIds = new Set(Array.isArray(seenIdsRaw) ? seenIdsRaw.map(String) : []);
    const compatIds = getCompatibleDynamicChannels(validated, extVersion).map((c) => c.id);
    const newDynamicIds = seenIds.size === 0 ? compatIds : compatIds.filter((id) => !seenIds.has(id));

    return { manifest: validated, updated: true, newDynamicIds };
  } catch {
    return { manifest: lkg, updated: false, newDynamicIds: [] };
  }
}

export async function markDynamicChannelsSeen(ids: string[]): Promise<void> {
  const existing = await storageGet<unknown>(CHANNELS_SEEN_DYNAMIC_IDS_KEY);
  const merged = Array.from(
    new Set([...(Array.isArray(existing) ? existing.map(String) : []), ...ids])
  );
  await storageSet(CHANNELS_SEEN_DYNAMIC_IDS_KEY, merged);
}
