import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  buildDealsQuerySignature,
  DEALS_DEFAULT_MIN_SCORE,
  fetchDeals,
  fetchMoreDeals,
  fetchRadarCounts,
  matchesDealFilter,
  resetDealsBackoffForTest,
  sortDealCards,
} from '../src/adapters/deals';
import {
  buildRawPoolUrl,
  clampRawPoolQuery,
  fetchMoreRawPool,
  fetchRawPool,
  RAW_POOL_DEFAULT_CACHE_KEY,
  RawPoolRateLimitError,
  resetRawPoolCachesForTest,
} from '../src/adapters/rawPool';
import { collectBenefits, fetchAiGuide } from '../src/adapters/aiGuide';
import { fetchCloudProviders } from '../src/adapters/cloudProviders';
import { fetchNavBootstrap } from '../src/adapters/navBootstrap';
import {
  buildGoBoardSignature,
  fetchGoBoard,
  fetchGoMeta,
  fetchMoreGoBoard,
  GoSearchRateLimitError,
  matchesNavTokens,
  mergeNavSearchResults,
  normalizeUrlForDedup,
  resetGoNavCachesForTest,
  resolveGoIconUrl,
  searchGoNav,
  tokenizeNavQuery,
} from '../src/adapters/goNav';
import {
  fetchGithubTrending,
  pollSubmissionStatus,
  sortTrendingRepos,
  submitRepoForPublicTracking,
  TRENDING_PROJECTS_API,
  TRENDING_SUBMISSIONS_API,
} from '../src/adapters/githubTrending';
import {
  DEAL_BLOG_FEED_API,
  HALO_POSTS_API,
  fetchBlogPosts,
  sortBlogCards,
} from '../src/adapters/blog';
import { fetchResetRadar } from '../src/adapters/resetRadar';
import { fetchRankings } from '../src/adapters/rankings';
import {
  BLOG_CACHE_TTL_MS,
  CACHE_TTL_MS,
  DEALS_CACHE_TTL_MS,
  getCached,
  getTabCacheTtlMs,
  loadUiPrefs,
  purgeLegacyCaches,
  storageGet,
  storageRemove,
  storageSet,
} from '../src/lib/cache';
import {
  ACCOUNT_FAVORITES_BASE,
  addFavoriteFolder,
  buildFavoriteCreatePayload,
  computeFavoriteQuota,
  FAVORITE_FOLDERS_STORAGE_KEY,
  FAVORITES_STORAGE_KEY,
  loadFavoriteFolders,
  mergeNavSiteIdsIntoFavorites,
  normalizeRepoKey,
  normalizeSiteKey,
  syncFavoritesWithAccount,
  toggleFavoriteItem,
  updateFavoriteFolder,
} from '../src/lib/favorites';
import {
  ACCOUNT_CLAIMS_BASE,
  CLAIMS_STORAGE_KEY,
  computeClaimStreak,
  deriveClaimKey,
  getLocalDateKey,
  isClaimableCard,
  setClaimBadgeMode,
  stampClaim,
  syncClaimsWithAccount,
  unstampClaim,
} from '../src/lib/claims';
import {
  buildFaviconFallbackUrl,
  getDeterministicBrandColor,
  matchBuiltinVendor,
} from '../src/lib/vendorIcons';
import { formatLocalDateTime, formatRelativeTime } from '../src/lib/format';
import {
  formatFuliDescription,
  hasChinese,
  isValidZhTranslation,
  pickLangText,
  translateFuliTag,
} from '../src/lib/i18n';
import { buildPageItems, normalizePaginationMeta } from '../src/lib/pagination';
import {
  createBlankNote,
  deriveNoteTabLabel,
  loadNotesState,
  saveNotesState,
} from '../src/lib/notes';
import {
  deleteNoteImageBlob,
  deleteNoteImageBlobs,
  getNoteImageBlob,
  saveNoteImageBlob,
} from '../src/lib/noteImages';
import type { RadarCard } from '../src/types/radar';
import {
  buildExternalSearchUrl,
  pollGithubTranslation,
  requestGithubTranslation,
  SEARCH_ENGINES,
  searchGithubFederated,
} from '../src/adapters/githubSearch';
import {
  markSearchHit,
  RadarAuthError,
  searchRawPools,
} from '../src/adapters/deepSearch';
import {
  AUTH_BASE,
  buildAuthLoginUrl,
  computePkceChallenge,
  loadAuthSession,
  loginWithProvider,
  logoutAuthSession,
  parseAuthCallbackUrl,
  refreshAuthSession,
  syncSessionFromWeb,
} from '../src/lib/auth';
import {
  checkExtensionUpdate,
  compareSemver,
  dismissUpdateVersion,
  getDismissedUpdateVersion,
  normalizeVersion,
  UPDATE_CACHE_KEY,
  UPDATE_DISMISSED_KEY,
} from '../src/lib/updateCheck';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const runLiveTests = process.env.RUN_LIVE_TESTS === '1' || process.env.CI !== 'true';

function walkFiles(dir: string, ext: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, ext));
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out;
}

describe('MV3 manifest, icons & static safety (A1, A4, D4, D5)', () => {
  it('validates manifest.json permissions, host_permissions, and PNG icons', () => {
    const manifestPath = path.join(ROOT, 'public', 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual([
      'sidePanel',
      'storage',
      'alarms',
      'identity',
      'activeTab',
      'scripting',
      'contextMenus',
    ]);
    expect(manifest.host_permissions).toEqual([
      'https://lalyvip.com/*',
      'https://halo.lalyvip.com/*',
    ]);
    expect(manifest.side_panel?.default_path).toBe('sidepanel.html');
    expect(manifest.background?.service_worker).toBe('background.js');

    const logoPath = path.join(ROOT, 'public', 'logo.svg');
    expect(fs.existsSync(logoPath)).toBe(true);
    const logoSvg = fs.readFileSync(logoPath, 'utf8');
    expect(logoSvg).toContain('<svg');
    expect(logoSvg).toContain('#000000');

    for (const size of ['16', '32', '48', '128']) {
      const iconRel = manifest.icons[size];
      const iconPath = path.join(ROOT, 'public', iconRel);
      expect(fs.existsSync(iconPath)).toBe(true);
      const buf = fs.readFileSync(iconPath);
      expect(buf.subarray(0, 4).toString('hex')).toBe('89504e47');
      expect(buf.readUInt32BE(16)).toBe(Number(size));
      expect(buf.readUInt32BE(20)).toBe(Number(size));
    }
  });

  it('contains zero eval/new Function and restricts POST to allowlisted endpoints only', () => {
    const files = [
      ...walkFiles(path.join(ROOT, 'src'), '.ts'),
      ...walkFiles(path.join(ROOT, 'src'), '.tsx'),
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/\beval\s*\(/);
      expect(content).not.toMatch(/\bnew\s+Function\s*\(/);
      if (/\/api\/submissions/i.test(content) && !/githubTrending\.ts$/.test(file)) {
        throw new Error(`Unexpected /api/submissions reference in ${file}`);
      }
      if (/method\s*:\s*['"]POST['"]/i.test(content)) {
        if (/githubSearch\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/trending/api/translate');
        } else if (/githubTrending\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/trending/api/submissions');
        } else if (/deepSearch\.ts$/.test(file)) {
          expect(content).toContain('/api/v3/search-pools/mark');
        } else if (/auth\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/auth');
        } else if (/favorites\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/account/api/favorites');
        } else if (/claims\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/account/api/claims');
        } else if (/notifications\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/account/api/notifications');
        } else if (/reminders\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/account/api/reminders');
        } else if (/tickets\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/deal/api/tickets');
        } else if (/aiNews\.ts$/.test(file)) {
          expect(content).toContain('follows');
        } else if (/resetEnhancements\.ts$/.test(file)) {
          expect(content).toContain('follows');
          expect(content).toContain('https://lalyvip.com/deal/api/resets/events');
        } else if (/subscriptions\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/account/api/subscriptions');
        } else if (/follows\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/account/api/me/follows');
        } else if (/browserSnapshot\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/account/api/me/telegram/bind');
        } else if (/translateApi\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/deal/api/translate');
        } else if (/shortlinkClient\.ts$/.test(file)) {
          expect(content).toContain('https://lalyvip.com/deal/api/shortlink');
        } else {
          throw new Error(`Unexpected POST request in ${file}`);
        }
      }
    }
  });
});

describe('Search engines & GitHub federated search (C1, C4, C5)', () => {
  it('builds encoded URLs for all 5 external search engines', () => {
    const external = SEARCH_ENGINES.filter((e) => e.external);
    expect(external).toHaveLength(5);
    expect(SEARCH_ENGINES.some((e) => e.id === 'penetrate' && !e.external)).toBe(true);
    expect(buildExternalSearchUrl('google', '游戏 引擎')).toBe(
      'https://www.google.com/search?q=%E6%B8%B8%E6%88%8F%20%E5%BC%95%E6%93%8E'
    );
    expect(buildExternalSearchUrl('baidu', '游戏')).toBe(
      'https://www.baidu.com/s?wd=%E6%B8%B8%E6%88%8F'
    );
    expect(buildExternalSearchUrl('bing', '游戏')).toBe(
      'https://www.bing.com/search?q=%E6%B8%B8%E6%88%8F'
    );
    expect(buildExternalSearchUrl('ddg', '游戏')).toBe(
      'https://duckduckgo.com/?q=%E6%B8%B8%E6%88%8F'
    );
    expect(buildExternalSearchUrl('github', '游戏')).toBe(
      'https://github.com/search?q=%E6%B8%B8%E6%88%8F&type=repositories'
    );
  });

  it.skipIf(!runLiveTests)('runs live federated GitHub search for Chinese query "游戏"', async () => {
    const res = await searchGithubFederated('游戏', { limit: 10, full: true });
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.total).toBeGreaterThan(0);
    const hasEnglishRepo = res.items.some((r) => /[a-z]/i.test(r.full_name));
    expect(hasEnglishRepo).toBe(true);
    expect(typeof res.items[0].tracked).toBe('boolean');
  }, 15000);

  it('requests and polls GitHub repo translation via /trending/api/translate', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status: 'completed', translatedDesc: '开源游戏引擎' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          exists: true,
          item: { status: 'completed', translatedDesc: '开源游戏引擎' },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const reqRes = await requestGithubTranslation('godotengine/godot', 'Multi-platform game engine', {
        force: false,
        boostPriority: true,
      });
      expect(reqRes.status).toBe('completed');
      expect(reqRes.translatedDesc).toBe('开源游戏引擎');
      expect(fetchMock.mock.calls[0][0]).toBe('https://lalyvip.com/trending/api/translate');
      expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');

      const pollRes = await pollGithubTranslation('godotengine/godot', 'Multi-platform game engine');
      expect(pollRes.exists).toBe(true);
      expect(pollRes.item?.translatedDesc).toBe('开源游戏引擎');
      expect(String(fetchMock.mock.calls[1][0])).toContain(
        '/trending/api/translate?name=godotengine%2Fgodot'
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('deepSearch supports tiered public/penetrated modes, Bearer JWT + credentials, 401 RadarAuthError, partial layer errors, and admin mark writes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({
          query: '小豆',
          mode: 'public',
          public_summary: {
            offers_matched: 3,
            specs_matched: 1,
            hint: '穿透原始数据池需要登录（laly-account）',
          },
          total: 4,
          layers: {},
        }),
      })
      .mockResolvedValueOnce({
        status: 401,
        ok: false,
        json: async () => ({ error: 'unauthorized' }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({
          query: '小豆',
          mode: 'penetrated',
          user: 'demo',
          total: 1,
          marked_total: 1,
          layers: {
            raw_signals: {
              count_hint: 25,
              rows: [
                {
                  id: 219651,
                  title: '字节旗下：小豆邀请码接力',
                  body_excerpt: '求一个小豆邀请码',
                  source_key: 'dealradar:source:26',
                  url_normalized: 'https://www.nodeloc.com/t/119100',
                  marks: [
                    {
                      id: 1,
                      signal_id: 219651,
                      mark_type: 'useful',
                      note: '标记功能验证',
                      marked_by: 'demo#1',
                    },
                  ],
                },
              ],
            },
            primary_filtered_pool: { error: 'UndefinedColumn: test' },
            classified_pool: { rows: [] },
          },
        }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ ok: true, action: 'add', mark_id: 2, signal_id: 219651, mark_type: 'pinned' }),
      })
      .mockResolvedValueOnce({
        status: 400,
        ok: false,
        json: async () => ({ error: 'requires laly-account admin login (Bearer JWT or web session cookie)' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const publicRes = await searchRawPools('小豆', '');
      expect(publicRes.mode).toBe('public');
      expect(publicRes.public_summary?.offers_matched).toBe(3);
      expect(publicRes.public_summary?.specs_matched).toBe(1);
      expect(publicRes.layers.raw_signals.rows).toHaveLength(0);
      expect(fetchMock.mock.calls[0][1]?.headers).toEqual({});
      expect(fetchMock.mock.calls[0][1]?.credentials).toBe('include');
      expect(fetchMock.mock.calls[0][1]?.cache).toBe('no-store');

      await expect(searchRawPools('小豆', 'bad-token')).rejects.toBeInstanceOf(RadarAuthError);

      const res = await searchRawPools('小豆', 'valid-token', { accessToken: 'jwt-abc' });
      expect(fetchMock.mock.calls[2][0]).toBe(
        'https://lalyvip.com/radar-api/api/v3/search-pools?q=%E5%B0%8F%E8%B1%86&limit=25'
      );
      expect(fetchMock.mock.calls[2][1]?.headers).toEqual({
        'X-Radar-Token': 'valid-token',
        Authorization: 'Bearer jwt-abc',
      });
      expect(res.mode).toBe('penetrated');
      expect(res.user).toBe('demo');
      expect(res.layers.raw_signals.rows).toHaveLength(1);
      expect(res.layers.raw_signals.rows[0].signal_id).toBe(219651);
      expect(res.layers.raw_signals.rows[0].marks[0].mark_type).toBe('useful');
      expect(res.layers.primary_filtered_pool.error).toContain('UndefinedColumn');

      const addRes = await markSearchHit(
        { signalId: 219651, markType: 'pinned', action: 'add', note: '重点跟进', markedBy: 'demo#1' },
        'valid-token',
        'jwt-abc'
      );
      expect(addRes.ok).toBe(true);
      expect(fetchMock.mock.calls[3][0]).toBe(
        'https://lalyvip.com/radar-api/api/v3/search-pools/mark'
      );
      expect(fetchMock.mock.calls[3][1]?.method).toBe('POST');
      expect(fetchMock.mock.calls[3][1]?.credentials).toBe('include');
      expect(fetchMock.mock.calls[3][1]?.headers).toEqual({
        'Content-Type': 'application/json',
        'X-Radar-Token': 'valid-token',
        Authorization: 'Bearer jwt-abc',
      });

      await expect(
        markSearchHit({ signalId: 219651, markType: 'pinned', action: 'remove' }, 'valid-token')
      ).rejects.toThrow(/requires laly-account admin login/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('OAuth PKCE & Google/GitHub auth client', () => {
  it('computes RFC 7636 S256 PKCE challenge and builds/parses OAuth URLs', async () => {
    const challenge = await computePkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');

    const loginUrl = buildAuthLoginUrl({
      provider: 'github',
      redirectUri: 'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/oauth',
      codeChallenge: challenge,
      state: 'st-123',
    });
    expect(loginUrl).toContain(`${AUTH_BASE}/login?`);
    expect(loginUrl).toContain('provider=github');
    expect(loginUrl).toContain('code_challenge_method=S256');

    expect(
      parseAuthCallbackUrl(
        'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/oauth?code=c-999&state=st-123',
        'st-123'
      )
    ).toEqual({ code: 'c-999' });

    expect(() =>
      parseAuthCallbackUrl(
        'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/oauth?code=c-999&state=wrong',
        'st-123'
      )
    ).toThrow(/state/);
    expect(() =>
      parseAuthCallbackUrl(
        'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/oauth?error=access_denied',
        'st-123'
      )
    ).toThrow(/access_denied/);
  });

  it('executes launchWebAuthFlow, token exchange, refresh rotation, and logout cleanly', async () => {
    const fakeRedirect = 'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/oauth';
    vi.stubGlobal('chrome', {
      runtime: { lastError: undefined },
      identity: {
        getRedirectURL: () => fakeRedirect,
        launchWebAuthFlow: ({ url }: { url: string }, cb: (u: string) => void) => {
          const parsed = new URL(url);
          const state = parsed.searchParams.get('state');
          cb(`${fakeRedirect}?code=auth-code-1&state=${state}`);
        },
      },
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({
          access_token: 'jwt-1',
          expires_in: 1800,
          refresh_token: 'rt-1',
          user: {
            id: 'u-1',
            display_name: 'Laly Tester',
            email: 'tester@lalyvip.com',
            role: 'admin',
            providers: ['github'],
          },
        }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ ok: true }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({
          access_token: 'jwt-2',
          expires_in: 1800,
          refresh_token: 'rt-2',
          user: {
            id: 'u-1',
            display_name: 'Laly Tester',
            email: 'tester@lalyvip.com',
            role: 'admin',
            providers: ['github'],
          },
        }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ ok: true }),
      })
      .mockResolvedValueOnce({
        status: 401,
        ok: false,
        json: async () => ({ error: 'unauthorized' }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({
          access_token: 'jwt-web-1',
          expires_in: 1800,
          refresh_token: 'rt-web-1',
          user: {
            id: 'u-2',
            display_name: 'Web Synced User',
            email: 'sync@lalyvip.com',
            role: 'user',
            providers: ['google'],
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const session = await loginWithProvider('github');
      expect(session.access_token).toBe('jwt-1');
      expect(session.user.role).toBe('admin');
      expect(fetchMock.mock.calls[0][0]).toBe(`${AUTH_BASE}/exchange`);
      expect(fetchMock.mock.calls[1][0]).toBe(`${AUTH_BASE}/bridge-cookie`);
      expect(fetchMock.mock.calls[1][1]?.credentials).toBe('include');

      const stored = await loadAuthSession();
      expect(stored?.refresh_token).toBe('rt-1');

      const refreshed = await refreshAuthSession(session);
      expect(refreshed.access_token).toBe('jwt-2');
      expect(refreshed.refresh_token).toBe('rt-2');
      expect(fetchMock.mock.calls[2][0]).toBe(`${AUTH_BASE}/refresh`);

      await logoutAuthSession();
      expect(fetchMock.mock.calls[3][0]).toBe(`${AUTH_BASE}/logout`);
      expect(fetchMock.mock.calls[3][1]?.credentials).toBe('include');
      expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toMatchObject({
        refresh_token: 'rt-2',
        also_logout_web: true,
      });
      expect(await loadAuthSession()).toBeNull();

      // Web -> Extension session exchange: 401 returns null, 200 persists session
      expect(await syncSessionFromWeb()).toBeNull();
      const synced = await syncSessionFromWeb();
      expect(synced?.user.display_name).toBe('Web Synced User');
      expect(fetchMock.mock.calls[5][0]).toBe(`${AUTH_BASE}/session-exchange`);
      expect(fetchMock.mock.calls[5][1]?.credentials).toBe('include');
      expect((await loadAuthSession())?.access_token).toBe('jwt-web-1');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Six live source adapters', () => {
  it.skipIf(!runLiveTests)('deals adapter fetches independent clues and must_grab feeds and sorts newest first (B1-1~B1-5)', async () => {
    const [cluesZh, cluesEn, mustGrab] = await Promise.all([
      fetchDeals('clues', { forceRefresh: true, lang: 'zh' }),
      fetchDeals('clues', { forceRefresh: false, lang: 'en' }),
      fetchDeals('must_grab', { forceRefresh: true, lang: 'zh' }),
    ]);
    expect(cluesZh.cards.length).toBe(50);
    expect(cluesZh.totalCount).toBeGreaterThan(100);
    expect(cluesZh.hasMore).toBe(true);
    expect(cluesZh.cards[0].favKey?.startsWith('deal:')).toBe(true);
    const page2 = await fetchMoreDeals(cluesZh, { lang: 'zh' });
    expect(page2.cards.length).toBeGreaterThan(50);
    expect(new Set(page2.cards.map((c) => c.id)).size).toBe(page2.cards.length);
    expect(page2.nextOffset).toBeGreaterThan(50);
    expect(mustGrab.cards.length).toBeGreaterThan(0);
    expect(mustGrab.cards.length).toBeLessThanOrEqual(100);
    expect(mustGrab.mustGrab).toBe(true);
    expect(cluesZh.categoryChips.length).toBeGreaterThan(0);
    expect(cluesZh.cards.some((c) => Boolean(c.createdAt))).toBe(true);
    expect(cluesEn.cards.some((c) => /[A-Za-z]{4,}/.test(c.title))).toBe(true);

    const sortedByNewest = sortDealCards(cluesZh.cards, 'newest');
    const firstTs = Date.parse(sortedByNewest[0].createdAt || '');
    const lastTs = Date.parse(sortedByNewest[sortedByNewest.length - 1].createdAt || '');
    expect(firstTs).toBeGreaterThanOrEqual(lastTs);
  }, 20000);

  it('sorts deal cards cleanly across newest, score, expires, and server modes', () => {
    const soonExp = new Date(Date.now() + 2 * 86400_000).toISOString();
    const laterExp = new Date(Date.now() + 5 * 86400_000).toISOString();
    const mockDeals: RadarCard[] = [
      {
        id: 'deal:clues:1',
        title: 'Old high score',
        badges: [],
        score: 9.5,
        createdAt: '2026-11-10T00:00:00Z',
        expiresAt: laterExp,
        filterKeys: {},
        searchText: 'old',
      },
      {
        id: 'deal:clues:2',
        title: 'New lower score',
        badges: [],
        score: 5.0,
        createdAt: '2026-11-26T08:00:00Z',
        expiresAt: soonExp,
        filterKeys: {},
        searchText: 'new',
      },
    ];
    expect(sortDealCards(mockDeals, 'newest').map((c) => c.id)).toEqual([
      'deal:clues:2',
      'deal:clues:1',
    ]);
    expect(sortDealCards(mockDeals, 'score').map((c) => c.id)).toEqual([
      'deal:clues:1',
      'deal:clues:2',
    ]);
    expect(sortDealCards(mockDeals, 'expires').map((c) => c.id)).toEqual([
      'deal:clues:2',
      'deal:clues:1',
    ]);
    expect(sortDealCards(mockDeals, 'server').map((c) => c.id)).toEqual([
      'deal:clues:1',
      'deal:clues:2',
    ]);
  });

  it.skipIf(!runLiveTests)('aiGuide adapter parses cn & global data.js + data.en.js and deduplicates collectBenefits (B2, B3)', async () => {
    const [cn, cnEn, global] = await Promise.all([
      fetchAiGuide('cn', { forceRefresh: true, lang: 'zh' }),
      fetchAiGuide('cn', { forceRefresh: true, lang: 'en' }),
      fetchAiGuide('global', { forceRefresh: true, lang: 'zh' }),
    ]);

    expect(cn.vendorCount).toBeGreaterThanOrEqual(200);
    expect(cn.boards.length).toBe(7);
    expect(cnEn.vendorCount).toBeGreaterThanOrEqual(200);
    expect(cnEn.boards.some((b) => /[A-Za-z]/.test(b.n))).toBe(true);
    expect(global.vendorCount).toBeGreaterThanOrEqual(200);
    expect(global.boards.length).toBe(10);
    expect(cn.benefits.some((c) => c.filterKeys.rec === true)).toBe(true);
    expect(global.benefits.some((c) => c.filterKeys.noCard === true)).toBe(true);
    expect(cn.pricing.some((c) => c.filterKeys.hasFree === true)).toBe(true);

    // Keling AI should appear with pricing table (4 tiers) & benefit entries
    const kelingPrice = cn.pricing.find((c) => c.title.includes('可灵'));
    expect(kelingPrice).toBeDefined();
    expect(kelingPrice?.pricingTable?.rows.length).toBe(4);
  }, 20000);

  it('deduplicates collectBenefits across free and new-user perks', () => {
    const dedup = collectBenefits([
      {
        id: 1,
        n: 'TestAI',
        r: 1,
        p: {
          f: '免费版每月赠送少量额度',
          rows: [['免费版', '0 元/月', '—', '每月赠送额度']],
        },
        b: [
          ['免费版', '每月赠送少量额度'],
          ['新客福利', '注册送 100 积分'],
        ],
      },
    ]);
    expect(dedup).toHaveLength(2);
    expect(dedup[0].kind).toBe('free');
    expect(dedup[1].kind).toBe('new');
  });

  it.skipIf(!runLiveTests)('cloudProviders adapter uses live /deal/api/catalog/vps-cn and cloud-global v2 endpoints (B4, B5)', async () => {
    const [cn, global, globalEn] = await Promise.all([
      fetchCloudProviders('cn', { forceRefresh: true, lang: 'zh' }),
      fetchCloudProviders('global', { forceRefresh: true, lang: 'zh' }),
      fetchCloudProviders('global', { forceRefresh: true, lang: 'en' }),
    ]);
    expect(cn.totalCount).toBeGreaterThanOrEqual(40);
    expect(cn.freeKindChips.map((c) => c.key)).toEqual([
      'newuser',
      'olduser',
      'superbenefit',
      'freeride',
      'free',
    ]);
    expect(cn.cards.some((c) => c.filterKeys.renewSame === true)).toBe(true);
    expect(cn.cards.some((c) => c.filterKeys.oldUserOk === true)).toBe(true);

    expect(global.totalCount).toBeGreaterThanOrEqual(500);
    expect(globalEn.totalCount).toBeGreaterThanOrEqual(500);
    expect(globalEn.cards.some((c) => /[A-Za-z]{6,}/.test(c.warningText || ''))).toBe(true);
    expect((global.typeChips ?? []).length).toBeGreaterThanOrEqual(5);
    expect((global.gateChips ?? []).some((g) => g.key === 'L0')).toBe(true);
    expect((global.kindTotals?.forever ?? 0)).toBeGreaterThan(100);
    expect((global.kindTotals?.trial ?? 0)).toBeGreaterThan(50);
    expect(global.cards.some((c) => c.filterKeys.zeroTrap === true)).toBe(true);
    expect(global.cards.some((c) => c.filterKeys.cnAccess === true)).toBe(true);
    expect(global.cards.some((c) => c.filterKeys.noKeepalive === true)).toBe(true);
    expect(global.cards.some((c) => c.filterKeys.commercial === true)).toBe(true);

    const paidCard = global.cards.find((c) => c.filterKeys.kind === 'paid');
    expect(paidCard).toBeDefined();
    expect(paidCard?.badges.some((b) => b.text.includes('对照'))).toBe(true);
  }, 20000);

  it('formats fuli descriptions and translates tags cleanly in zh/en', () => {
    expect(formatFuliDescription('trial_credit | official_verified | ¥0.00 (unvalued)', 'zh')).toBe(
      ''
    );
    expect(formatFuliDescription('trial_credit | official_verified | ¥0.00 (unvalued)', 'en')).toBe(
      ''
    );
    expect(
      formatFuliDescription('trial_credit | official_verified | ¥120.00 (estimated)', 'zh')
    ).toBe('参考价值 ¥120');
    expect(formatFuliDescription('每天 20 积分，最多生成 10 首歌', 'zh')).toBe(
      '每天 20 积分，最多生成 10 首歌'
    );
    expect(translateFuliTag('always_free', 'zh')).toBe('永久免费');
    expect(translateFuliTag('免费试用', 'en')).toBe('Free Trial');
  });

  it.skipIf(!runLiveTests)('navBootstrap adapter loads v2 /deal/api/nav/fuli categories, clean descriptions, and bilingual zh/en (B6)', async () => {
    const [navZh, navEn] = await Promise.all([
      fetchNavBootstrap({ forceRefresh: true, lang: 'zh' }),
      fetchNavBootstrap({ forceRefresh: false, lang: 'en' }),
    ]);
    expect(navZh.treeGroups.length).toBeGreaterThanOrEqual(8);
    expect(navZh.totalSites).toBeGreaterThanOrEqual(500);
    expect(navZh.topTagChips.length).toBeGreaterThanOrEqual(15);
    expect(Array.isArray(navZh.allCards[0].filterKeys.tags)).toBe(true);
    expect(navEn.treeGroups.some((g) => /[A-Za-z]{3,}/.test(g.category.name))).toBe(true);

    // Ensure no raw unvalued or bogus enum-only summaries leak into Chinese UI summaries
    expect(navZh.allCards.some((c) => (c.summary || '').includes('(unvalued)'))).toBe(false);
    expect(navZh.allCards.some((c) => (c.summary || '').includes('待估值'))).toBe(false);
  }, 25000);

  it.skipIf(!runLiveTests)('blog adapter fetches Halo posts, builds categories/tags, and sorts correctly', async () => {
    const blog = await fetchBlogPosts({ forceRefresh: true, lang: 'zh' });
    expect(blog.totalCount).toBeGreaterThan(50);
    expect(blog.categoryChips.length).toBeGreaterThan(0);
    expect(blog.tagChips.length).toBeGreaterThan(0);
    expect(blog.cards[0].url?.startsWith('https://halo.lalyvip.com/')).toBe(true);
  }, 20000);

  it('sorts blog cards cleanly by newest, views, and pinned', () => {
    const mockPosts: RadarCard[] = [
      {
        id: 'blog:1',
        title: 'Older High Views',
        badges: [],
        createdAt: '2026-11-10T00:00:00Z',
        views: 500,
        pinned: false,
        filterKeys: {},
        searchText: 'older',
      },
      {
        id: 'blog:2',
        title: 'Newest Pinned',
        badges: [],
        createdAt: '2026-11-26T00:00:00Z',
        views: 10,
        pinned: true,
        filterKeys: {},
        searchText: 'newest',
      },
      {
        id: 'blog:3',
        title: 'Middle Unpinned',
        badges: [],
        createdAt: '2026-11-20T00:00:00Z',
        views: 100,
        pinned: false,
        filterKeys: {},
        searchText: 'middle',
      },
    ];

    expect(sortBlogCards(mockPosts, 'newest').map((c) => c.id)).toEqual([
      'blog:2',
      'blog:3',
      'blog:1',
    ]);
    expect(sortBlogCards(mockPosts, 'views').map((c) => c.id)).toEqual([
      'blog:1',
      'blog:3',
      'blog:2',
    ]);
    expect(sortBlogCards(mockPosts, 'pinned').map((c) => c.id)).toEqual([
      'blog:2',
      'blog:3',
      'blog:1',
    ]);
  });

  it('fetches blog posts via primary /deal/api/blog/feed with ETag/304 and falls back to Halo on 404/501/network error (AC-6)', async () => {
    await storageRemove('cache:blog:posts:v1');
    await storageRemove('cache:blog:feed:etag:v1');

    const fetchMock = vi
      .fn()
      // 1. Primary /deal/api/blog/feed 200 + ETag
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ etag: 'W/"blog-etag-1"' }),
        json: async () => ({
          ok: true,
          data: {
            items: [
              {
                id: 'post-42',
                slug: 'ai-guide-42',
                title: 'Aggregated Halo Post',
                summary: 'Read-only blog proxy summary',
                permalink: '/archives/ai-guide-42',
                published_at: '2026-12-04T08:00:00Z',
                author: 'Laly',
                views: 120,
                pinned: true,
                categories: [{ slug: 'guides', name: 'AI 指南' }],
                tags: [{ slug: 'flywheel-guide', name: 'flywheel-guide' }],
              },
            ],
          },
        }),
      })
      // 2. Primary /deal/api/blog/feed 304 Not Modified -> sends If-None-Match & reuses cache
      .mockResolvedValueOnce({
        ok: false,
        status: 304,
        headers: new Headers(),
      })
      // 3. Primary 404 -> falls back to HALO_POSTS_API
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: new Headers(),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          hasNext: false,
          totalPages: 1,
          items: [
            {
              metadata: { name: 'halo-raw-404' },
              spec: { title: 'Halo 404 Fallback Post', slug: 'halo-404', publishTime: '2026-12-03T10:00:00Z' },
              status: { permalink: '/archives/halo-404', excerpt: 'Direct Halo fallback' },
              categories: [{ metadata: { name: 'cat-1' }, spec: { displayName: '教程', slug: 'tut' } }],
              tags: [],
            },
          ],
        }),
      })
      // 4. Primary 501 -> falls back to HALO_POSTS_API
      .mockResolvedValueOnce({
        ok: false,
        status: 501,
        headers: new Headers(),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          hasNext: false,
          totalPages: 1,
          items: [
            {
              metadata: { name: 'halo-raw-501' },
              spec: { title: 'Halo 501 Fallback Post', slug: 'halo-501' },
              status: { permalink: '/archives/halo-501' },
            },
          ],
        }),
      })
      // 5. Primary network error -> falls back to HALO_POSTS_API
      .mockRejectedValueOnce(new Error('network timeout'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          hasNext: false,
          totalPages: 1,
          items: [
            {
              metadata: { name: 'halo-raw-net' },
              spec: { title: 'Halo Network Fallback Post', slug: 'halo-net' },
              status: { permalink: '/archives/halo-net' },
            },
          ],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const primary = await fetchBlogPosts({ forceRefresh: true, lang: 'zh' });
      expect(fetchMock.mock.calls[0][0]).toBe(`${DEAL_BLOG_FEED_API}?page=1&page_size=100`);
      expect(primary.fromCache).toBe(false);
      expect(primary.guidesCount).toBe(1);
      expect(primary.cards[0].id).toBe('blog:post-42');
      expect(primary.cards[0].favKey).toBe('post:blog:post-42');
      expect(primary.cards[0].url).toBe('https://halo.lalyvip.com/archives/ai-guide-42');

      // Expire blog cache timestamp so next non-forced fetch probes primary with If-None-Match
      await storageSet('cache:blog:posts:v1', {
        fetchedAt: Date.now() - BLOG_CACHE_TTL_MS - 5000,
        data: (await getCached<unknown[]>('cache:blog:posts:v1', Number.MAX_SAFE_INTEGER))?.data,
      });
      const revalidated = await fetchBlogPosts({ forceRefresh: false, lang: 'zh' });
      expect(fetchMock.mock.calls[1][0]).toBe(`${DEAL_BLOG_FEED_API}?page=1&page_size=100`);
      expect((fetchMock.mock.calls[1][1]?.headers as Record<string, string>)['If-None-Match']).toBe(
        'W/"blog-etag-1"'
      );
      expect(revalidated.fromCache).toBe(true);
      expect(revalidated.cards[0].id).toBe('blog:post-42');

      // 404 fallback
      const fallback404 = await fetchBlogPosts({ forceRefresh: true, lang: 'zh' });
      expect(fetchMock.mock.calls[2][0]).toBe(`${DEAL_BLOG_FEED_API}?page=1&page_size=100`);
      expect(fetchMock.mock.calls[3][0]).toBe(`${HALO_POSTS_API}?page=1&size=200`);
      expect(fallback404.cards[0].id).toBe('blog:halo-raw-404');

      // 501 fallback
      const fallback501 = await fetchBlogPosts({ forceRefresh: true, lang: 'zh' });
      expect(fetchMock.mock.calls[5][0]).toBe(`${HALO_POSTS_API}?page=1&size=200`);
      expect(fallback501.cards[0].id).toBe('blog:halo-raw-501');

      // Network error fallback
      const fallbackNet = await fetchBlogPosts({ forceRefresh: true, lang: 'zh' });
      expect(fetchMock.mock.calls[7][0]).toBe(`${HALO_POSTS_API}?page=1&size=200`);
      expect(fallbackNet.cards[0].id).toBe('blog:halo-raw-net');
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:blog:posts:v1');
      await storageRemove('cache:blog:feed:etag:v1');
    }
  });

  it('paginates /deal/api/blog/feed across pages and deduplicates overlapping entries', async () => {
    await storageRemove('cache:blog:posts:v1');
    await storageRemove('cache:blog:feed:etag:v1');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          meta: { page: 1, page_size: 100, has_next: true, total_pages: 2 },
          data: {
            items: [
              { id: 'post-1', slug: 'post-1', title: 'First Post', permalink: '/archives/post-1' },
              { id: 'post-2', slug: 'post-2', title: 'Shared Post', permalink: '/archives/post-2' },
            ],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          meta: { page: 2, page_size: 100, has_next: false, total_pages: 2 },
          data: {
            items: [
              { id: 'post-2', slug: 'post-2', title: 'Shared Post Dup', permalink: '/archives/post-2' },
              { id: 'post-3', slug: 'post-3', title: 'Third Post', permalink: '/archives/post-3' },
            ],
          },
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const res = await fetchBlogPosts({ forceRefresh: true, lang: 'zh' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][0]).toBe(`${DEAL_BLOG_FEED_API}?page=1&page_size=100`);
      expect(fetchMock.mock.calls[1][0]).toBe(`${DEAL_BLOG_FEED_API}?page=2&page_size=100`);
      expect(res.cards.map((c) => c.id)).toEqual(['blog:post-1', 'blog:post-2', 'blog:post-3']);
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:blog:posts:v1');
      await storageRemove('cache:blog:feed:etag:v1');
    }
  });

  it('derives Halo post favorite defaults (source_site, badge, route) in buildFavoriteCreatePayload & toggleFavoriteItem', async () => {
    await storageRemove(FAVORITES_STORAGE_KEY);
    const payloadDefault = buildFavoriteCreatePayload({
      item_key: 'post:blog:post-42',
      item_type: 'post',
      source_site: 'lalyvip.com',
      title: 'Aggregated Halo Post',
      url: 'https://halo.lalyvip.com/archives/ai-guide-42',
      meta: { badges: ['AI 指南'] },
      folder: 'default',
      note: '',
      updated_at: '2026-12-04T00:00:00Z',
    });
    expect(payloadDefault.source_site).toBe('halo.lalyvip.com');
    expect(payloadDefault.badge).toBe('AI 指南');
    expect(payloadDefault.route).toBe('/blog');

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, data: { id: 'fav-blog-1' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const toggled = await toggleFavoriteItem(
        {
          item_key: 'post:blog:post-99',
          item_type: 'post',
          source_site: '',
          title: 'Fallback Badge Post',
          url: 'https://halo.lalyvip.com/archives/post-99',
        },
        'jwt-blog-1',
        true
      );
      expect(toggled.favorited).toBe(true);
      expect(toggled.items[0].source_site).toBe('halo.lalyvip.com');
      expect(toggled.items[0].badge).toBe('博客');
      expect(toggled.items[0].route).toBe('/blog');

      const sentBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
      expect(sentBody.source_site).toBe('halo.lalyvip.com');
      expect(sentBody.badge).toBe('博客');
      expect(sentBody.route).toBe('/blog');
    } finally {
      vi.unstubAllGlobals();
      await storageRemove(FAVORITES_STORAGE_KEY);
    }
  });
});

describe('Local notes scratchpad storage', () => {
  it('initializes default blank note, derives labels, and persists updates', async () => {
    const initial = await loadNotesState();
    expect(initial.notes).toHaveLength(1);
    expect(initial.activeId).toBe(initial.notes[0].id);
    expect(deriveNoteTabLabel(initial.notes[0], 'zh')).toBe('未命名便签');
    expect(deriveNoteTabLabel(initial.notes[0], 'en')).toBe('Untitled');

    const second = createBlankNote(1700000000000);
    second.content = '  第一行草稿内容\n第二行  ';
    expect(deriveNoteTabLabel(second, 'zh')).toBe('第一行草稿内容');

    second.title = '快速备忘';
    await saveNotesState({ activeId: second.id, notes: [initial.notes[0], second] });
    const reloaded = await loadNotesState();
    expect(reloaded.notes).toHaveLength(2);
    expect(reloaded.activeId).toBe(second.id);
    expect(reloaded.notes[1].title).toBe('快速备忘');
  });

  it('derives image-only note tab labels and persists/cleans image blobs cleanly', async () => {
    const imgOnly = createBlankNote(1700000001000);
    imgOnly.images = [
      { id: 'img-1', mimeType: 'image/webp', width: 100, height: 100, size: 120, createdAt: 1 },
      { id: 'img-2', mimeType: 'image/png', width: 200, height: 200, size: 240, createdAt: 2 },
    ];
    expect(deriveNoteTabLabel(imgOnly, 'zh')).toBe('[2 张图]');
    expect(deriveNoteTabLabel(imgOnly, 'en')).toBe('[2 imgs]');

    const b1 = new Blob(['hello-img-1'], { type: 'image/png' });
    const b2 = new Blob(['hello-img-2'], { type: 'image/webp' });
    await saveNoteImageBlob('img-1', b1);
    await saveNoteImageBlob('img-2', b2);

    const fetched1 = await getNoteImageBlob('img-1');
    expect(fetched1).not.toBeNull();
    expect(fetched1?.size).toBe(b1.size);

    await deleteNoteImageBlob('img-1');
    expect(await getNoteImageBlob('img-1')).toBeNull();
    expect(await getNoteImageBlob('img-2')).not.toBeNull();

    await deleteNoteImageBlobs(['img-2']);
    expect(await getNoteImageBlob('img-2')).toBeNull();
  });
});

describe('Tiered cache TTLs & stale deals revalidation', () => {
  it('uses short TTLs for live feeds and bypasses expired deals cache with no-store', async () => {
    expect(DEALS_CACHE_TTL_MS).toBe(180_000);
    expect(BLOG_CACHE_TTL_MS).toBe(600_000);
    expect(CACHE_TTL_MS).toBe(1_800_000);
    expect(getTabCacheTtlMs('deals')).toBe(180_000);
    expect(getTabCacheTtlMs('blog')).toBe(600_000);
    expect(getTabCacheTtlMs('ai-cn')).toBe(1_800_000);
    expect(getTabCacheTtlMs('nav')).toBe(1_800_000);

    await storageSet('cache:v7:deals:clues', {
      fetchedAt: Date.now() - (DEALS_CACHE_TTL_MS + 60_000),
      data: {
        must_grab: false,
        totals: { all: 1 },
        deals: [{ id: 1, title: 'Stale cached deal' }],
      },
    });

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        must_grab: false,
        total: 1,
        has_more: false,
        totals: { all: 1 },
        deals: [{ id: 999, title: 'Fresh newest deal', created_at: '2026-11-26T14:55:00Z' }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const res = await fetchDeals('clues', { forceRefresh: false, lang: 'zh' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        `https://lalyvip.com/deal/api/v2/deals?pool=clues&sort=latest&min_score=${DEALS_DEFAULT_MIN_SCORE}&page=1&page_size=50&limit=50&offset=0&fields=compact&lang=zh`
      );
      expect(fetchMock.mock.calls[0][1]?.cache).toBe('no-store');
      expect(res.cards[0].title).toBe('Fresh newest deal');
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:v7:deals:clues');
    }
  });

  it('purges legacy cache:v1-v6 keys without touching user data, preserves scrolled pages on head refresh, and appends cache-buster on forceRefresh', async () => {
    await storageSet('cache:v4:deals:clues', { obsolete: true });
    await storageSet('cache:v5:deals:clues', { obsolete: true });
    await storageSet('cache:v6:deals:clues', { obsolete: true });
    await storageSet('cache:v3:ai:cn:zh', { obsolete: true });
    await storageSet('cache:v3:vps-cn:zh', { obsolete: true });
    await storageSet('cache:v3:nav:fuli:zh', { obsolete: true });
    await storageSet('cache:v4:nav:fuli', { items: [], boards: [] });
    await storageSet('cache:v7:deals:clues', {
      fetchedAt: Date.now(),
      data: { must_grab: false, totals: { all: 1 }, deals: [{ id: 101, title: 'Cached v7 deal' }] },
    });
    await storageSet('laly_radar_notes_v1', [{ id: 'keep-me' }]);

    await purgeLegacyCaches();

    const storedV4 = await getCached('cache:v4:deals:clues', DEALS_CACHE_TTL_MS);
    const storedV5 = await getCached('cache:v5:deals:clues', DEALS_CACHE_TTL_MS);
    const storedV6 = await getCached('cache:v6:deals:clues', DEALS_CACHE_TTL_MS);
    const cachedV7 = await getCached('cache:v7:deals:clues', DEALS_CACHE_TTL_MS);
    expect(storedV4).toBeNull();
    expect(storedV5).toBeNull();
    expect(storedV6).toBeNull();
    expect(await storageGet('cache:v3:ai:cn:zh')).toBeNull();
    expect(await storageGet('cache:v3:vps-cn:zh')).toBeNull();
    expect(await storageGet('cache:v3:nav:fuli:zh')).toBeNull();
    expect(await storageGet('cache:v4:nav:fuli')).toEqual({ items: [], boards: [] });
    expect(cachedV7?.data).toBeTruthy();
    await storageRemove('cache:v4:nav:fuli');
    expect(await storageGet<Array<{ id: string }>>('laly_radar_notes_v1')).toEqual([
      { id: 'keep-me' },
    ]);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        must_grab: false,
        total: 120,
        has_more: true,
        totals: { all: 120, by_category: { ai_credit: 60 } },
        deals: [{ id: 202, title: 'Force refreshed deal', created_at: '2026-11-27T03:00:00Z' }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const res = await fetchDeals('clues', { forceRefresh: true, lang: 'zh' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toMatch(
        /^https:\/\/lalyvip\.com\/deal\/api\/v2\/deals\?pool=clues&sort=latest&min_score=4&page=1&page_size=50&limit=50&offset=0&fields=compact&lang=zh&_t=\d+$/
      );
      expect(fetchMock.mock.calls[0][1]?.cache).toBe('no-store');
      expect(res.cards[0].title).toBe('Force refreshed deal');
      expect(res.totalCount).toBe(120);

      // Head-merge auto-refresh should prepend newest items without discarding scrolled page-2 items
      const scrolledState = {
        ...res,
        cards: [
          ...res.cards,
          {
            id: 'deal:clues:150',
            title: 'Page 2 item',
            badges: [],
            filterKeys: { category: 'ai_credit' },
            searchText: 'page 2',
          },
        ],
        nextOffset: 100,
      };
      const merged = await fetchDeals('clues', {
        forceRefresh: true,
        lang: 'zh',
        preserveExisting: scrolledState,
      });
      expect(merged.cards.map((c) => c.id)).toEqual(['deal:clues:202', 'deal:clues:150']);
      expect(merged.nextOffset).toBe(100);
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:v7:deals:clues');
      await storageRemove('laly_radar_notes_v1');
    }
  });

  it('uses include_totals=0 on pagination/filtered queries, enforces 429 Retry-After backoff, and omits no-store on semi-static non-forced fetches', async () => {
    await resetDealsBackoffForTest();
    await storageRemove('cache:v2:fuli:bootstrap');
    await storageRemove('cache:v1:rankings');

    const firstPage = {
      cards: [
        {
          id: 'deal:clues:10',
          title: 'First item',
          badges: [],
          filterKeys: { category: 'ai_credit' },
          searchText: 'first',
        },
      ],
      categoryChips: [{ key: 'ai_credit', label: 'AI 额度', count: 716 }],
      totalCount: 3350,
      matchedTotal: 716,
      hasMore: true,
      nextOffset: 50,
      pagination: {
        page: 1,
        page_size: 50,
        total: 716,
        total_pages: 15,
        offset: 0,
        has_prev: false,
        has_more: true,
        has_next: true,
        next_cursor: null,
        max_jump_page: null,
        mode: 'offset' as const,
      },
      querySignature: 'newest|ai_credit|',
      fetchedAt: Date.now(),
      mustGrab: false,
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        must_grab: false,
        total: 716,
        has_more: true,
        totals: {},
        deals: [
          {
            id: 222,
            title: 'Filtered AI deal',
            category: 'ai_credit',
            created_at: '2026-11-27T05:00:00Z',
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      // Filtered query with existing chips appends include_totals=0 and keeps full-catalog chips/totalCount
      const filtered = await fetchDeals('clues', {
        forceRefresh: false,
        lang: 'zh',
        category: 'ai_credit',
        existingChips: firstPage.categoryChips,
        existingTotalCount: firstPage.totalCount,
      });
      expect(String(fetchMock.mock.calls[0][0])).toBe(
        'https://lalyvip.com/deal/api/v2/deals?pool=clues&sort=latest&min_score=4&category=ai_credit&page=1&page_size=50&limit=50&offset=0&include_totals=0&fields=compact&lang=zh'
      );
      expect(filtered.totalCount).toBe(3350);
      expect(filtered.categoryChips).toEqual(firstPage.categoryChips);

      // Pagination (offset > 0) always appends include_totals=0
      await fetchMoreDeals(firstPage, { lang: 'zh', category: 'ai_credit' });
      expect(String(fetchMock.mock.calls[1][0])).toBe(
        'https://lalyvip.com/deal/api/v2/deals?pool=clues&sort=latest&min_score=4&category=ai_credit&page=2&page_size=50&limit=50&offset=50&include_totals=0&fields=compact&lang=zh'
      );

      // HTTP 429 with Retry-After cools down locally without immediately hitting network on next attempt
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ 'Retry-After': '3' }),
        json: async () => ({}),
      });
      await expect(fetchDeals('clues', { forceRefresh: true, lang: 'zh' })).rejects.toThrow(
        /429|频繁/
      );
      const callsBeforeCooldown = fetchMock.mock.calls.length;
      await expect(fetchDeals('clues', { forceRefresh: true, lang: 'zh' })).rejects.toThrow(
        /重试|retry/i
      );
      expect(fetchMock.mock.calls.length).toBe(callsBeforeCooldown);
      await resetDealsBackoffForTest();

      // Semi-static adapters omit cache:'no-store' by default, and use 'no-store' on forceRefresh: true
      await storageRemove('cache:v4:nav:fuli:zh');
      await storageRemove('cache:v2:rankings:value');
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          ok: true,
          data: {
            items: [],
            categories: [{ key: 'ai', label: 'AI', count: 0 }],
          },
          meta: {
            generated_date: '2026-11-27',
            total: 0,
            total_pages: 1,
            facets: { boards: [{ key: 'ai', label: 'AI', count: 0 }] },
          },
        }),
      });
      await fetchNavBootstrap({ forceRefresh: false, lang: 'zh' });
      const navNonForcedInit = fetchMock.mock.calls.at(-1)?.[1];
      expect(navNonForcedInit?.cache).toBeUndefined();

      await fetchNavBootstrap({ forceRefresh: true, lang: 'zh' });
      const navForcedInit = fetchMock.mock.calls.at(-1)?.[1];
      expect(navForcedInit?.cache).toBe('no-store');

      await fetchRankings({ forceRefresh: false });
      const rankNonForcedInit = fetchMock.mock.calls.at(-1)?.[1];
      expect(rankNonForcedInit?.cache).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
      await resetDealsBackoffForTest();
      await storageRemove('cache:v7:deals:clues');
      await storageRemove('cache:v4:nav:fuli:zh');
      await storageRemove('cache:v2:rankings:value');
    }
  });

  it('supports subdivided games/tools pools, radar/counts, and grouped clues category matching', async () => {
    await resetDealsBackoffForTest();
    await storageRemove('cache:v1:deals:counts');
    await storageRemove('cache:v7:deals:games');
    await storageRemove('cache:v7:deals:tools');
    await storageRemove('cache:v7:deals:clues');

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/deal/api/v2/radar/counts')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            ok: true,
            data: {
              mustgrab: 8,
              hotspots: 20,
              games: 503,
              tools: 477,
              clues: 3376,
              vendor: 500,
              raw: 44290,
            },
            error: null,
          }),
        };
      }
      if (url.includes('pool=games')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            must_grab: false,
            total: url.includes('subcat=freebie') ? 195 : 503,
            has_more: true,
            totals: {
              all: 503,
              by_pool: { games: 503, tools: 477, clues: 3376 },
              by_subcat: url.includes('include_totals=0')
                ? null
                : { freebie: 195, console: 148, pc_deal: 160 },
            },
            deals: [
              {
                id: 7001,
                title: 'Epic Games Freebie',
                category: 'game',
                radar_pool: 'games',
                radar_subcat: 'freebie',
                created_at: '2026-12-03T06:00:00Z',
              },
            ],
          }),
        };
      }
      if (url.includes('pool=tools')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            must_grab: false,
            total: 477,
            has_more: true,
            totals: {
              all: 477,
              by_pool: { games: 503, tools: 477, clues: 3376 },
              by_subcat: { software: 191, opensource: 244, dev: 42 },
            },
            deals: [
              {
                id: 8001,
                title: 'Self-hosted Radar Tool',
                category: 'software',
                radar_pool: 'tools',
                radar_subcat: 'opensource',
                created_at: '2026-12-03T07:00:00Z',
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          must_grab: false,
          total: 3376,
          has_more: true,
          totals: {
            all: 3376,
            by_pool: { games: 503, tools: 477, clues: 3376 },
            by_category: {
              ai_credit: 900,
              vps: 120,
              cloud: 80,
              domain: 30,
              proxy: 45,
              sms: 15,
              media: 60,
              edu: 40,
            },
          },
          deals: [
            {
              id: 9001,
              title: 'Oracle Cloud Free VPS',
              category: 'vps',
              radar_pool: 'clues',
              radar_subcat: 'vps',
              created_at: '2026-12-03T08:00:00Z',
            },
          ],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const counts = await fetchRadarCounts({ forceRefresh: true, lang: 'zh' });
      expect(counts.games).toBe(503);
      expect(counts.tools).toBe(477);
      expect(counts.clues).toBe(3376);
      expect(counts.raw).toBe(44290);

      const gamesRes = await fetchDeals('games', { forceRefresh: false, lang: 'zh' });
      expect(String(fetchMock.mock.calls[1][0])).toContain('pool=games');
      expect(String(fetchMock.mock.calls[1][0])).toContain('include_totals=1');
      expect(gamesRes.totalCount).toBe(503);
      expect(gamesRes.categoryChips.map((c) => [c.key, c.count])).toEqual([
        ['freebie', 195],
        ['pc_deal', 160],
        ['console', 148],
      ]);
      expect(gamesRes.cards[0].filterKeys.subcat).toBe('freebie');
      expect(matchesDealFilter(gamesRes.cards[0], 'games', 'freebie')).toBe(true);
      expect(matchesDealFilter(gamesRes.cards[0], 'games', 'pc_deal')).toBe(false);

      await fetchDeals('games', {
        forceRefresh: false,
        lang: 'zh',
        category: 'freebie',
        existingChips: gamesRes.categoryChips,
        existingTotalCount: gamesRes.totalCount,
      });
      const gamesSubcatUrl = String(fetchMock.mock.calls[2][0]);
      expect(gamesSubcatUrl).toContain('pool=games');
      expect(gamesSubcatUrl).toContain('subcat=freebie');
      expect(gamesSubcatUrl).not.toContain('category=freebie');

      const toolsRes = await fetchDeals('tools', { forceRefresh: false, lang: 'zh' });
      expect(String(fetchMock.mock.calls[3][0])).toContain('pool=tools');
      expect(String(fetchMock.mock.calls[3][0])).toContain('include_totals=1');
      expect(toolsRes.categoryChips.map((c) => [c.key, c.count])).toEqual([
        ['software', 191],
        ['opensource', 244],
        ['dev', 42],
      ]);
      expect(matchesDealFilter(toolsRes.cards[0], 'tools', 'opensource')).toBe(true);

      const cluesRes = await fetchDeals('clues', { forceRefresh: false, lang: 'zh' });
      expect(cluesRes.categoryChips.map((c) => [c.key, c.count])).toEqual([
        ['ai_credit', 900],
        ['vps_cloud', 200],
        ['domain_net', 90],
        ['media_edu', 100],
      ]);
      expect(matchesDealFilter(cluesRes.cards[0], 'clues', 'vps_cloud')).toBe(true);
      expect(matchesDealFilter(cluesRes.cards[0], 'clues', 'domain_net')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:v1:deals:counts');
      await storageRemove('cache:v7:deals:games');
      await storageRemove('cache:v7:deals:tools');
      await storageRemove('cache:v7:deals:clues');
    }
  });

  it('adds Telegram social risk badge and warning even when backend risk=ok, while keeping higher risks and skipping normal forum ok deals', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        must_grab: false,
        total: 3,
        has_more: false,
        totals: { all: 3 },
        deals: [
          {
            id: 301,
            title: 'TG Promo Deal',
            platform: 'tg',
            source_name: 'tg_pojie',
            risk: 'ok',
            warnings: null,
            created_at: '2026-11-27T04:00:00Z',
          },
          {
            id: 302,
            title: 'TG Scam Deal',
            platform: 'tg',
            source_name: 'tg_baccano',
            risk: 'scam',
            warnings: 'Suspicious domain',
            created_at: '2026-11-27T03:59:00Z',
          },
          {
            id: 303,
            title: 'Normal Forum Deal',
            platform: 'forum',
            source_name: 'nodeseek_rss',
            risk: 'ok',
            warnings: null,
            created_at: '2026-11-27T03:58:00Z',
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const zh = await fetchDeals('clues', { forceRefresh: true, lang: 'zh' });
      const tgOk = zh.cards.find((c) => c.id === 'deal:clues:301');
      const tgScam = zh.cards.find((c) => c.id === 'deal:clues:302');
      const forumOk = zh.cards.find((c) => c.id === 'deal:clues:303');

      expect(tgOk?.badges).toContainEqual({ text: 'TG社媒·需核验', tone: 'warn' });
      expect(tgOk?.warningText).toContain('Telegram');

      expect(tgScam?.badges).toContainEqual({ text: 'TG社媒·需核验', tone: 'warn' });
      expect(tgScam?.badges).toContainEqual({ text: '风险:高危', tone: 'warn' });
      expect(tgScam?.warningText).toContain('TG社媒搬运');

      expect(forumOk?.badges.some((b) => b.text.includes('TG'))).toBe(false);
      expect(forumOk?.warningText).toBeUndefined();

      const en = await fetchDeals('clues', { forceRefresh: false, lang: 'en' });
      const tgOkEn = en.cards.find((c) => c.id === 'deal:clues:301');
      expect(tgOkEn?.badges).toContainEqual({ text: 'TG Social · Verify', tone: 'warn' });
      expect(tgOkEn?.warningText).toContain('Telegram social channel');
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:v7:deals:clues');
    }
  });
});

describe('GitHub Trending & Nav/Repo Favorites Sync', () => {
  it.skipIf(!runLiveTests)('fetches live GitHub trending projects', async () => {
    const trending = await fetchGithubTrending({ forceRefresh: true });
    expect(trending.totalCount).toBeGreaterThan(50);
    expect(trending.languageChips.length).toBeGreaterThan(0);
    expect(trending.items[0].html_url.startsWith('https://github.com/')).toBe(true);
  }, 20000);

  it('sorts trending repos by 24h delta, 7d delta, stars, and newest', () => {
    const mockItems = [
      {
        id: '1',
        full_name: 'a/low24-highstar',
        description: '',
        html_url: 'https://github.com/a/low24-highstar',
        topics: [],
        stars: 9000,
        delta24h: 5,
        delta72h: 20,
        delta7d: 100,
        enteredAt: 100,
        observedAt: 200,
        searchText: 'a',
      },
      {
        id: '2',
        full_name: 'b/hot24',
        description: '',
        html_url: 'https://github.com/b/hot24',
        topics: [],
        stars: 500,
        delta24h: 250,
        delta72h: 300,
        delta7d: 350,
        enteredAt: 300,
        observedAt: 400,
        searchText: 'b',
      },
    ];
    expect(sortTrendingRepos(mockItems, 'delta24h').map((x) => x.id)).toEqual(['2', '1']);
    expect(sortTrendingRepos(mockItems, 'delta7d').map((x) => x.id)).toEqual(['2', '1']);
    expect(sortTrendingRepos(mockItems, 'stars').map((x) => x.id)).toEqual(['1', '2']);
    expect(sortTrendingRepos(mockItems, 'newest').map((x) => x.id)).toEqual(['2', '1']);
  });

  it('unwraps v2 ApiEnvelope in fetchGithubTrending and throws when ok is false', async () => {
    await storageRemove('cache:v1:github:trending');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: {
            items: [
              {
                id: 'gh-1',
                name: 'anthropic/claude-code',
                description: 'CLI agent',
                aiSummary: 'Agentic CLI',
                language: 'TypeScript',
                topics: ['ai', 'cli'],
                stars: 12000,
                enteredAt: 1700000000000,
                observedAt: 1700000100000,
                trends: { '24': { delta: 450 }, '72': { delta: 900 }, '168': { delta: 1500 } },
              },
            ],
            total: 1,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: false,
          error: { code: 'UPSTREAM_FAIL', message: 'Trending service unavailable' },
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const okRes = await fetchGithubTrending({ forceRefresh: true });
      expect(fetchMock.mock.calls[0][0]).toBe(TRENDING_PROJECTS_API);
      expect(okRes.totalCount).toBe(1);
      expect(okRes.items[0].full_name).toBe('anthropic/claude-code');
      expect(okRes.items[0].stars).toBe(12000);
      expect(okRes.items[0].delta24h).toBe(450);
      expect(okRes.languageChips).toContainEqual(
        expect.objectContaining({ key: 'TypeScript', count: 1 })
      );

      await expect(fetchGithubTrending({ forceRefresh: true })).rejects.toThrow(
        'Trending service unavailable'
      );
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:v1:github:trending');
    }
  });

  it('normalizes keys, bridges laly_go_favs IDs, toggles repos, and syncs favorites with laly-account', async () => {
    expect(normalizeSiteKey('https://www.example.com/path')).toBe('site:example.com');
    expect(normalizeRepoKey('Google-DeepMind/Mujoco')).toBe('repo:google-deepmind/mujoco');

    await storageRemove(FAVORITES_STORAGE_KEY);
    const navRes = await mergeNavSiteIdsIntoFavorites(
      ['101'],
      [
        {
          id: 'nav:101',
          title: 'DeepSeek',
          url: 'https://chat.deepseek.com/',
          navSiteId: 101,
          favKey: 'site:chat.deepseek.com',
          badges: [],
          filterKeys: {},
          searchText: 'deepseek',
        },
      ]
    );
    expect(navRes.changed).toBe(true);
    expect(navRes.items[0].item_key).toBe('site:chat.deepseek.com');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, data: { id: 'fav_701', target_id: 'repo:yetone/magpie' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          data: {
            items: [
              navRes.items[0],
              {
                id: 'fav_701',
                target_id: 'repo:yetone/magpie',
                item_key: 'repo:yetone/magpie',
                item_type: 'repo',
                source_site: 'trending.lalyvip.com',
                title: 'yetone/magpie',
                url: 'https://github.com/yetone/magpie',
                updated_at: '2026-11-26T15:30:00Z',
                deleted_at: null,
              },
            ],
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const toggled = await toggleFavoriteItem(
        {
          item_key: 'repo:yetone/magpie',
          item_type: 'repo',
          source_site: 'trending.lalyvip.com',
          title: 'yetone/magpie',
          url: 'https://github.com/yetone/magpie',
        },
        'jwt-123',
        true
      );
      expect(toggled.favorited).toBe(true);
      expect(fetchMock.mock.calls[0][0]).toBe(ACCOUNT_FAVORITES_BASE);
      expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('POST');
      expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-123',
      });

      const synced = await syncFavoritesWithAccount('jwt-123');
      expect(synced.some((x) => x.item_key === 'repo:yetone/magpie')).toBe(true);
      expect(fetchMock.mock.calls[1][0]).toBe(`${ACCOUNT_FAVORITES_BASE}/sync`);
      expect(fetchMock.mock.calls[1][1]?.credentials).toBe('include');

      // Custom folders, folder assignment, and guest/signed-in quota computation
      await storageRemove(FAVORITE_FOLDERS_STORAGE_KEY);
      const initialFolders = await loadFavoriteFolders(synced);
      expect(initialFolders).toContain('日常高频');
      const updatedFolders = await addFavoriteFolder('出海工具', synced);
      expect(updatedFolders).toContain('出海工具');

      const movedItems = await updateFavoriteFolder('repo:yetone/magpie', '出海工具');
      const movedRepo = movedItems.find((x) => x.item_key === 'repo:yetone/magpie');
      expect(movedRepo?.folder).toBe('出海工具');

      expect(computeFavoriteQuota(50, false)).toEqual({
        total: 50,
        limit: 100,
        pct: 50,
        nearLimit: false,
      });
      expect(computeFavoriteQuota(90, false).nearLimit).toBe(true);
      expect(computeFavoriteQuota(200, true)).toEqual({
        total: 200,
        limit: 1000,
        pct: 20,
        nearLimit: false,
      });
    } finally {
      vi.unstubAllGlobals();
      await storageRemove(FAVORITES_STORAGE_KEY);
      await storageRemove(FAVORITE_FOLDERS_STORAGE_KEY);
    }
  });

  it('submits repos explicitly for public site-wide trending tracking and polls submission status', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: 'sub-1', status: 'pending', github: 'pending' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: 'sub-1', status: 'completed', github: 'tracked' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: 'rate limit exceeded' }),
      });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const sub = await submitRepoForPublicTracking('https://github.com/yetone/magpie');
      expect(sub.id).toBe('sub-1');
      expect(fetchMock.mock.calls[0][0]).toBe(TRENDING_SUBMISSIONS_API);
      expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
      expect(fetchMock.mock.calls[0][1]?.cache).toBe('no-store');
      expect(fetchMock.mock.calls[0][1]?.body).toBe(
        JSON.stringify({ full_name: 'yetone/magpie', url: 'https://github.com/yetone/magpie' })
      );

      const polled = await pollSubmissionStatus('sub-1');
      expect(polled.github).toBe('tracked');
      expect(fetchMock.mock.calls[1][0]).toBe(`${TRENDING_SUBMISSIONS_API}/sub-1`);

      await expect(submitRepoForPublicTracking('https://github.com/a/b')).rejects.toThrow(
        /rate limit exceeded/
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Claim calendar, auto-stamp, permanent badges & cloud sync', () => {
  it('derives stable claim keys only for claimable cards and formats local dates', () => {
    expect(getLocalDateKey(new Date(2026, 10, 27))).toBe('2026-11-27');

    const aiCard: RadarCard = {
      id: 'ai:cn:benefit:12:0',
      claimKey: 'ai:cn:b:12:0',
      claimSourceTab: 'ai-cn',
      title: 'DeepSeek · 每日签到',
      badges: [],
      url: 'https://platform.deepseek.com',
      filterKeys: { daily: true },
      searchText: 'deepseek',
    };
    const cloudCard: RadarCard = {
      id: 'cloud:oracle-free',
      title: 'Oracle Cloud Always Free',
      badges: [],
      url: 'https://www.oracle.com/cloud/free/',
      filterKeys: { kind: 'forever' },
      searchText: 'oracle',
    };
    const navCard: RadarCard = {
      id: 'nav:site:10',
      title: 'Nav Site',
      badges: [],
      url: 'https://example.com',
      filterKeys: {},
      searchText: 'nav',
    };

    expect(deriveClaimKey(aiCard)).toBe('ai:cn:b:12:0');
    expect(deriveClaimKey(cloudCard)).toBe('cloud:oracle-free');
    expect(deriveClaimKey(navCard)).toBeNull();
    expect(isClaimableCard(aiCard)).toBe(true);
    expect(isClaimableCard(navCard)).toBe(false);
  });

  it('stamps, unstamps, promotes permanent badges, computes streaks, and syncs with account', async () => {
    await storageRemove(CLAIMS_STORAGE_KEY);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) }) // stamp
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) }) // badge
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          logs: [
            {
              claim_key: 'ai:cn:b:12:0',
              claim_date: '2026-11-27',
              source_tab: 'ai-cn',
              title: 'DeepSeek · 每日签到',
              vendor: 'DeepSeek',
              url: 'https://platform.deepseek.com',
              updated_at: '2026-11-27T08:00:00Z',
              deleted_at: null,
            },
            {
              claim_key: 'deal:88',
              claim_date: '2026-11-26',
              source_tab: 'deals',
              title: 'Cloud Credit',
              vendor: 'Vendor',
              url: 'https://example.com',
              updated_at: '2026-11-26T08:00:00Z',
              deleted_at: null,
            },
          ],
          badges: [
            {
              claim_key: 'cloud:oracle-free',
              badge_mode: 'permanent',
              source_tab: 'cloud-global',
              title: 'Oracle Cloud',
              vendor: 'Oracle',
              url: 'https://www.oracle.com/cloud/free/',
              updated_at: '2026-11-27T08:01:00Z',
              deleted_at: null,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) }) // unstamp
      .mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({}) }); // 404 fallback
    vi.stubGlobal('fetch', fetchMock);

    try {
      const card: RadarCard = {
        id: 'ai:cn:benefit:12:0',
        claimKey: 'ai:cn:b:12:0',
        claimSourceTab: 'ai-cn',
        title: 'DeepSeek · 每日签到',
        vendor: 'DeepSeek',
        badges: [],
        url: 'https://platform.deepseek.com',
        filterKeys: { daily: true },
        searchText: 'deepseek',
      };

      const s1 = await stampClaim(card, {
        dateKey: '2026-11-27',
        accessToken: 'jwt-claim',
        authenticated: true,
      });
      expect(s1.alreadyStamped).toBe(false);
      expect(s1.logs).toHaveLength(1);
      expect(fetchMock.mock.calls[0][0]).toBe(`${ACCOUNT_CLAIMS_BASE}/stamp`);

      // Idempotent duplicate click on same day
      const sDup = await stampClaim(card, {
        dateKey: '2026-11-27',
        accessToken: 'jwt-claim',
        authenticated: true,
      });
      expect(sDup.alreadyStamped).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const b1 = await setClaimBadgeMode(
        {
          claim_key: 'cloud:oracle-free',
          source_tab: 'cloud-global',
          title: 'Oracle Cloud',
          vendor: 'Oracle',
          url: 'https://www.oracle.com/cloud/free/',
        },
        'permanent',
        { accessToken: 'jwt-claim', authenticated: true }
      );
      expect(b1.badges[0].badge_mode).toBe('permanent');
      expect(fetchMock.mock.calls[1][0]).toBe(`${ACCOUNT_CLAIMS_BASE}/badge`);

      const synced = await syncClaimsWithAccount('jwt-claim');
      expect(synced.synced).toBe(true);
      expect(synced.logs).toHaveLength(2);
      expect(computeClaimStreak(synced.logs, '2026-11-27')).toBe(2);
      expect(computeClaimStreak(synced.logs, '2026-11-28')).toBe(2);
      expect(computeClaimStreak(synced.logs, '2026-11-29')).toBe(0);

      const u1 = await unstampClaim('ai:cn:b:12:0', '2026-11-27', {
        accessToken: 'jwt-claim',
        authenticated: true,
      });
      expect(u1.logs).toHaveLength(1);
      expect(fetchMock.mock.calls[3][0]).toBe(`${ACCOUNT_CLAIMS_BASE}/unstamp`);

      // 404 keeps local state intact
      const fallback = await syncClaimsWithAccount('jwt-claim');
      expect(fallback.synced).toBe(false);
      expect(fallback.unavailable).toBe(true);
      expect(fallback.logs).toHaveLength(1);
      expect(fallback.badges).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
      await storageRemove(CLAIMS_STORAGE_KEY);
    }
  });
});

describe('Vendor medal icon matching & fallback', () => {
  it('matches built-in vendors by domain and CN/EN keywords cleanly', () => {
    expect(matchBuiltinVendor(undefined, 'Oracle Cloud', 'https://www.oracle.com/cloud/free/')?.id).toBe('oracle');
    expect(matchBuiltinVendor(undefined, 'DeepSeek Chat', 'https://platform.deepseek.com')?.id).toBe('deepseek');
    expect(matchBuiltinVendor(undefined, 'Workers', 'https://workers.cloudflare.com')?.id).toBe('cloudflare');

    expect(matchBuiltinVendor('阿里云', '通义千问免费额度')?.id).toBe('qwen');
    expect(matchBuiltinVendor('智谱', 'GLM-4')?.id).toBe('zhipu');
    expect(matchBuiltinVendor('月之暗面', 'Kimi')?.id).toBe('moonshot');
    expect(matchBuiltinVendor('Unknown Niche Cloud', 'Niche VPS', 'https://niche.example.org')).toBeNull();
  });

  it('prefers navIconByHost then falls back to favicon.ico and deterministic colors', () => {
    const navIcons = new Map<string, string>([
      ['custom.example.com', 'https://lalyvip.com/fuli/uploads/custom.png'],
    ]);
    expect(buildFaviconFallbackUrl('https://www.custom.example.com/deals', navIcons)).toBe(
      'https://lalyvip.com/fuli/uploads/custom.png'
    );
    expect(buildFaviconFallbackUrl('https://niche.example.org/free', navIcons)).toBe(
      'https://niche.example.org/favicon.ico'
    );
    expect(buildFaviconFallbackUrl('invalid-url', navIcons)).toBeNull();

    const c1 = getDeterministicBrandColor('NicheCloud');
    const c2 = getDeterministicBrandColor('NicheCloud');
    expect(c1).toEqual(c2);
    expect(c1.bg).toMatch(/^#/);
  });
});

describe('AI Reset Radar & Rankings adapters', () => {
  it.skipIf(!runLiveTests)('fetches and normalizes AI subscription reset radar entries and sources', async () => {
    const res = await fetchResetRadar({ forceRefresh: true, lang: 'zh' });
    expect(res.cards.length).toBeGreaterThan(0);
    expect(res.sources.length).toBeGreaterThan(0);
    expect(res.productChips.length).toBeGreaterThan(0);
    expect(res.cards[0].id.startsWith('reset:')).toBe(true);
    expect(res.cards[0].favKey?.startsWith('deal:reset:')).toBe(true);
    expect(['teaser', 'reset', 'card']).toContain(res.cards[0].filterKeys.kind);
  }, 15000);

  it('rejects HTML fallback responses cleanly instead of looping on invalid JSON', async () => {
    await storageRemove('cache:v2:reset:entries');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      json: async () => {
        throw new Error('should not parse HTML as JSON');
      },
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(fetchResetRadar({ forceRefresh: true, lang: 'zh' })).rejects.toThrow(
        /HTML|JSON/i
      );
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:v2:reset:entries');
    }
  });

  it.skipIf(!runLiveTests)('fetches live /deal/api/rankings/value and external third-party boards cleanly', async () => {
    const res = await fetchRankings({ forceRefresh: true });
    expect(res.modelsCard?.key).toBe('value');
    expect((res.modelsCard?.items ?? []).length).toBeGreaterThan(0);
    expect(res.externalBoards.some((b) => b.url.includes('vals.ai/benchmarks/vibe-code'))).toBe(true);
    expect(res.externalBoards.every((b) => !b.url.includes('lalyvip.com'))).toBe(true);
  }, 15000);
});

describe('Extension update notifications', () => {
  it('parses semver tags accurately', () => {
    expect(normalizeVersion('v1.0.3')).toBe('1.0.3');
    expect(compareSemver('1.0.3', '1.0.2')).toBe(1);
    expect(compareSemver('1.10.0', '1.2.9')).toBe(1);
    expect(compareSemver('1.0.2', '1.0.2')).toBe(0);
    expect(compareSemver('1.0.1', '1.0.2')).toBe(-1);
  });

  it('detects newer GitHub release, caches for 6h, supports dismiss, and fails gracefully on 403', async () => {
    await storageRemove(UPDATE_CACHE_KEY);
    await storageRemove(UPDATE_DISMISSED_KEY);

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v1.0.3',
        name: 'v1.0.3 — Update Banner',
        html_url: 'https://github.com/lalytian/laly-radar-extension/releases/tag/v1.0.3',
        published_at: '2026-11-27T06:00:00Z',
        assets: [
          {
            name: 'laly-radar-extension-v1.0.3.zip',
            browser_download_url:
              'https://github.com/lalytian/laly-radar-extension/releases/download/v1.0.3/laly-radar-extension-v1.0.3.zip',
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const info = await checkExtensionUpdate({ forceRefresh: true, currentVersion: '1.0.2' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(info?.hasUpdate).toBe(true);
      expect(info?.latestVersion).toBe('1.0.3');
      expect(info?.downloadUrl).toContain('laly-radar-extension-v1.0.3.zip');

      // Within 6h TTL, should read from cache with zero additional fetch calls
      const cached = await checkExtensionUpdate({ forceRefresh: false, currentVersion: '1.0.2' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(cached?.hasUpdate).toBe(true);

      // Same installed version -> hasUpdate is false
      const sameVer = await checkExtensionUpdate({ forceRefresh: false, currentVersion: '1.0.3' });
      expect(sameVer?.hasUpdate).toBe(false);

      await dismissUpdateVersion('1.0.3');
      expect(await getDismissedUpdateVersion()).toBe('1.0.3');

      // Graceful null when rate-limited (HTTP 403) on forced check with fresh cache cleared
      await storageRemove(UPDATE_CACHE_KEY);
      fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({}) });
      const errRes = await checkExtensionUpdate({ forceRefresh: true, currentVersion: '1.0.2' });
      expect(errRes).toBeNull();
    } finally {
      vi.unstubAllGlobals();
      await storageRemove(UPDATE_CACHE_KEY);
      await storageRemove(UPDATE_DISMISSED_KEY);
    }
  });
});

describe('laly-go full navigation directory & federated search', () => {
  it('resolves go relative icons, normalizes URLs, tokenizes glued CN/EN queries, and deduplicates merged hits', () => {
    expect(resolveGoIconUrl('/assets/icons/www.vyprvpn.com.png')).toBe(
      'https://lalyvip.com/go/assets/icons/www.vyprvpn.com.png'
    );
    expect(resolveGoIconUrl('/go/assets/icons/foo.png')).toBe(
      'https://lalyvip.com/go/assets/icons/foo.png'
    );
    expect(resolveGoIconUrl('assets/icons/bar.png')).toBe(
      'https://lalyvip.com/go/assets/icons/bar.png'
    );
    expect(resolveGoIconUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    expect(resolveGoIconUrl('')).toBeUndefined();

    expect(normalizeUrlForDedup('https://www.VyprVPN.com/zh/')).toBe('vyprvpn.com/zh');
    expect(normalizeUrlForDedup('http://vyprvpn.com/zh')).toBe('vyprvpn.com/zh');

    expect(tokenizeNavQuery('付费vpn')).toEqual(['付费', 'vpn']);
    expect(tokenizeNavQuery('付费 vpn')).toEqual(['付费', 'vpn']);
    expect(tokenizeNavQuery('VPN')).toEqual(['vpn']);
    expect(matchesNavTokens('ExpressVPN 商业付费 工具', '付费vpn')).toBe(true);
    expect(matchesNavTokens('某某加速器 商业付费 工具', '付费vpn')).toBe(false);
    expect(buildGoBoardSignature('vpn', 'all', '免费 VPN 与加速器')).toBe(
      'vpn|all|免费 VPN 与加速器|clicks'
    );
    expect(buildGoBoardSignature('vpn', 'all', '免费 VPN 与加速器', 'az')).toBe(
      'vpn|all|免费 VPN 与加速器|az'
    );

    const fuliCards: RadarCard[] = [
      {
        id: 'nav:1',
        title: 'Opera Neon',
        badges: [{ text: '浏览器', tone: 'accent' }],
        summary: '内置免费 VPN 与智能助手的浏览器',
        url: 'https://www.operaneon.com/',
        filterKeys: { tags: ['vpn'] },
        searchText: 'opera neon vpn',
      },
      {
        id: 'nav:2',
        title: 'Windscribe',
        badges: [{ text: '隐私工具', tone: 'accent' }],
        summary: '',
        url: 'https://windscribe.com',
        filterKeys: {},
        searchText: 'windscribe vpn',
      },
    ];
    const goCards: RadarCard[] = [
      {
        id: 'go:10',
        title: 'Opera Neon (Go)',
        badges: [{ text: '浏览器', tone: 'accent' }],
        summary: '简单介绍',
        url: 'https://operaneon.com',
        iconUrl: 'https://lalyvip.com/go/assets/icons/operaneon.com.png',
        filterKeys: { category: 'browser', boards: ['browser'], kind: 'go' },
        searchText: 'opera neon',
      },
      {
        id: 'go:11',
        title: 'Windscribe VPN',
        badges: [{ text: '免费 VPN 与加速器', tone: 'accent' }],
        summary: '每月赠送 10GB 流量的老牌免费 VPN 服务，支持多端客户端。',
        url: 'https://www.windscribe.com/',
        iconUrl: 'https://lalyvip.com/go/assets/icons/windscribe.com.png',
        filterKeys: { category: 'vpn', boards: ['vpn'], kind: 'go' },
        searchText: 'windscribe vpn',
      },
      {
        id: 'go:12',
        title: 'VyprVPN',
        badges: [{ text: 'VPN 与加速器', tone: 'accent' }],
        summary: '提供网络加密与隐私保护的VPN服务',
        url: 'https://www.vyprvpn.com/zh',
        iconUrl: 'https://lalyvip.com/go/assets/icons/www.vyprvpn.com.png',
        filterKeys: { category: 'vpn', boards: ['vpn'], kind: 'go' },
        searchText: 'vyprvpn vpn',
      },
    ];

    const merged = mergeNavSearchResults(fuliCards, goCards, 'zh');
    // Opera Neon stays in fuliCards (richer existing fuli summary) and receives fallback iconUrl
    // Windscribe prefers goCards because fuli summary was empty
    expect(merged.fuliCards.map((c) => c.id)).toEqual(['nav:1']);
    expect(merged.fuliCards[0].iconUrl).toBe('https://lalyvip.com/go/assets/icons/operaneon.com.png');
    expect(merged.fuliCards[0].badges[0].text).toBe('福利');
    expect(merged.goCards.map((c) => c.id)).toEqual(['go:11', 'go:12']);
    expect(merged.goCards[0].badges.map((b) => b.text)).toContain('全量');
    expect(merged.goCards[0].badges.map((b) => b.text)).toContain('免费 VPN 与加速器');
    expect(merged.totalCount).toBe(3);
  });

  it('uses credentials:omit, storage caching, 60s search cache, AbortSignal, and 429 cooldown', async () => {
    resetGoNavCachesForTest();
    await storageRemove('cache:v2:go:meta');
    await storageRemove('cache:v2:go:board:vpn:*:*:clicks');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          boards: [{ slug: 'vpn', name: 'VPN / 加速器', count: 71, has_two_tier: false }],
          stats: { active_total: 4303 },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          slug: 'vpn',
          page: 1,
          limit: 2,
          total: 3,
          has_more: true,
          items: [
            {
              id: 101,
              board_slug: 'vpn',
              group_name: 'VPN 与加速器',
              name: 'ExpressVPN',
              url: 'https://www.expressvpn.com/',
              desc: '高速 VPN',
              icon_url: '/assets/icons/www.expressvpn.com.png',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          slug: 'vpn',
          page: 2,
          limit: 2,
          total: 3,
          has_more: false,
          items: [
            {
              id: 102,
              board_slug: 'vpn',
              group_name: '免费 VPN 与加速器',
              name: 'ProtonVPN',
              url: 'https://protonvpn.com/',
              desc: '免费版不限流量',
              icon_url: '/assets/icons/protonvpn.com.png',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          q: 'vpn',
          board: null,
          count: 1,
          items: [
            {
              id: 101,
              board_slug: 'vpn',
              group_name: 'VPN 与加速器',
              name: 'ExpressVPN',
              url: 'https://www.expressvpn.com/',
              icon_url: '/assets/icons/www.expressvpn.com.png',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ 'Retry-After': '3' }),
        json: async () => ({}),
      });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const meta = await fetchGoMeta({ forceRefresh: false });
      expect(meta.activeTotal).toBe(4303);
      expect(fetchMock.mock.calls[0][1]?.credentials).toBe('omit');

      // Second meta read should hit chrome.storage.local cache with zero extra fetches
      const metaCached = await fetchGoMeta({ forceRefresh: false });
      expect(metaCached.activeTotal).toBe(4303);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const page1 = await fetchGoBoard('vpn', { limit: 2, lang: 'zh' });
      expect(page1.cards[0].iconUrl).toBe('https://lalyvip.com/go/assets/icons/www.expressvpn.com.png');
      expect(fetchMock.mock.calls[1][1]?.credentials).toBe('omit');

      const page2 = await fetchMoreGoBoard(page1, { lang: 'zh' });
      expect(page2.cards.map((c) => c.title)).toEqual(['ExpressVPN', 'ProtonVPN']);
      expect(page2.hasMore).toBe(false);

      const searchHit1 = await searchGoNav('vpn', { lang: 'zh' });
      expect(searchHit1.fromCache).toBe(false);
      expect(searchHit1.cards[0].iconUrl).toBe(
        'https://lalyvip.com/go/assets/icons/www.expressvpn.com.png'
      );
      expect(fetchMock.mock.calls[3][1]?.credentials).toBe('omit');

      // Within 60s TTL: memory cache hit with zero extra fetch
      const searchHit2 = await searchGoNav('VPN', { lang: 'zh' });
      expect(searchHit2.fromCache).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(4);

      // 429 triggers GoSearchRateLimitError and enforces local cooldown
      await expect(searchGoNav('proxy')).rejects.toBeInstanceOf(GoSearchRateLimitError);
      await expect(searchGoNav('sms')).rejects.toBeInstanceOf(GoSearchRateLimitError);
      expect(fetchMock).toHaveBeenCalledTimes(5);
    } finally {
      vi.unstubAllGlobals();
      resetGoNavCachesForTest();
      await storageRemove('cache:v2:go:meta');
      await storageRemove('cache:v2:go:board:vpn:*:*:clicks');
    }
  });

  it.skipIf(!runLiveTests)('verifies live /deal/api/nav/catalog metadata, cat filter, sort options, and search queries', async () => {
    resetGoNavCachesForTest();
    await storageRemove('cache:v2:go:meta');
    await storageRemove('cache:v2:go:board:proxy_vpn:*:*:clicks');

    const meta = await fetchGoMeta({ forceRefresh: true });
    expect(meta.boards.length).toBeGreaterThanOrEqual(10);
    expect(meta.activeTotal).toBeGreaterThan(3500);
    for (const slug of ['ai', 'cloud', 'proxy_vpn', 'mail_sms']) {
      expect(meta.boards.some((b) => b.slug === slug)).toBe(true);
    }

    const proxyBoard = await fetchGoBoard('proxy_vpn', {
      limit: 24,
      sort: 'clicks',
      forceRefresh: true,
      lang: 'zh',
    });
    expect(proxyBoard.total).toBeGreaterThan(200);
    expect(proxyBoard.cards.length).toBeGreaterThan(0);

    const azBoard = await fetchGoBoard('ai', {
      limit: 12,
      sort: 'az',
      forceRefresh: true,
      lang: 'zh',
    });
    expect(azBoard.sort).toBe('az');
    expect(azBoard.cards.length).toBeGreaterThan(0);

    const [vpnRes, proxyRes, smsRes] = await Promise.all([
      searchGoNav('VPN', { limit: 30, bypassCache: true }),
      searchGoNav('代理', { limit: 20, bypassCache: true }),
      searchGoNav('接码', { limit: 20, bypassCache: true }),
    ]);
    expect(vpnRes.cards.length).toBeGreaterThan(0);
    expect(proxyRes.cards.length).toBeGreaterThan(0);
    expect(smsRes.cards.length).toBeGreaterThan(0);

    resetGoNavCachesForTest();
    await storageRemove('cache:v2:go:meta');
    await storageRemove('cache:v2:go:board:proxy_vpn:*:*:clicks');
  }, 30000);
});

describe('Upgraded deals contract & public /deal/api/raw-pool adapter', () => {
  it('sends min_score=4, quickMode filters, and clamps/caches/paginates raw-pool cleanly while migrating retired hot subTab', async () => {
    await resetDealsBackoffForTest();
    await resetRawPoolCachesForTest();
    await storageSet('laly_radar_ui_prefs', {
      activeTab: 'deals',
      activeSubTabs: { deals: 'hot' },
    });
    const migrated = await loadUiPrefs();
    expect(migrated.activeSubTabs.deals).toBe('clues');
    await storageRemove('laly_radar_ui_prefs');

    expect(clampRawPoolQuery(`  ${'x'.repeat(95)} `).length).toBe(80);
    expect(
      buildRawPoolUrl({
        query: 'claude -spam',
        stage: 'raw_only',
        channel: 'x',
        hours: 72,
        cursor: '1795956521:65131',
      })
    ).toBe(
      'https://lalyvip.com/deal/api/raw-pool?page_size=50&limit=50&lang=zh&q=claude+-spam&unrefined_only=1&channel=x&hours=72&cursor=1795956521%3A65131'
    );
    expect(buildRawPoolUrl({ page: 3, pageSize: 50 })).toBe(
      'https://lalyvip.com/deal/api/raw-pool?page_size=50&limit=50&lang=zh&page=3&offset=100'
    );
    expect(buildRawPoolUrl({ page: 102, pageSize: 50, cursor: '1795950000:5000' })).toBe(
      'https://lalyvip.com/deal/api/raw-pool?page_size=50&limit=50&lang=zh&page=102&cursor=1795950000%3A5000'
    );
    expect(
      buildDealsQuerySignature({ sort: 'newest', category: 'all', query: 'claude', quickMode: 'freebie' })
    ).toBe('newest|all|claude|freebie');
    expect(
      buildDealsQuerySignature({
        sort: 'newest',
        category: 'all',
        query: 'claude',
        quickMode: 'freebie',
        page: 2,
        pageSize: 20,
      })
    ).toBe('newest|all|claude|freebie|p2:s20');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          must_grab: false,
          total: 12,
          has_more: false,
          raw_pool_hits: 345,
          raw_pool_total: 65296,
          totals: { all: 2600 },
          deals: [{ id: 1, title: 'Claude Freebie', freebie: 1, category: 'ai_credit', created_at: '2026-11-29T10:00:00Z' }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          ready: true,
          meta: { total: 65296, raw_only_total: 52000, refined_total: 13296 },
          total: 65296,
          limit: 30,
          next_cursor: '1795950000:100',
          has_more: true,
          highlight_terms: ['claude'],
          items: [
            {
              id: 500,
              signal_id: 9001,
              created_ts: 1795953600,
              channel: 'tg',
              source_name: 'tg_ai',
              title: 'TG Raw Claude Drop',
              summary: 'Details inside',
              url: 'https://t.me/example/1',
              has_deal_signal: true,
              stage: 'raw_only',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          ready: true,
          meta: { total: 65296 },
          total: 65296,
          limit: 30,
          next_cursor: null,
          has_more: false,
          items: [
            {
              id: 501,
              signal_id: 9002,
              created_at: '2026-11-29T11:50:00Z',
              channel: 'x',
              source_name: 'x_ai',
              title: 'X Raw Claude Page 2',
              url: 'https://x.com/i/web/status/1',
              has_deal_signal: false,
              stage: 'refined',
              refined_score: 6.5,
              refined_category: 'ai_credit',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ 'Retry-After': '10' }),
        json: async () => ({}),
      });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const cluesRes = await fetchDeals('clues', {
        query: 'claude',
        quickMode: 'freebie',
        forceRefresh: true,
        lang: 'zh',
      });
      expect(String(fetchMock.mock.calls[0][0])).toContain(
        'sort=latest&min_score=4&freebie=1&q=claude&page=1&page_size=50&limit=50&offset=0'
      );
      expect(cluesRes.rawPoolHits).toBe(345);
      expect(cluesRes.rawPoolTotal).toBe(65296);

      const rawPage1 = await fetchRawPool({ forceRefresh: false, lang: 'zh' });
      expect(fetchMock.mock.calls[1][1]?.credentials).toBe('omit');
      expect(rawPage1.cards[0].badges.map((b) => b.text)).toContain('TG社媒·需核验');
      expect(rawPage1.cards[0].createdAt).toBe(new Date(1795953600 * 1000).toISOString());
      expect(rawPage1.cards[0].detailBlocks?.some((b) => b.label === '采集时间')).toBe(true);
      expect(formatLocalDateTime(rawPage1.cards[0].createdAt)).toMatch(/^\d{2}-\d{2} \d{2}:\d{2}$/);
      expect(
        formatRelativeTime(new Date(Date.now() + 2 * 86400_000).toISOString(), 'zh')
      ).toMatch(/^\d{2}-\d{2} \d{2}:\d{2}$/);
      expect(rawPage1.hasMore).toBe(true);
      expect(rawPage1.nextCursor).toBe('1795950000:100');

      // Within 60s TTL, second default call hits cache without extra fetch
      const rawCached = await fetchRawPool({ forceRefresh: false, lang: 'zh' });
      expect(rawCached.cards[0].id).toBe(rawPage1.cards[0].id);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Cursor pagination never sends deep offset and appends new page
      const rawPage2 = await fetchMoreRawPool(rawPage1, { lang: 'zh' });
      expect(String(fetchMock.mock.calls[2][0])).toContain('cursor=1795950000%3A100');
      expect(String(fetchMock.mock.calls[2][0])).not.toContain('offset=');
      expect(rawPage2.cards.map((c) => c.id)).toEqual(['raw:500:9001', 'raw:501:9002']);

      // 429 triggers RawPoolRateLimitError and blocks immediate repeat requests locally
      await expect(fetchRawPool({ query: 'test429', forceRefresh: true })).rejects.toBeInstanceOf(
        RawPoolRateLimitError
      );
      await expect(fetchRawPool({ query: 'blocked', forceRefresh: true })).rejects.toBeInstanceOf(
        RawPoolRateLimitError
      );
      expect(fetchMock).toHaveBeenCalledTimes(4);
    } finally {
      vi.unstubAllGlobals();
      await resetDealsBackoffForTest();
      await resetRawPoolCachesForTest();
      await storageRemove('cache:v6:deals:clues');
      await storageRemove(RAW_POOL_DEFAULT_CACHE_KEY);
    }
  });

  it('supports bilingual rawPool displayLang (zh/en/orig), translation badges, orig detail blocks, and zero-fetch cache switching', async () => {
    await resetRawPoolCachesForTest();
    expect(buildRawPoolUrl({ displayLang: 'zh' })).toContain('lang=zh');
    expect(buildRawPoolUrl({ displayLang: 'en' })).toContain('lang=en');
    expect(buildRawPoolUrl({ displayLang: 'orig' })).toContain('lang=orig');

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        ok: true,
        ready: true,
        meta: {
          total: 65381,
          translated_zh_total: 5404,
          translated_en_total: 4917,
          by_channel: { rss: 31283, forum: 18260, x: 6849 },
        },
        total: 2,
        limit: 30,
        next_cursor: null,
        has_more: false,
        items: [
          {
            id: 700,
            signal_id: 9700,
            created_ts: 1795953600,
            channel: 'rss',
            source_name: 'slickdeals',
            title: 'Slickdeals Daily Giveaway',
            summary: 'Win a gift card today.',
            title_zh: 'Slickdeals 每日抽奖赠品',
            summary_zh: '今日赢取礼品卡。',
            title_en: 'Slickdeals Daily Giveaway',
            summary_en: 'Win a gift card today.',
            translation_status: 'bilingual',
            url: 'https://example.com/sd',
            stage: 'raw_only',
          },
          {
            id: 701,
            signal_id: 9701,
            created_ts: 1795953500,
            channel: 'forum',
            source_name: 'linuxdo',
            title: '免费白嫖一年云主机',
            summary: '实测可领。',
            title_zh: '免费白嫖一年云主机',
            summary_zh: '实测可领。',
            title_en: 'Free 1-year cloud VPS promo',
            summary_en: 'Tested and working.',
            translation_status: 'native_zh',
            url: 'https://example.com/ld',
            stage: 'refined',
            refined_score: 7.2,
          },
        ],
      }),
    });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const zhRes = await fetchRawPool({ query: 'vps', lang: 'zh', displayLang: 'zh' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0][0])).toContain('lang=zh');
      expect(zhRes.displayLang).toBe('zh');
      expect(zhRes.meta.translated_zh_total).toBe(5404);
      expect(zhRes.meta.translated_en_total).toBe(4917);
      expect(zhRes.meta.by_channel?.rss).toBe(31283);

      // Item 700: translated to zh -> shows zh title/summary + '译' badge + orig title/summary blocks
      const sdZh = zhRes.cards[0];
      expect(sdZh.title).toBe('Slickdeals 每日抽奖赠品');
      expect(sdZh.summary).toBe('今日赢取礼品卡。');
      expect(sdZh.badges.map((b) => b.text)).toContain('译');
      expect(sdZh.detailBlocks?.find((b) => b.label === '原文标题')?.text).toBe(
        'Slickdeals Daily Giveaway'
      );
      expect(sdZh.detailBlocks?.find((b) => b.label === '原文摘要')?.text).toBe(
        'Win a gift card today.'
      );

      // Item 701: native_zh in zh mode -> identical to orig, must NOT stamp '译' or duplicate orig block
      const ldZh = zhRes.cards[1];
      expect(ldZh.title).toBe('免费白嫖一年云主机');
      expect(ldZh.badges.map((b) => b.text)).not.toContain('译');
      expect(ldZh.detailBlocks?.some((b) => b.label === '原文标题')).toBe(false);

      // Switch to orig -> hits memory cache with 0 extra fetches
      const origRes = await fetchRawPool({ query: 'vps', lang: 'zh', displayLang: 'orig' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(origRes.displayLang).toBe('orig');
      expect(origRes.cards[0].title).toBe('Slickdeals Daily Giveaway');
      expect(origRes.cards[0].badges.map((b) => b.text)).not.toContain('译');
      expect(origRes.cards[0].detailBlocks?.some((b) => b.label === '原文标题')).toBe(false);

      // Switch to en with UI lang='en' -> hits memory cache with 0 extra fetches
      const enRes = await fetchRawPool({ query: 'vps', lang: 'en', displayLang: 'en' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(enRes.displayLang).toBe('en');
      expect(enRes.cards[0].title).toBe('Slickdeals Daily Giveaway');
      expect(enRes.cards[0].badges.map((b) => b.text)).not.toContain('Translated');
      expect(enRes.cards[1].title).toBe('Free 1-year cloud VPS promo');
      expect(enRes.cards[1].summary).toBe('Tested and working.');
      expect(enRes.cards[1].badges.map((b) => b.text)).toContain('Translated');
      expect(enRes.cards[1].detailBlocks?.find((b) => b.label === 'Original Title')?.text).toBe(
        '免费白嫖一年云主机'
      );
    } finally {
      vi.unstubAllGlobals();
      await resetRawPoolCachesForTest();
    }
  });

  it('falls back cleanly to offset pagination in pg16 raw-pool mode when next_cursor is omitted', async () => {
    await resetRawPoolCachesForTest();
    expect(buildRawPoolUrl({ offset: 30, limit: 30 })).toContain('offset=30');
    expect(buildRawPoolUrl({ cursor: 'abc', offset: 30 })).not.toContain('offset=');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          data_version: 'pg16:121241',
          total: 121241,
          limit: 1,
          offset: 0,
          has_more: true,
          items: [
            {
              id: 801,
              signal_id: 9801,
              created_ts: 1795962985,
              channel: 'forum',
              title: 'PG16 Page 1',
              stage: 'raw_only',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          data_version: 'pg16:121241',
          total: 121241,
          limit: 1,
          offset: 1,
          has_more: true,
          items: [
            {
              id: 802,
              signal_id: 9802,
              created_ts: 1795962980,
              channel: 'rss',
              title: 'PG16 Page 2',
              stage: 'raw_only',
            },
          ],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const p1 = await fetchRawPool({ limit: 1, lang: 'zh', forceRefresh: true });
      expect(p1.hasMore).toBe(true);
      expect(p1.nextCursor).toBeNull();
      expect(p1.nextOffset).toBe(1);

      const p2 = await fetchMoreRawPool(p1, { limit: 1, lang: 'zh' });
      expect(String(fetchMock.mock.calls[1][0])).toContain('offset=1');
      expect(String(fetchMock.mock.calls[1][0])).not.toContain('cursor=');
      expect(p2.cards.map((c) => c.id)).toEqual(['raw:801:9801', 'raw:802:9802']);
      expect(p2.nextOffset).toBe(2);
    } finally {
      vi.unstubAllGlobals();
      await resetRawPoolCachesForTest();
    }
  });

  it('guards pickLangText and rawPool against pseudo-Chinese fallback, uses display_title/display_summary, and builds PaginationMeta/page items cleanly', async () => {
    await resetRawPoolCachesForTest();
    expect(hasChinese('阿里云免费试用')).toBe(true);
    expect(hasChinese('Free tier promo')).toBe(false);
    expect(isValidZhTranslation('Free tier promo', 'Free tier promo')).toBe(false);
    expect(isValidZhTranslation('AWS Free Tier', 'Original title')).toBe(false);
    expect(isValidZhTranslation('阿里云免费', 'Aliyun Free')).toBe(true);

    expect(
      pickLangText(
        {
          title: 'GitHub Copilot Free Tier',
          title_zh: 'GitHub Copilot Free Tier',
          title_en: 'GitHub Copilot Free Tier',
        },
        'title',
        'zh'
      )
    ).toBe('GitHub Copilot Free Tier');

    expect(buildPageItems(1, 10)).toEqual([1, 2, 3, 'ellipsis', 10]);
    expect(buildPageItems(5, 101)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 101]);

    const cursorMeta = normalizePaginationMeta({
      pagination: {
        page: 102,
        page_size: 50,
        total: 65636,
        total_pages: 1313,
        offset: null,
        has_prev: true,
        has_more: true,
        next_cursor: '1795000:5000',
        max_jump_page: 101,
        mode: 'cursor',
      },
      itemCount: 50,
    });
    expect(cursorMeta.max_jump_page).toBe(101);
    expect(cursorMeta.mode).toBe('cursor');
    expect(cursorMeta.next_cursor).toBe('1795000:5000');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          page: 2,
          page_size: 20,
          total_pages: 3,
          has_prev: true,
          total: 55,
          has_more: true,
          pagination: {
            page: 2,
            page_size: 20,
            total: 55,
            total_pages: 3,
            offset: 20,
            has_prev: true,
            has_more: true,
            next_cursor: null,
            max_jump_page: 101,
            mode: 'offset',
          },
          items: [
            {
              id: 901,
              signal_id: 9901,
              created_ts: 1795962985,
              channel: 'rss',
              title: 'Free Spins Friday',
              summary: 'Claim 10 free spins',
              title_zh: 'Free Spins Friday',
              summary_zh: 'Claim 10 free spins',
              display_title: '周五免费旋转抽奖',
              display_summary: '领取 10 次免费旋转',
              stage: 'raw_only',
            },
            {
              id: 902,
              signal_id: 9902,
              created_ts: 1795962900,
              channel: 'x',
              title: 'Untranslated English Only Drop',
              summary: 'Details on site',
              title_zh: 'Untranslated English Only Drop',
              display_title: 'Untranslated English Only Drop',
              stage: 'raw_only',
            },
          ],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    try {
      const page2Res = await fetchRawPool({ page: 2, pageSize: 20, lang: 'zh' });
      expect(String(fetchMock.mock.calls[0][0])).toContain(
        'page_size=20&limit=20&lang=zh&page=2&offset=20'
      );
      expect(page2Res.pagination.page).toBe(2);
      expect(page2Res.pagination.page_size).toBe(20);
      expect(page2Res.pagination.total_pages).toBe(3);
      expect(page2Res.pagination.has_prev).toBe(true);
      expect(page2Res.pagination.max_jump_page).toBe(101);

      // Item 901: pseudo-Chinese title_zh rejected -> uses Chinese display_title/display_summary fallback + '译'
      expect(page2Res.cards[0].title).toBe('周五免费旋转抽奖');
      expect(page2Res.cards[0].summary).toBe('领取 10 次免费旋转');
      expect(page2Res.cards[0].badges.map((b) => b.text)).toContain('译');

      // Item 902: pseudo-Chinese English everywhere -> falls back to title WITHOUT false '译' badge
      expect(page2Res.cards[1].title).toBe('Untranslated English Only Drop');
      expect(page2Res.cards[1].badges.map((b) => b.text)).not.toContain('译');
    } finally {
      vi.unstubAllGlobals();
      await resetRawPoolCachesForTest();
    }
  });

  it.skipIf(!runLiveTests)('verifies live /deal/api/deals min_score=4, raw_pool_hits, and /deal/api/raw-pool contract', async () => {
    await resetDealsBackoffForTest();
    await resetRawPoolCachesForTest();

    const cluesLive = await fetchDeals('clues', {
      query: 'claude',
      page: 1,
      pageSize: 20,
      forceRefresh: true,
      lang: 'zh',
    });
    expect(cluesLive.cards.length).toBeLessThanOrEqual(20);
    expect(cluesLive.pagination.page).toBe(1);
    expect(cluesLive.pagination.page_size).toBe(20);
    expect(cluesLive.matchedTotal).toBeGreaterThan(0);
    if (cluesLive.rawPoolHits !== undefined) {
      expect(cluesLive.rawPoolHits).toBeGreaterThan(0);
    }
    if (cluesLive.rawPoolTotal !== undefined) {
      expect(cluesLive.rawPoolTotal).toBeGreaterThan(1000);
    }

    const rawDefault = await fetchRawPool({ forceRefresh: true, lang: 'zh', displayLang: 'zh' });
    expect(rawDefault.cards.length).toBe(50);
    expect(rawDefault.pagination.page).toBe(1);
    expect(rawDefault.pagination.page_size).toBe(50);
    expect(rawDefault.pagination.total_pages).toBeGreaterThan(100);
    expect(rawDefault.pagination.max_jump_page).toBe(101);
    expect(rawDefault.meta.total ?? rawDefault.total).toBeGreaterThan(1000);
    expect(rawDefault.displayLang).toBe('zh');
    expect(rawDefault.meta.by_channel?.rss ?? 0).toBeGreaterThan(1000);
    expect(rawDefault.hasMore).toBe(true);

    const rawClaude = await fetchRawPool({ query: 'claude', forceRefresh: true, lang: 'zh' });
    expect(rawClaude.cards.length).toBeGreaterThan(0);
    expect(rawClaude.total).toBeGreaterThan(0);

    await resetRawPoolCachesForTest();
    await storageRemove('cache:v6:deals:clues');
  }, 30000);
});
