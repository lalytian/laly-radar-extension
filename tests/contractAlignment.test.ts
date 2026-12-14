import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_PREFERENCES_URL,
  DEFAULT_USER_PREFERENCES,
  pushPreferencesToCloud,
  sanitizeUserPreferences,
  syncPreferencesFromCloud,
  USER_PREFS_STORAGE_KEY,
} from '../src/lib/preferences';
import fs from 'node:fs';
import path from 'node:path';
import {
  ACCOUNT_DEVICES_BASE,
  ACCOUNT_SNAPSHOTS_BASE,
  ACCOUNT_TELEGRAM_API,
  ACCOUNT_TELEGRAM_BIND_API,
  fetchAuthorizedSessions,
  requestTelegramBindCode,
  revokeAuthorizedSession,
  unbindTelegramAccount,
  uploadBrowserSnapshot,
  wipeCloudBrowserSnapshots,
} from '../src/lib/browserSnapshot';
import {
  fetchAiNewsEvents,
  fetchAiNewsFeed,
  parseAiNewsEvent,
  parseAiNewsSignal,
  toggleEventFollow,
} from '../src/adapters/aiNews';
import {
  fetchResetPlatforms,
  submitResetEventVote,
  toggleResetSubscription,
} from '../src/lib/resetEnhancements';
import {
  computeDualTimezoneCountdowns,
  fetchDailyClaimsCatalog,
  parseDailyClaimItem,
} from '../src/adapters/dailyClaims';
import {
  ACCOUNT_REMINDERS_BASE,
  createReminder,
  toggleReminderDailyDone,
} from '../src/lib/reminders';
import { DEAL_TICKETS_API, submitInvalidReport } from '../src/lib/tickets';
import { parseRelayDirectoryItem, RELAY_PLUGIN_API } from '../src/components/RelaysView';
import { fetchRadarCounts } from '../src/adapters/deals';
import { fetchAiHotspots, fetchAiHotspotDetail } from '../src/adapters/aiHotspots';
import { fetchChannelsManifest } from '../src/lib/channelMarket';
import { fetchFxRates } from '../src/lib/subscriptions';
import { fetchCloudProviders } from '../src/adapters/cloudProviders';
import { storageRemove, storageSet } from '../src/lib/cache';

describe('Backend contract alignment (points 1-6)', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await storageRemove(USER_PREFS_STORAGE_KEY);
    await storageRemove('laly_radar_reminders_v1');
    await storageRemove('laly_radar_reminder_daily_done_v1');
    await storageRemove('laly_radar_event_follows_v1');
    await storageRemove('laly_radar_reset_subs_v1');
    await storageRemove('laly_radar_reset_votes_v1');
  });

  it('uses /account/api/me/preferences v2 top-level web/extension/notifications split without sidebarMenu or telegramBound write', async () => {
    expect(ACCOUNT_PREFERENCES_URL).toBe('https://lalyvip.com/account/api/me/preferences');

    const legacy = sanitizeUserPreferences({
      bookmarkSync: { overflowPolicy: 'recent_2000' },
      pet: { theme: 'cyan', muted: true },
      extension: {
        notifications: {
          channels: {
            plugin: { badgeMode: 'notifications_plus_deals' },
          },
        },
      },
    });
    expect(legacy.bookmarkSync.overflowPolicy).toBe('latest_2000');
    expect(legacy.notifications.channels.extension.badgeMode).toBe('all');
    expect(legacy.pet.theme).toBe('cyan');
    expect(legacy.pet.muted).toBe(true);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          version: 2,
          sidebarMenu: { customized: true, items: [{ id: 'home', visible: true }] },
          notifications: {
            telegramBound: true,
            quietHours: { enabled: true, start: '23:00', end: '08:00' },
            channels: {
              extension: { enabled: true, badgeMode: 'important', clickTarget: 'sidepanel' },
            },
          },
          extension: {
            searchDepthFull: true,
            channels: {
              enabledIds: ['deals', 'relays'],
              dynamicEnabledIds: ['ai_free_gpu'],
              hasCustomizedOrder: true,
            },
            pet: { enabled: true, muted: false, activityLevel: 'all', theme: 'amber' },
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const pulled = await syncPreferencesFromCloud('jwt-token');
    expect(pulled.synced).toBe(true);
    expect(pulled.prefs.searchDepthFull).toBe(true);
    expect(pulled.prefs.channels.enabledIds).toEqual(['deals', 'relays']);
    expect(pulled.prefs.pet.theme).toBe('amber');
    expect(pulled.prefs.notifications.telegramBound).toBe(true);
    expect(pulled.prefs.notifications.channels.extension.badgeMode).toBe('important');

    const ok = await pushPreferencesToCloud('jwt-token', pulled.prefs);
    expect(ok).toBe(true);
    const [, patchInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(patchInit.method).toBe('PATCH');
    const body = JSON.parse(String(patchInit.body)) as Record<string, unknown>;
    expect(body).toHaveProperty('version', 2);
    expect(body).not.toHaveProperty('sidebarMenu');
    expect(body).toHaveProperty('extension.channels.enabledIds', ['deals', 'relays']);
    expect(body).toHaveProperty('notifications.channels.extension.badgeMode', 'important');
    expect((body.notifications as Record<string, unknown>)).not.toHaveProperty('telegramBound');
  });

  it('aligns snapshot & devices paths, wipes snapshots cleanly, and handles telegram bind/unbind', async () => {
    expect(ACCOUNT_SNAPSHOTS_BASE).toBe(
      'https://lalyvip.com/account/api/me/bookmarks/snapshot'
    );
    expect(ACCOUNT_DEVICES_BASE).toBe('https://lalyvip.com/account/api/me/devices');
    expect(ACCOUNT_TELEGRAM_BIND_API).toBe('https://lalyvip.com/account/api/me/telegram/bind');
    expect(ACCOUNT_TELEGRAM_API).toBe('https://lalyvip.com/account/api/me/telegram');

    const prefs = structuredClone(DEFAULT_USER_PREFERENCES);
    prefs.bookmarkSync.cloudSyncEnabled = true;
    prefs.bookmarkSync.includeTabStash = true;
    await storageSet(USER_PREFS_STORAGE_KEY, prefs);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ ok: false, error: { code: 'SESSION_REVOKED' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, data: { deleted_count: 3 } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: {
            code: 'BIND-8821',
            deep_link: 'https://t.me/laly_bot?start=BIND-8821',
            expires_at: '2026-12-04T12:30:00Z',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, data: { unbound: true } }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const outcome = await uploadBrowserSnapshot('jwt-token', prefs, '1.1.0');
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toBe('device_revoked');

    const wiped = await wipeCloudBrowserSnapshots('jwt-token');
    expect(wiped).toEqual({ ok: true, deletedCount: 3 });

    const bind = await requestTelegramBindCode('jwt-token');
    expect(bind.ok).toBe(true);
    expect(bind.info).toMatchObject({
      code: 'BIND-8821',
      deepLink: 'https://t.me/laly_bot?start=BIND-8821',
    });

    const unbound = await unbindTelegramAccount('jwt-token');
    expect(unbound).toBe(true);
    expect((fetchMock.mock.calls[3][1] as RequestInit).method).toBe('DELETE');
  });

  it('parses /deal/api/plugin/relays items honestly including null and unprobed states', () => {
    const official = parseRelayDirectoryItem({
      id: 'r1',
      domain: 'relay.example.com',
      name: 'Relay One',
      url: 'https://relay.example.com',
      framework: 'New-API',
      statusBucket: 'declared_official',
      checkinEnabled: true,
      pingMs: 88,
      modelsPreview: ['gpt-4o', 'claude-sonnet-4'],
      mentionCount: 12,
      requiresLogin: false,
      avail24h: 99.5,
    });
    expect(official).not.toBeNull();
    expect(official!.statusBucket).toBe('declared_official');
    expect(official!.pingMs).toBe(88);
    expect(official!.checkinEnabled).toBe(true);

    const unprobed = parseRelayDirectoryItem({
      id: 'r2',
      domain: 'sub2.example.com',
      framework: 'Sub2API',
      status_bucket: 'unprobed',
      checkin_enabled: null,
      models_preview: [],
      requires_login: true,
    });
    expect(unprobed).not.toBeNull();
    expect(unprobed!.statusBucket).toBe('unprobed');
    expect(unprobed!.checkinEnabled).toBeNull();
    expect(unprobed!.pingMs).toBeNull();
    expect(unprobed!.modelsPreview).toEqual([]);
    expect(unprobed!.requiresLogin).toBe(true);
  });

  it('handles reminders local+cloud create & daily-done and enforces auth on invalid reports', async () => {
    expect(ACCOUNT_REMINDERS_BASE).toBe('https://lalyvip.com/account/api/reminders');
    expect(DEAL_TICKETS_API).toBe('https://lalyvip.com/deal/api/tickets');

    const guestReport = await submitInvalidReport({
      title: 'Broken link',
      description: '404',
    });
    expect(guestReport.ok).toBe(false);
    expect(guestReport.reason).toBe('auth_required');

    const created = await createReminder({
      mode: 'daily',
      target: 'Codex Daily Quota',
      triggerTimeCst: '09:00',
    });
    expect(created.syncedCloud).toBe(false);
    expect(created.item.target).toBe('Codex Daily Quota');

    await toggleReminderDailyDone(created.item.id, '2026-12-02', true);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'tk_99' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const authedReport = await submitInvalidReport(
      { title: 'Relay down', description: '502', targetType: 'relay', targetId: 'r1' },
      'jwt-token'
    );
    expect(authedReport.ok).toBe(true);
    expect(authedReport.ticketId).toBe('tk_99');
  });

  it('handles Unit 2 AI News events, signal parsing, and event follows (POST/DELETE + 404 pending)', async () => {
    const ev = parseAiNewsEvent({
      id: 'ev1',
      rank: 1,
      cat_label: '模型发布',
      title: 'DeepSeek-V3.2 发布',
      ai_summary: '缓存命中降价 50%',
      heat: 410,
      source_count: 8,
      milestones: [{ time: '14:10', summary: 'GitHub Release 推送' }],
    });
    expect(ev).not.toBeNull();
    expect(ev!.heat).toBe(410);
    expect(ev!.milestones).toHaveLength(1);

    const sig = parseAiNewsSignal({
      signal_id: 's1',
      title: 'Signal',
      ai_score: 91,
      source_name: 'HN',
    });
    expect(sig!.aiScore).toBe(91);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ items: [{ id: 'ev1', title: 'DeepSeek-V3.2 发布', heat: 410 }] }),
      })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const pendingRes = await fetchAiNewsEvents({ force: true });
    expect(pendingRes.pending).toBe(true);

    const liveRes = await fetchAiNewsEvents({ force: true });
    expect(liveRes.pending).toBe(false);
    expect(liveRes.items).toHaveLength(1);

    const f1 = await toggleEventFollow('ev1', false, 'jwt-token');
    expect(f1.following).toBe(true);
    expect(f1.ids).toEqual(['ev1']);
    expect((fetchMock.mock.calls[2][1] as RequestInit).method).toBe('POST');

    const f2 = await toggleEventFollow('ev1', true, 'jwt-token');
    expect(f2.following).toBe(false);
    expect(f2.ids).toEqual([]);
    expect((fetchMock.mock.calls[3][1] as RequestInit).method).toBe('DELETE');
  });

  it('handles Unit 4 reset platforms, subscriptions, and authenticated crowd votes', async () => {
    const guestVote = await submitResetEventVote('reset:re1', 'yes');
    expect(guestVote.ok).toBe(false);
    expect(guestVote.reason).toBe('auth_required');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          platforms: [{ key: 'codex', name: 'Codex', status: 'landed', status_label: '已恢复' }],
        }),
      })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ yes_count: 5, no_count: 1, my_vote: 'yes' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const plat = await fetchResetPlatforms();
    expect(plat.fromServer).toBe(true);
    expect(plat.items[0].key).toBe('codex');

    const sub = await toggleResetSubscription('codex', false, 'jwt-token');
    expect(sub.subscribed).toBe(true);
    expect(sub.keys).toEqual(['codex']);

    const vote = await submitResetEventVote('reset:re1', 'yes', 'jwt-token');
    expect(vote.ok).toBe(true);
    expect(vote.yesCount).toBe(5);
    expect(vote.myVote).toBe('yes');
  });

  it('handles Unit 5 daily claims catalog & dual-timezone countdowns and sessions list/revoke + v1.1.0 bump', async () => {
    const cd = computeDualTimezoneCountdowns(new Date('2026-12-02T12:00:00Z'));
    expect(cd.utcRemaining).toBe('12:00:00');
    expect(cd.cstRemaining).toBe('04:00:00');

    const parsed = parseDailyClaimItem({
      claim_key: 'siliconflow',
      short_name: '硅基流动',
      kind: 'auto_api',
      cn_direct: true,
      quota_val: '每日免费',
      title: '每日赠送算力',
      url: 'https://cloud.siliconflow.cn',
    });
    expect(parsed).not.toBeNull();
    expect(parsed!.cnDirect).toBe(true);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          items: [
            {
              claim_key: 'siliconflow',
              short_name: '硅基流动',
              title: '每日赠送算力',
              url: 'https://cloud.siliconflow.cn',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            devices: [
              {
                id: 's1',
                name: 'Work PC',
                client_type: 'extension',
                version: '1.1.0',
                last_seen_at: '刚刚',
                current: true,
              },
              {
                id: 's2',
                name: 'Old Laptop',
                client_type: 'web',
                current: false,
              },
            ],
          },
        }),
      })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const cat = await fetchDailyClaimsCatalog({ force: true });
    expect(cat.items).toHaveLength(1);

    const sessions = await fetchAuthorizedSessions('jwt-token');
    expect(sessions).toHaveLength(2);
    expect(sessions[0].deviceName).toBe('Work PC');
    expect(sessions[0].clientType).toBe('chrome_extension');
    expect(sessions[0].isCurrent).toBe(true);

    const revoked = await revokeAuthorizedSession('s2', 'jwt-token');
    expect(revoked).toBe(true);
    expect((fetchMock.mock.calls[2][1] as RequestInit).method).toBe('DELETE');

    const root = path.resolve(__dirname, '..');
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.json'), 'utf8')) as {
      version: string;
    };
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      version: string;
    };
    expect(manifest.version).toBe('1.2.0');
    expect(pkg.version).toBe('1.2.0');
  });

  it('aligns with deployed live lalyvip.com payloads for tickets and AI news', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          ok: true,
          data: { public_id: 'T-9F3C1A', status: 'open' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          data: {
            items: [
              {
                id: 3,
                signal_key: 'raw:696472',
                source_key: 't2:verge-ai',
                channel: 'model',
                title: 'Google says Gemini updates roll out',
                title_zh: 'Google 表示 Gemini 更新已全面上线',
                summary_zh: '覆盖推理与多模态响应速度提升。',
                canonical_domain: 'theverge.com',
                ai_score: 80,
                published_at: '2026-12-03T01:00:00Z',
              },
            ],
          },
          meta: { page: 1, page_size: 20, total: 42 },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const ticketRes = await submitInvalidReport(
      {
        kind: '报失效',
        title: '中转站异常反馈：relay.example.com',
        description: '接口返回 502',
        targetType: 'relay',
        targetId: 'relay.example.com',
        targetUrl: 'https://relay.example.com',
      },
      'jwt-token'
    );
    expect(ticketRes.ok).toBe(true);
    expect(ticketRes.ticketId).toBe('T-9F3C1A');
    const ticketBody = JSON.parse(
      String((fetchMock.mock.calls[0][1] as RequestInit).body)
    ) as Record<string, unknown>;
    expect(ticketBody.body).toContain('接口返回 502');
    expect(ticketBody.body).toContain('https://relay.example.com');
    expect(ticketBody.target_id).toBe('relay.example.com');

    const liveEvent = parseAiNewsEvent({
      id: 1,
      event_key: 'ev-live-20261203',
      cat_label: '模型发布',
      title: 'Live AI Event',
      summary_zh: '中文事件摘要',
      impact_analysis_zh: '影响分析兜底',
      heat_score: 70.6,
      heat_delta_24h: 12.4,
      sources_count: 3,
      milestones: [],
      updated_at: '2026-12-03T01:00:00Z',
    });
    expect(liveEvent).not.toBeNull();
    expect(liveEvent!.id).toBe('ev-live-20261203');
    expect(liveEvent!.aiSummary).toBe('中文事件摘要');
    expect(liveEvent!.heat).toBe(71);
    expect(liveEvent!.heatDelta24h).toBe(12);
    expect(liveEvent!.sourceCount).toBe(3);

    const liveSig = parseAiNewsSignal({
      signal_key: 'raw:77',
      source_key: 't1:openai-blog',
      channel: 'pricing',
      title: 'English Fallback Title',
      summary_zh: '价格下调 40%',
      ai_score: 88.2,
    });
    expect(liveSig).not.toBeNull();
    expect(liveSig!.id).toBe('raw:77');
    expect(liveSig!.title).toBe('English Fallback Title');
    expect(liveSig!.catLabel).toBe('价格变动');
    expect(liveSig!.sourceName).toBe('openai-blog');
    expect(liveSig!.summary).toBe('价格下调 40%');

    const feedRes = await fetchAiNewsFeed({ page: 1, pageSize: 20 });
    expect(feedRes.pending).toBe(false);
    expect(feedRes.total).toBe(42);
    expect(feedRes.items).toHaveLength(1);
    expect(feedRes.items[0].title).toBe('Google 表示 Gemini 更新已全面上线');
    expect(feedRes.items[0].summary).toBe('覆盖推理与多模态响应速度提升。');
    expect(feedRes.items[0].catLabel).toBe('模型发布');
    expect(feedRes.items[0].sourceName).toBe('theverge.com');
  });
});

const runLiveTests = process.env.RUN_LIVE_TESTS === '1' || process.env.CI !== 'true';

describe.skipIf(!runLiveTests)('Live deployed v2 backend integration verification', () => {
  it('verifies live public v2 endpoints, ETag 304 roundtrip, and extension adapters against https://lalyvip.com', async () => {
    const counts = await fetchRadarCounts({ forceRefresh: true, lang: 'zh' });
    expect(counts.clues).toBeGreaterThan(0);
    expect(counts.raw).toBeGreaterThan(1000);
    expect(counts.hotspots).toBeGreaterThan(0);

    const hotspots = await fetchAiHotspots({ forceRefresh: true, limit: 5, lang: 'zh' });
    expect(hotspots.items.length).toBeGreaterThan(0);
    const hotspotDetail = await fetchAiHotspotDetail(hotspots.items[0].id, {
      forceRefresh: true,
      lang: 'zh',
    });
    expect(hotspotDetail.headline.length).toBeGreaterThan(0);
    expect(hotspotDetail.entityName.length).toBeGreaterThan(0);

    const claims = await fetchDailyClaimsCatalog({ force: true });
    expect(claims.pending).toBe(false);
    expect(claims.items.length).toBeGreaterThanOrEqual(10);

    const relayRes = await fetch(RELAY_PLUGIN_API, { cache: 'no-store' });
    expect(relayRes.status).toBe(200);
    const relayJson = (await relayRes.json()) as {
      ok?: boolean;
      items?: unknown[];
      totalCount?: number;
      data?: { items?: unknown[]; totalCount?: number };
    };
    if (relayJson.ok !== undefined) {
      expect(relayJson.ok).toBe(true);
    }
    const relayPayload =
      relayJson.data && typeof relayJson.data === 'object' ? relayJson.data : relayJson;
    const relayItems = (relayPayload.items ?? [])
      .map((row, idx) => parseRelayDirectoryItem(row, idx))
      .filter((x) => x !== null);
    expect(relayItems.length).toBeGreaterThanOrEqual(10);
    expect(relayItems[0]!.url).toMatch(/^https?:\/\//);

    const [newsEvents, newsFeed, manifestRes, fx] = await Promise.all([
      fetchAiNewsEvents({ force: true, limit: 5 }),
      fetchAiNewsFeed({ page: 1, pageSize: 5 }),
      fetchChannelsManifest({ force: true }),
      fetchFxRates(),
    ]);
    expect(newsEvents.pending).toBe(false);
    expect(newsEvents.items.length).toBeGreaterThan(0);
    expect(newsFeed.pending).toBe(false);
    expect(newsFeed.items.length).toBeGreaterThan(0);
    expect(manifestRes.manifest?.schemaVersion).toBe(2);
    expect(manifestRes.manifest?.minExtensionVersion).toBeTruthy();
    expect(manifestRes.manifest?.recommendedExtensionVersion).toBeTruthy();
    expect(fx.rates.USD).toBe(1);
    expect(fx.rates.CNY).toBeGreaterThan(0);

    // Pulse v2.0 + ETag / 304 check
    const pulseUrl = 'https://lalyvip.com/deal/api/plugin/pulse';
    const pulseRes1 = await fetch(pulseUrl, { cache: 'no-store' });
    expect(pulseRes1.status).toBe(200);
    const pulseJson = (await pulseRes1.json()) as {
      ok?: boolean;
      data?: { schema_version?: string; radar_counts?: Record<string, number> };
    };
    expect(pulseJson.ok).toBe(true);
    expect(pulseJson.data?.radar_counts?.raw).toBeGreaterThan(1000);
    const pulseEtag = pulseRes1.headers.get('etag');
    expect(pulseEtag).toBeTruthy();
    const revalidate = (tag: string) =>
      fetch(pulseUrl, { cache: 'no-store', headers: { 'If-None-Match': tag } });
    let pulseRes304 = await revalidate(pulseEtag!);
    // A different edge generation can legitimately return a newer representation.
    if (pulseRes304.status === 200) {
      const nextTag = pulseRes304.headers.get('etag');
      expect(nextTag).toBeTruthy();
      expect(nextTag).not.toBe(pulseEtag);
      await pulseRes304.body?.cancel();
      pulseRes304 = await revalidate(nextTag!);
    }
    expect(pulseRes304.status).toBe(304);

    // v2 catalog single-shot + renew_same / old_user_ok parity
    const [vpsCn, cloudGlobal] = await Promise.all([
      fetchCloudProviders('cn', { forceRefresh: true, lang: 'zh' }),
      fetchCloudProviders('global', { forceRefresh: true, lang: 'zh' }),
    ]);
    expect(vpsCn.cards.length).toBeGreaterThan(50);
    expect(vpsCn.cards.some((c) => c.filterKeys.renewSame === true && c.badges.some((b) => b.text.includes('同价')))).toBe(true);
    expect(vpsCn.cards.some((c) => c.filterKeys.oldUserOk === true && c.badges.some((b) => b.text.includes('老客可买')))).toBe(true);
    expect(cloudGlobal.cards.length).toBeGreaterThan(500);
  }, 30000);

  it('verifies live auth-gated v2 routes are mounted and return 401 UNAUTHORIZED JSON envelopes (never 404)', async () => {
    const endpoints: Array<[string, string, unknown?]> = [
      ['GET', ACCOUNT_PREFERENCES_URL],
      ['GET', 'https://lalyvip.com/account/api/favorites'],
      ['GET', 'https://lalyvip.com/account/api/me/follows'],
      ['GET', ACCOUNT_SNAPSHOTS_BASE],
      ['GET', ACCOUNT_DEVICES_BASE],
      ['POST', ACCOUNT_TELEGRAM_BIND_API, {}],
      ['DELETE', ACCOUNT_TELEGRAM_API],
      ['POST', 'https://lalyvip.com/account/api/claims/stamp', {}],
      ['GET', 'https://lalyvip.com/account/api/notifications/unread'],
      ['POST', 'https://lalyvip.com/account/api/notifications/read', { all: true }],
      ['GET', 'https://lalyvip.com/account/api/subscriptions'],
      ['GET', ACCOUNT_REMINDERS_BASE],
      ['POST', `${ACCOUNT_REMINDERS_BASE}/1/daily-done`, { done: true }],
      ['PUT', 'https://lalyvip.com/deal/api/admin/channels', {}],
    ];

    const results: Array<{
      url: string;
      status: number;
      json: { ok?: boolean; data?: unknown; error?: { code?: string } };
    }> = [];
    for (const [method, url, body] of endpoints) {
      const res = await fetch(url, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: unknown;
        error?: { code?: string };
      };
      results.push({ url, status: res.status, json });
    }

    for (const r of results) {
      expect(r.status, `${r.url} returned ${r.status}`).toBe(401);
      expect(r.json.ok).toBe(false);
      expect(r.json.data).toBeNull();
      expect(r.json.error?.code).toBe('UNAUTHORIZED');
    }
  }, 30000);
});
