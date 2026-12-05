import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  loadAuthSession,
  loginWithProvider,
  logoutAuthSession,
  refreshAuthSession,
  saveAuthSession,
  syncSessionFromWeb,
} from '../../src/lib/auth';
import {
  collectLocalBrowserSnapshot,
  requestTelegramBindCode,
  revokeAuthorizedSession,
  unbindTelegramAccount,
  uploadBrowserSnapshot,
  wipeCloudBrowserSnapshots,
} from '../../src/lib/browserSnapshot';
import {
  getTabCacheTtlMs,
  loadRadarApiSettings,
  saveRadarApiSettings,
  saveUiPrefs,
  storageGet,
  storageRemove,
  storageSet,
} from '../../src/lib/cache';
import { fetchAllFollows, toggleUnifiedFollow } from '../../src/lib/follows';
import {
  formatCacheAge,
  formatCountdown,
  formatLocalDateTime,
  formatRelativeTime,
  formatStarsCount,
  formatVendorInitial,
  openExternalUrl,
} from '../../src/lib/format';
import {
  pickLangText,
  translateCloudFreeKind,
  translateCloudStatus,
  translateFuliCategory,
} from '../../src/lib/i18n';
import { isChunkLoadError, lazyWithRetry } from '../../src/lib/lazyWithRetry';
import {
  checkAllOptionalPermissions,
  pushPreferencesToCloud,
  requestOptionalPermissionGroup,
  revokeOptionalPermissionGroup,
  saveUserPreferences,
  syncPreferencesFromCloud,
} from '../../src/lib/preferences';
import { DEFAULT_USER_PREFERENCES } from '../../src/lib/preferencesSchema';
import {
  checkDueLocalReminders,
  createReminder,
  deleteReminder,
  fetchReminderCalendar,
  fetchRemindersList,
  toggleReminderDailyDone,
} from '../../src/lib/reminders';
import {
  buildLocalSubscriptionsIcs,
  exportSubscriptionsIcs,
  extractWallosRows,
  fetchFxRates,
  listSubscriptionPayments,
  loadPreferredBaseCurrency,
  normalizeWallosImportRow,
  saveLocalSubscriptions,
  savePreferredBaseCurrency,
} from '../../src/lib/subscriptionsImportExport';

describe('src/lib core modules unit coverage', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await storageRemove('laly_radar_auth_session');
    await storageRemove('laly_radar_reminders_v1');
    await storageRemove('laly_radar_reminder_daily_done_v1');
    await storageRemove('laly_radar_reminder_fired_v1');
    await storageRemove('laly_radar_subscriptions_v1');
    await storageRemove('laly_radar_user_prefs_v1');
    await storageRemove('laly_radar_api_settings');
    await storageRemove('laly_radar_event_follows_v1');
    await storageRemove('laly_radar_reset_subs_v1');
    await storageRemove('laly_radar_github_follows_v1');
  });

  it('covers format.ts helpers, i18n translators, and lazyWithRetry chunk detection', () => {
    const futureSoon = new Date(Date.now() + 20 * 60_000).toISOString();
    const futureHours = new Date(Date.now() + 5 * 3600_000).toISOString();
    const futureDays = new Date(Date.now() + 5 * 86400_000).toISOString();
    const pastIso = new Date(Date.now() - 60_000).toISOString();

    expect(formatCountdown(null)).toBeNull();
    expect(formatCountdown('invalid')).toBeNull();
    expect(formatCountdown(pastIso, 'en')?.expired).toBe(true);
    expect(formatCountdown(futureSoon, 'zh')?.urgent).toBe(true);
    expect(formatCountdown(futureHours, 'en')?.text).toContain('h left');
    expect(formatCountdown(futureDays, 'zh')?.urgent).toBe(false);

    expect(formatLocalDateTime('2026-12-04T08:30:00Z', { withYear: true })).toMatch(/^2026-/);
    expect(formatRelativeTime(new Date(Date.now() - 3 * 86400_000).toISOString(), 'en')).toBe('3d ago');
    expect(formatRelativeTime('2020-01-01T00:00:00Z', 'zh')).toBe('01-01');
    expect(formatCacheAge(null, 'en')).toBe('Idle');
    expect(formatCacheAge(Date.now() - 120 * 60_000, 'zh')).toBe('2 小时前');
    expect(formatStarsCount(1500)).toBe('1.5k');
    expect(formatStarsCount(42)).toBe('42');
    expect(formatVendorInitial('硅基流动 (SiliconFlow)')).toBe('硅');
    expect(formatVendorInitial('OpenAI')).toBe('O');

    const winOpen = vi.fn();
    vi.stubGlobal('window', { open: winOpen });
    openExternalUrl('https://lalyvip.com');
    expect(winOpen).toHaveBeenCalledWith('https://lalyvip.com', '_blank', 'noopener,noreferrer');

    expect(translateCloudFreeKind('forever', '永久免费', 'en')).toBe('Always Free');
    expect(translateCloudStatus('ok', '已核验', 'en')).toBe('Verified');
    expect(translateFuliCategory('ai_cn', '国内 AI', 'en')).toBe('CN AI Deals');
    expect(pickLangText({ name_zh: '中文名', name_en: 'English Name' }, 'name', 'en')).toBe('English Name');

    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module'))).toBe(true);
    expect(isChunkLoadError('ChunkLoadError: 123')).toBe(true);
    expect(lazyWithRetry(async () => ({ default: () => null }))).toBeDefined();
  });

  it('covers cache.ts fallback, API settings, and quota-eviction branch', async () => {
    expect(getTabCacheTtlMs('reset')).toBeGreaterThan(0);
    expect(getTabCacheTtlMs('blog')).toBeGreaterThan(0);
    expect(getTabCacheTtlMs('trending')).toBeGreaterThan(0);
    expect(getTabCacheTtlMs('rankings')).toBeGreaterThan(0);
    expect(getTabCacheTtlMs('nav')).toBeGreaterThan(0);

    await saveRadarApiSettings({ token: 'tok-radar', operator: 'alice' });
    expect((await loadRadarApiSettings()).token).toBe('tok-radar');

    const store: Record<string, unknown> = { 'cache:old': 1 };
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (keys: string[] | null) => {
            if (keys === null) return { ...store };
            const out: Record<string, unknown> = {};
            for (const k of keys) if (k in store) out[k] = store[k];
            return out;
          }),
          set: vi
            .fn()
            .mockRejectedValueOnce(new Error('QUOTA_BYTES'))
            .mockImplementation(async (obj: Record<string, unknown>) => {
              Object.assign(store, obj);
            }),
          remove: vi.fn(async (keys: string[]) => {
            for (const k of keys) delete store[k];
          }),
        },
      },
    });
    await storageSet('cache:new', { ok: 1 });
    expect(store['cache:old']).toBeUndefined();
    expect(await storageGet('cache:new')).toEqual({ ok: 1 });
    await saveUiPrefs({ searchCollapsed: true });
    expect((store['laly_radar_ui_prefs'] as { searchCollapsed?: boolean }).searchCollapsed).toBe(true);
  });

  it('covers follows.ts & reminders.ts local+cloud CRUD and checkDueLocalReminders', async () => {
    const fetchMock = vi
      .fn()
      // fetchAllFollows
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: {
            ai_news_events: [{ target_key: 'ev-1' }],
            reset_products: ['codex'],
            github_repos: ['org/repo'],
          },
        }),
      })
      // toggleUnifiedFollow POST
      .mockResolvedValueOnce({ ok: true, status: 200 })
      // fetchReminderCalendar
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: { month: '2026-12', days: { '2026-12-04': { dailyCount: 1 } } } }),
      })
      // fetchRemindersList
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            items: [
              { id: 'r-1', mode: 'daily', target: 'Check quota', trigger_time_cst: '00:01', active: true },
            ],
          },
        }),
      })
      // createReminder POST
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: { item: { id: 'r-2', mode: 'countdown', target: 'Renew', due_date: '2026-12-04', notify_days_before: 1, trigger_time_cst: '00:01', active: true } },
        }),
      })
      // toggleReminderDailyDone POST
      .mockResolvedValueOnce({ ok: true, status: 200 })
      // deleteReminder DELETE
      .mockResolvedValueOnce({ ok: true, status: 200 });

    vi.stubGlobal('fetch', fetchMock);

    const follows = await fetchAllFollows('tok-1');
    expect(follows.cloudAvailable).toBe(true);
    expect(follows.ai_news_events).toEqual(['ev-1']);
    const toggled = await toggleUnifiedFollow('github_repo', 'org/new', false, 'tok-1');
    expect(toggled.syncedCloud).toBe(true);
    expect(toggled.keys).toContain('org/new');

    const cal = await fetchReminderCalendar('2026-12', 'tok-1');
    expect(cal.cloudAvailable).toBe(true);
    expect(cal.data?.month).toBe('2026-12');

    const listed = await fetchRemindersList('tok-1');
    expect(listed.cloudAvailable).toBe(true);
    expect(listed.items).toHaveLength(1);

    const created = await createReminder(
      { mode: 'countdown', target: 'Renew', targetDate: '2026-12-04', notifyDaysBefore: 1, triggerTimeCst: '00:01' },
      'tok-1'
    );
    expect(created.syncedCloud).toBe(true);

    // Check due reminders at 2026-12-04 10:00 CST (02:00 UTC)
    const alerts = await checkDueLocalReminders(new Date('2026-12-04T02:00:00Z'));
    expect(alerts.length).toBeGreaterThanOrEqual(2);
    // Re-running on same day is idempotent (0 new alerts)
    expect(await checkDueLocalReminders(new Date('2026-12-04T02:05:00Z'))).toEqual([]);

    const doneRes = await toggleReminderDailyDone('r-1', '2026-12-04', true, 'tok-1');
    expect(doneRes.syncedCloud).toBe(true);
    const delRes = await deleteReminder('r-1', 'tok-1');
    expect(delRes).toEqual({ deleted: true, syncedCloud: true });
  });

  it('covers preferencesCloud, permissions helpers, auth.ts, browserSnapshot.ts & subscriptionsImportExport.ts', async () => {
    const permsGranted = new Set(['bookmarks', 'favicon', 'tabs', 'tabGroups', 'notifications']);
    vi.stubGlobal('chrome', {
      identity: {
        getRedirectURL: vi.fn(() => 'https://ext-id.chromiumapp.org/cb'),
        launchWebAuthFlow: vi.fn((opts: { url: string }, cb?: (url?: string) => void) => {
          const parsed = new URL(opts.url);
          const state = parsed.searchParams.get('state') || '';
          cb?.(`https://ext-id.chromiumapp.org/cb?code=abc&state=${encodeURIComponent(state)}`);
        }),
      },
      permissions: {
        contains: vi.fn(async ({ permissions }: { permissions?: string[] }) =>
          (permissions ?? []).every((p) => permsGranted.has(p))
        ),
        request: vi.fn(async ({ permissions }: { permissions?: string[] }) => {
          for (const p of permissions ?? []) permsGranted.add(p);
          return true;
        }),
        remove: vi.fn(async ({ permissions }: { permissions?: string[] }) => {
          for (const p of permissions ?? []) permsGranted.delete(p);
          return true;
        }),
      },
      bookmarks: {
        getTree: vi.fn(async () => [
          {
            id: '0',
            title: '',
            children: [
              {
                id: '1',
                title: 'Bar',
                children: [
                  { id: '10', parentId: '1', title: 'Laly', url: 'https://lalyvip.com/?token=x' },
                  { id: '11', parentId: '1', title: 'LAN', url: 'http://192.168.1.1/' },
                ],
              },
            ],
          },
        ]),
      },
    });

    const fetchMock = vi
      .fn()
      // syncPreferencesFromCloud
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ version: 2, extension: { searchDepthFull: true } }),
      })
      // pushPreferencesToCloud
      .mockResolvedValueOnce({ ok: true, status: 200 })
      // uploadBrowserSnapshot PUT
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) })
      // wipeCloudBrowserSnapshots DELETE
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: { deleted_count: 3 } }) })
      // requestTelegramBindCode POST
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: { code: 'TG123' } }) })
      // unbindTelegramAccount DELETE
      .mockResolvedValueOnce({ ok: true, status: 200 })
      // revokeAuthorizedSession DELETE
      .mockResolvedValueOnce({ ok: true, status: 200 })
      // fetchFxRates
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: { base: 'USD', rates: { CNY: 7.25 } } }),
      })
      // listSubscriptionPayments
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            items: [{ id: 'p1', billing_date: '2026-12-01', amount: 20, currency: 'USD', amount_cny: 145 }],
            total_amount: 20,
            total_amount_cny: 145,
            currency: 'USD',
          },
        }),
      })
      // exportSubscriptionsIcs
      .mockResolvedValueOnce({ ok: true, status: 200, text: async () => 'BEGIN:VCALENDAR\r\nEND:VCALENDAR' })
      // syncSessionFromWeb
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'web-tok',
          refresh_token: 'web-rt',
          expires_in: 3600,
          user: { id: 'u1', display_name: 'Laly', email: 'a@lalyvip.com', role: 'user' as const },
        }),
      })
      // refreshAuthSession
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'ref-tok',
          refresh_token: 'ref-rt',
          expires_in: 3600,
          user: { id: 'u1', display_name: 'Laly', email: 'a@lalyvip.com', role: 'user' as const },
        }),
      })
      // logoutAuthSession
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });

    vi.stubGlobal('fetch', fetchMock);

    const syncedPrefs = await syncPreferencesFromCloud('tok-1');
    expect(syncedPrefs.synced).toBe(true);
    expect(await pushPreferencesToCloud('tok-1', syncedPrefs.prefs)).toBe(true);

    expect(await checkAllOptionalPermissions()).toEqual({
      bookmarks: true,
      favicon: true,
      tabs: true,
      tabGroups: true,
      notifications: true,
    });
    expect(await requestOptionalPermissionGroup('notifications')).toBe(true);
    expect(await revokeOptionalPermissionGroup('notifications')).toBe(true);

    // browserSnapshot collect + upload + wipe + telegram + device revoke
    const collected = await collectLocalBrowserSnapshot({
      includeBookmarks: true,
      includeTabStash: false,
    });
    expect(collected.version).toBe(2);
    expect(collected.totalCount).toBe(1);
    expect(collected.filteredCount).toBe(1);

    await saveUserPreferences({ bookmarkSync: { cloudSyncEnabled: true } });
    const uploaded = await uploadBrowserSnapshot('tok-1', {
      ...DEFAULT_USER_PREFERENCES,
      bookmarkSync: { ...DEFAULT_USER_PREFERENCES.bookmarkSync, cloudSyncEnabled: true },
    }, '1.1.1');
    expect(uploaded.ok).toBe(true);

    const wiped = await wipeCloudBrowserSnapshots('tok-1');
    expect(wiped).toEqual({ ok: true, deletedCount: 3 });

    const tg = await requestTelegramBindCode('tok-1');
    expect(tg.ok).toBe(true);
    expect(tg.info?.code).toBe('TG123');
    expect(await unbindTelegramAccount('tok-1')).toBe(true);
    expect(await revokeAuthorizedSession('dev-1', 'tok-1')).toBe(true);

    // subscriptionsImportExport
    await savePreferredBaseCurrency('USD');
    expect(await loadPreferredBaseCurrency()).toBe('USD');
    const fx = await fetchFxRates();
    expect(fx.rates.CNY).toBe(7.25);
    const payments = await listSubscriptionPayments('sub-1', 'tok-1');
    expect(payments.totalAmountCny).toBe(145);
    expect(extractWallosRows({ subscriptions: [{ name: 'Claude', next_payment: '2026-12-30' }] })).toHaveLength(1);
    expect(normalizeWallosImportRow({ name: 'Claude', next_payment: '2026-12-30', price: 20 })?.name).toBe('Claude');
    await saveLocalSubscriptions([
      {
        id: 's1',
        name: 'Claude Pro',
        category: 'AI',
        price: 20,
        currency: 'USD',
        freq: 1,
        unit: 'month',
        nextDate: '2026-12-20',
        paymentMethod: 'Card',
        notifyDaysBefore: 3,
        channels: [],
        autoRenew: true,
        active: true,
        paidCycles: 0,
        notes: '',
        monthlyAmount: 20,
        yearlyAmount: 240,
        baseCurrency: 'USD',
      },
    ]);
    expect(buildLocalSubscriptionsIcs([
      {
        id: 's1',
        name: 'Claude Pro',
        category: 'AI',
        price: 20,
        currency: 'USD',
        freq: 1,
        unit: 'month',
        nextDate: '2026-12-20',
        paymentMethod: 'Card',
        notifyDaysBefore: 3,
        channels: [],
        autoRenew: true,
        active: true,
        paidCycles: 0,
        notes: '',
        monthlyAmount: 20,
        yearlyAmount: 240,
        baseCurrency: 'USD',
      },
    ])).toContain('BEGIN:VEVENT');
    expect(await exportSubscriptionsIcs('tok-1')).toContain('BEGIN:VCALENDAR');
    expect(await exportSubscriptionsIcs()).toContain('Claude Pro');

    // auth.ts
    const webSess = await syncSessionFromWeb();
    expect(webSess?.access_token).toBe('web-tok');
    const oldSess = {
      access_token: 'ref-old',
      refresh_token: 'rt-1',
      expires_at: Date.now() - 1000,
      user: { id: 'u1', display_name: 'Laly', email: 'a@lalyvip.com', role: 'user' as const },
    };
    await saveAuthSession(oldSess);
    const refreshed = await refreshAuthSession(oldSess);
    expect(refreshed?.access_token).toBe('ref-tok');
    expect((await loadAuthSession())?.access_token).toBe('ref-tok');
    await logoutAuthSession();
    expect(await loadAuthSession()).toBeNull();
    await expect(loginWithProvider('google')).rejects.toThrow();
  });
});
