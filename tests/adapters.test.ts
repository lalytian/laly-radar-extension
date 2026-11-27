import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchDeals,
  fetchMoreDeals,
  resetDealsBackoffForTest,
  sortDealCards,
} from '../src/adapters/deals';
import { collectBenefits, fetchAiGuide } from '../src/adapters/aiGuide';
import { fetchCloudProviders } from '../src/adapters/cloudProviders';
import { fetchNavBootstrap } from '../src/adapters/navBootstrap';
import {
  fetchGithubTrending,
  pollSubmissionStatus,
  sortTrendingRepos,
  submitRepoForPublicTracking,
  TRENDING_SUBMISSIONS_API,
} from '../src/adapters/githubTrending';
import { fetchBlogPosts, sortBlogCards } from '../src/adapters/blog';
import { fetchResetRadar } from '../src/adapters/resetRadar';
import { fetchRankings } from '../src/adapters/rankings';
import {
  BLOG_CACHE_TTL_MS,
  CACHE_TTL_MS,
  DEALS_CACHE_TTL_MS,
  getCached,
  getTabCacheTtlMs,
  purgeLegacyCaches,
  storageGet,
  storageRemove,
  storageSet,
} from '../src/lib/cache';
import {
  ACCOUNT_FAVORITES_BASE,
  FAVORITES_STORAGE_KEY,
  mergeNavSiteIdsIntoFavorites,
  normalizeRepoKey,
  normalizeSiteKey,
  syncFavoritesWithAccount,
  toggleFavoriteItem,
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
import { formatFuliDescription, translateFuliTag } from '../src/lib/i18n';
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
    expect(manifest.permissions).toEqual(['sidePanel', 'storage', 'alarms', 'identity']);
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

  it('runs live federated GitHub search for Chinese query "游戏"', async () => {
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
          user: 'tianli',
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
                      marked_by: 'tianli#1',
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
      expect(res.user).toBe('tianli');
      expect(res.layers.raw_signals.rows).toHaveLength(1);
      expect(res.layers.raw_signals.rows[0].signal_id).toBe(219651);
      expect(res.layers.raw_signals.rows[0].marks[0].mark_type).toBe('useful');
      expect(res.layers.primary_filtered_pool.error).toContain('UndefinedColumn');

      const addRes = await markSearchHit(
        { signalId: 219651, markType: 'pinned', action: 'add', note: '重点跟进', markedBy: 'tianli#1' },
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
  it('deals adapter fetches independent clues and must_grab feeds and sorts newest first (B1-1~B1-5)', async () => {
    const [cluesZh, cluesEn, mustGrab] = await Promise.all([
      fetchDeals('clues', { forceRefresh: true, lang: 'zh' }),
      fetchDeals('clues', { forceRefresh: false, lang: 'en' }),
      fetchDeals('must_grab', { forceRefresh: true, lang: 'zh' }),
    ]);
    expect(cluesZh.cards.length).toBe(50);
    expect(cluesZh.totalCount).toBeGreaterThan(1000);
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

    // Unit test verifying newest beats higher-score older deals, while score mode flips order
    const mockDeals: RadarCard[] = [
      {
        id: 'deal:clues:1',
        title: 'Old high score',
        badges: [],
        score: 9.5,
        createdAt: '2026-11-10T00:00:00Z',
        expiresAt: '2026-12-01T00:00:00Z',
        filterKeys: {},
        searchText: 'old',
      },
      {
        id: 'deal:clues:2',
        title: 'New lower score',
        badges: [],
        score: 5.0,
        createdAt: '2026-11-26T08:00:00Z',
        expiresAt: '2026-11-28T00:00:00Z',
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
  }, 20000);

  it('aiGuide adapter parses cn & global data.js + data.en.js and deduplicates collectBenefits (B2, B3)', async () => {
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

    // Keling AI should appear with pricing table (4 tiers) & benefit entries
    const kelingPrice = cn.pricing.find((c) => c.title.includes('可灵'));
    expect(kelingPrice).toBeDefined();
    expect(kelingPrice?.pricingTable?.rows.length).toBe(4);

    // Verify collectBenefits deduplication unit invariant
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
  }, 20000);

  it('cloudProviders adapter parses data.js & data.en.js and splits strictly by country (B4, B5)', async () => {
    const [cn, global, globalEn] = await Promise.all([
      fetchCloudProviders('cn', { forceRefresh: true, lang: 'zh' }),
      fetchCloudProviders('global', { forceRefresh: true, lang: 'zh' }),
      fetchCloudProviders('global', { forceRefresh: true, lang: 'en' }),
    ]);
    expect(cn.totalCount + global.totalCount).toBeGreaterThanOrEqual(500);
    expect(cn.totalCount).toBeGreaterThan(10);
    expect(global.totalCount).toBeGreaterThan(400);
    expect(globalEn.totalCount).toBeGreaterThan(400);
    expect(globalEn.cards.some((c) => /[A-Za-z]{6,}/.test(c.warningText || ''))).toBe(true);

    const paidCard = global.cards.find((c) => c.filterKeys.kind === 'paid');
    expect(paidCard).toBeDefined();
    expect(paidCard?.badges.some((b) => b.text.includes('对照'))).toBe(true);
  }, 20000);

  it('navBootstrap adapter loads 6 categories, deduplicated ACE Studio, and bilingual zh/en (B6)', async () => {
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

    const [navZh, navEn] = await Promise.all([
      fetchNavBootstrap({ forceRefresh: true, lang: 'zh' }),
      fetchNavBootstrap({ forceRefresh: false, lang: 'en' }),
    ]);
    expect(navZh.treeGroups).toHaveLength(6);
    expect(navZh.totalSites).toBeGreaterThanOrEqual(700);
    expect(navZh.topTagChips.length).toBeGreaterThanOrEqual(20);
    expect(Array.isArray(navZh.allCards[0].filterKeys.tags)).toBe(true);

    // Upstream fixed duplicate ACE Studio rows & pipe-enum summaries
    const aceZh = navZh.allCards.filter((c) => c.title.includes('ACE Studio'));
    const aceEn = navEn.allCards.filter((c) => c.title.includes('ACE Studio'));
    expect(aceZh).toHaveLength(1);
    expect(aceZh[0].summary).toContain('积分');
    expect(aceEn[0].summary).toMatch(/[A-Za-z]{4,}/);

    // Ensure no raw unvalued or bogus enum-only summaries leak into Chinese UI summaries
    expect(navZh.allCards.some((c) => (c.summary || '').includes('(unvalued)'))).toBe(false);
    expect(navZh.allCards.some((c) => (c.summary || '').includes('待估值'))).toBe(false);
    expect(navZh.topTagChips.find((t) => t.key === 'official_verified')?.label).toBe('官方核验');
    expect(navEn.topTagChips.find((t) => t.key === 'official_verified')?.label).toBe(
      'Official Verified'
    );
  }, 20000);

  it('blog adapter fetches Halo posts, builds categories/tags, and sorts correctly', async () => {
    const blog = await fetchBlogPosts({ forceRefresh: true, lang: 'zh' });
    expect(blog.totalCount).toBeGreaterThan(50);
    expect(blog.categoryChips.length).toBeGreaterThan(0);
    expect(blog.tagChips.length).toBeGreaterThan(0);
    expect(blog.cards[0].url?.startsWith('https://halo.lalyvip.com/')).toBe(true);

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
  }, 20000);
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

    await storageSet('cache:v5:deals:clues', {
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
        'https://lalyvip.com/deal/api/deals?sort=newest&limit=50&offset=0'
      );
      expect(fetchMock.mock.calls[0][1]?.cache).toBe('no-store');
      expect(res.cards[0].title).toBe('Fresh newest deal');
    } finally {
      vi.unstubAllGlobals();
      await storageRemove('cache:v5:deals:clues');
    }
  });

  it('purges legacy cache:v1-v4 keys without touching user data, preserves scrolled pages on head refresh, and appends cache-buster on forceRefresh', async () => {
    await storageSet('cache:v2:deals:clues', { obsolete: true });
    await storageSet('cache:v4:deals:clues', { obsolete: true });
    await storageSet('cache:v5:deals:clues', {
      fetchedAt: Date.now(),
      data: { must_grab: false, totals: { all: 1 }, deals: [{ id: 101, title: 'Cached v5 deal' }] },
    });
    await storageSet('laly_radar_notes_v1', [{ id: 'keep-me' }]);

    await purgeLegacyCaches();

    const storedV2 = await getCached('cache:v2:deals:clues', DEALS_CACHE_TTL_MS);
    const storedV4 = await getCached('cache:v4:deals:clues', DEALS_CACHE_TTL_MS);
    const cachedV5 = await getCached('cache:v5:deals:clues', DEALS_CACHE_TTL_MS);
    expect(storedV2).toBeNull();
    expect(storedV4).toBeNull();
    expect(cachedV5?.data).toBeTruthy();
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
        /^https:\/\/lalyvip\.com\/deal\/api\/deals\?sort=newest&limit=50&offset=0&_t=\d+$/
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
      await storageRemove('cache:v5:deals:clues');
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
        'https://lalyvip.com/deal/api/deals?sort=newest&category=ai_credit&limit=50&offset=0&include_totals=0'
      );
      expect(filtered.totalCount).toBe(3350);
      expect(filtered.categoryChips).toEqual(firstPage.categoryChips);

      // Pagination (offset > 0) always appends include_totals=0
      await fetchMoreDeals(firstPage, { lang: 'zh', category: 'ai_credit' });
      expect(String(fetchMock.mock.calls[1][0])).toBe(
        'https://lalyvip.com/deal/api/deals?sort=newest&category=ai_credit&limit=50&offset=50&include_totals=0'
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
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          categories: [{ id: 1, name: 'AI', slug: 'ai', sort_order: 1 }],
          sites: [],
          top_tags: [],
          meta: { generated_date: '2026-11-27' },
          cards: {},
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
      await storageRemove('cache:v5:deals:clues');
      await storageRemove('cache:v2:fuli:bootstrap');
      await storageRemove('cache:v1:rankings');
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
      await storageRemove('cache:v4:deals:clues');
    }
  });
});

describe('GitHub Trending & Nav/Repo Favorites Sync', () => {
  it('fetches live GitHub trending projects and sorts by 24h delta, 7d delta, stars, and newest', async () => {
    const trending = await fetchGithubTrending({ forceRefresh: true });
    expect(trending.totalCount).toBeGreaterThan(50);
    expect(trending.languageChips.length).toBeGreaterThan(0);
    expect(trending.items[0].html_url.startsWith('https://github.com/')).toBe(true);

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
  }, 20000);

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
        json: async () => ({ ok: true, item: { item_key: 'repo:yetone/magpie' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          items: [
            navRes.items[0],
            {
              item_key: 'repo:yetone/magpie',
              item_type: 'repo',
              source_site: 'trending.lalyvip.com',
              title: 'yetone/magpie',
              url: 'https://github.com/yetone/magpie',
              updated_at: '2026-11-26T15:30:00Z',
              deleted_at: null,
            },
          ],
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
      expect(fetchMock.mock.calls[0][0]).toBe(`${ACCOUNT_FAVORITES_BASE}/upsert`);
      expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
        'Content-Type': 'application/json',
        'X-Laly-Client': 'ext',
        Authorization: 'Bearer jwt-123',
      });

      const synced = await syncFavoritesWithAccount('jwt-123');
      expect(synced.some((x) => x.item_key === 'repo:yetone/magpie')).toBe(true);
      expect(fetchMock.mock.calls[1][0]).toBe(`${ACCOUNT_FAVORITES_BASE}/sync`);
      expect(fetchMock.mock.calls[1][1]?.credentials).toBe('include');
    } finally {
      vi.unstubAllGlobals();
      await storageRemove(FAVORITES_STORAGE_KEY);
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
        JSON.stringify({ url: 'https://github.com/yetone/magpie' })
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
  it('fetches and normalizes AI subscription reset radar entries and sources', async () => {
    const res = await fetchResetRadar({ forceRefresh: true, lang: 'zh' });
    expect(res.cards.length).toBeGreaterThan(0);
    expect(res.sources.length).toBeGreaterThan(0);
    expect(res.productChips.length).toBeGreaterThan(0);
    expect(res.cards[0].id.startsWith('reset:')).toBe(true);
    expect(res.cards[0].favKey?.startsWith('deal:reset:')).toBe(true);
    expect(['teaser', 'reset', 'card']).toContain(res.cards[0].filterKeys.kind);
  }, 15000);

  it('fetches third-party model and coding leaderboards only', async () => {
    const res = await fetchRankings({ forceRefresh: true });
    expect(res.modelsCard?.key).toBe('aa');
    expect(res.modelsCard?.previewImageUrl).toBe('https://lalyvip.com/aa-preview.jpg');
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
