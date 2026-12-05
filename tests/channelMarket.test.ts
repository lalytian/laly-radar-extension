import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHANNELS_MANIFEST_LKG_KEY,
  CHANNELS_MANIFEST_URL,
  compareSemver,
  fetchChannelsManifest,
  getActiveAnnouncements,
  getCompatibleDynamicChannels,
  isAllowedLalyHttpsUrl,
  validateChannelsManifest,
} from '../src/lib/channelMarket';
import { storageRemove, storageSet } from '../src/lib/cache';

describe('channelMarket — schema validation, semver gate, ETag & announcements', () => {
  afterEach(async () => {
    await storageRemove(CHANNELS_MANIFEST_LKG_KEY);
    vi.unstubAllGlobals();
  });

  it('compares semver strings accurately and enforces strict lalyvip.com HTTPS allowlist', () => {
    expect(compareSemver('1.1.0', '1.0.8')).toBeGreaterThan(0);
    expect(compareSemver('v1.1.0', '1.1.0')).toBe(0);
    expect(compareSemver('1.0.9', '1.1.0')).toBeLessThan(0);

    expect(isAllowedLalyHttpsUrl('https://lalyvip.com/deal/api/plugin/ai-digest')).toBe(true);
    expect(isAllowedLalyHttpsUrl('https://halo.lalyvip.com/apis/posts')).toBe(true);
    expect(isAllowedLalyHttpsUrl('http://lalyvip.com/insecure')).toBe(false);
    expect(isAllowedLalyHttpsUrl('https://evil.com/phish')).toBe(false);
    expect(isAllowedLalyHttpsUrl('javascript:alert(1)')).toBe(false);
  });

  it('validates schema v1, drops unsafe URLs and invalid dynamic channel IDs', () => {
    const valid = validateChannelsManifest({
      schemaVersion: 1,
      revision: '2026-12-02.1',
      updatedAt: '2026-12-02T14:00:00+08:00',
      announcements: [
        {
          id: 'ann-ok',
          level: 'info',
          zh: '新版门户上线',
          en: 'Portal live',
          actionUrl: 'https://lalyvip.com/',
          dismissible: true,
        },
        {
          id: 'ann-bad-url',
          level: 'warn',
          zh: 'Bad',
          actionUrl: 'https://evil.example.com/',
        },
      ],
      builtinOverrides: {
        deals: { badge: 'HOT' },
      },
      dynamicChannels: [
        {
          id: 'dyn-ai-news',
          group: 'radar',
          template: 'feed',
          minExtVersion: '1.1.0',
          labels: { zh: 'AI 晚报', en: 'AI Digest' },
          descriptions: { zh: '每日精选', en: 'Daily' },
          badge: 'NEW',
          defaultEnabled: false,
          defaultSubTab: 'all',
          endpoint: 'https://lalyvip.com/deal/api/plugin/ai-digest',
          webUrl: 'https://lalyvip.com/digest/',
          supportsNotify: true,
          defaultNotifyLevel: 'badge',
          defaultPetCue: { parcel: 'json', entryStyle: 'parachute', action: 'notify' },
        },
        {
          id: 'ai_free_gpu',
          group: 'guides',
          template: 'feed',
          labels: { zh: '免费 GPU 算力', en: 'Free GPU' },
          endpoint: 'https://lalyvip.com/deal/api/catalog/cloud-global',
        },
        {
          id: 'BAD UPPER!',
          group: 'radar',
          template: 'feed',
          labels: { zh: '非法 ID' },
          endpoint: 'https://lalyvip.com/api/test',
        },
        {
          id: 'deals',
          group: 'radar',
          template: 'feed',
          labels: { zh: '内置冲突' },
          endpoint: 'https://lalyvip.com/api/test',
        },
        {
          id: 'dyn-bad-host',
          group: 'radar',
          template: 'feed',
          labels: { zh: '外域非法' },
          endpoint: 'https://attacker.com/data.json',
        },
      ],
      featuredBundles: [
        {
          id: 'bundle-dev',
          title: { zh: '开发者组合', en: 'Dev Pack' },
          description: { zh: '常用开发频道' },
          channelIds: ['deals', 'reset', 'dyn-ai-news'],
        },
      ],
    });

    expect(valid).not.toBeNull();
    expect(valid!.announcements.map((a) => a.id)).toEqual(['ann-ok']);
    expect(valid!.dynamicChannels.map((d) => d.id)).toEqual(['dyn-ai-news', 'ai_free_gpu']);
    expect(valid!.featuredBundles).toHaveLength(1);
    expect(validateChannelsManifest({ schemaVersion: 99, revision: 'x' })).toBeNull();
  });

  it('validates schema v2 pollIntervals, disabledChannels, cards template, and Chinese group labels', () => {
    const v2 = validateChannelsManifest({
      schemaVersion: 2,
      revision: '2026-12-04.1',
      prevRevision: '2026-12-02.1',
      minExtensionVersion: '1.1.0',
      recommendedExtensionVersion: '1.1.0',
      pollIntervals: { pulseMinutes: 10, channelsMinutes: 180 },
      disabledChannels: ['dyn-off'],
      announcements: [
        {
          id: 'ann-v2',
          level: 'update',
          title: { zh: '脉冲轮询上线', en: 'Pulse Live' },
          body: { zh: '省流 90%', en: '90% less traffic' },
          actionUrl: 'https://lalyvip.com/',
        },
      ],
      dynamicChannels: [
        {
          id: 'dyn-cards',
          group: '云与算力',
          template: 'cards',
          labels: { zh: '精选算力', en: 'GPU Picks' },
          endpoint: 'https://lalyvip.com/deal/api/plugin/gpu',
        },
        {
          id: 'dyn-off',
          group: 'radar',
          template: 'feed',
          labels: { zh: '已熔断', en: 'Disabled' },
          endpoint: 'https://lalyvip.com/deal/api/plugin/off',
        },
      ],
    });
    expect(v2).not.toBeNull();
    expect(v2!.schemaVersion).toBe(2);
    expect(v2!.pollIntervals).toEqual({ pulseMinutes: 10, channelsMinutes: 180 });
    expect(v2!.announcements[0].zh).toBe('省流 90%');
    expect(v2!.dynamicChannels[0].group).toBe('guides');
    expect(getCompatibleDynamicChannels(v2, '1.1.0').map((d) => d.id)).toEqual(['dyn-cards']);
  });

  it('filters announcements by version/expiry/dismissed and filters dynamic channels by minExtVersion', () => {
    const manifest = validateChannelsManifest({
      schemaVersion: 1,
      revision: '2026-12-02.2',
      announcements: [
        {
          id: 'a-active',
          level: 'info',
          zh: '适用当前版本',
          minExtVersion: '1.0.8',
          maxExtVersion: '1.2.0',
          expiresAt: '2099-01-01T00:00:00Z',
          dismissible: true,
        },
        {
          id: 'a-expired',
          level: 'info',
          zh: '已过期',
          expiresAt: '2020-01-01T00:00:00Z',
          dismissible: true,
        },
        {
          id: 'a-dismissed',
          level: 'info',
          zh: '已关闭',
          dismissible: true,
        },
      ],
      dynamicChannels: [
        {
          id: 'dyn-v110',
          group: 'radar',
          template: 'feed',
          minExtVersion: '1.1.0',
          labels: { zh: 'V1.1 频道' },
          endpoint: 'https://lalyvip.com/deal/api/v1',
        },
        {
          id: 'dyn-v200',
          group: 'radar',
          template: 'feed',
          minExtVersion: '2.0.0',
          labels: { zh: 'V2.0 频道' },
          endpoint: 'https://lalyvip.com/deal/api/v2',
        },
        {
          id: 'dyn-deprecated',
          group: 'radar',
          template: 'feed',
          minExtVersion: '1.0.0',
          labels: { zh: '已下线' },
          endpoint: 'https://lalyvip.com/deal/api/old',
          deprecated: true,
        },
      ],
    })!;

    const activeAnns = getActiveAnnouncements(manifest, '1.1.0', ['a-dismissed']);
    expect(activeAnns.map((a) => a.id)).toEqual(['a-active']);

    const compat = getCompatibleDynamicChannels(manifest, '1.1.0');
    expect(compat.map((d) => d.id)).toEqual(['dyn-v110']);
  });

  it('falls back to cached LKG manifest when remote fetch returns 404 or invalid payload', async () => {
    const lkg = validateChannelsManifest({
      schemaVersion: 1,
      revision: 'lkg-1',
      announcements: [],
      builtinOverrides: {},
      dynamicChannels: [
        {
          id: 'dyn-cached',
          group: 'radar',
          template: 'links',
          minExtVersion: '1.0.0',
          labels: { zh: '缓存频道' },
          endpoint: 'https://lalyvip.com/go/api/boards',
        },
      ],
      featuredBundles: [],
    })!;
    await storageSet(CHANNELS_MANIFEST_LKG_KEY, lkg);

    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toBe(CHANNELS_MANIFEST_URL);
      return { ok: false, status: 404, headers: new Headers(), json: async () => ({}) };
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchChannelsManifest({ extVersion: '1.1.0' });
    expect(res.updated).toBe(false);
    expect(res.manifest?.revision).toBe('lkg-1');
    expect(res.manifest?.dynamicChannels[0].id).toBe('dyn-cached');
  });

  it('preserves active: false on announcements and excludes inactive announcements from getActiveAnnouncements', () => {
    const manifest = validateChannelsManifest({
      schemaVersion: 2,
      revision: '2026-12-04.active-check',
      announcements: [
        {
          id: 'ann-inactive',
          level: 'warn',
          zh: '停用公告',
          en: 'Inactive announcement',
          active: false,
        },
        {
          id: 'ann-active',
          level: 'info',
          zh: '启用公告',
          en: 'Active announcement',
          active: true,
        },
      ],
      dynamicChannels: [],
    })!;

    expect(manifest).not.toBeNull();
    expect(manifest.announcements.find((a) => a.id === 'ann-inactive')?.active).toBe(false);
    expect(manifest.announcements.find((a) => a.id === 'ann-active')?.active).toBe(true);
    expect(getActiveAnnouncements(manifest, '1.1.1', []).map((a) => a.id)).toEqual(['ann-active']);
  });
});
