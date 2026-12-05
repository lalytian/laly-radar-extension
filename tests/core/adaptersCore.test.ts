import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectBenefits,
  fetchAiGuide,
  parseAiDataJs,
  relatedInfo,
} from '../../src/adapters/aiGuide';
import { buildBoardChips, parseIsoDeadline } from '../../src/adapters/aiGuide.rules';
import { fetchAllCatalogPages } from '../../src/adapters/catalogPagination';
import { fetchCloudProviders, parseCloudDataJs } from '../../src/adapters/cloudProviders';
import {
  mapTone,
  normalizeProviderCard,
  normalizeVpsCnCard,
} from '../../src/adapters/cloudProviders.parsers';
import { fetchDailyClaimsCatalog } from '../../src/adapters/dailyClaims';
import {
  buildExternalSearchUrl,
  getSearchEngines,
  searchGithubFederated,
} from '../../src/adapters/githubSearch';
import {
  fetchGithubTrending,
  fetchFollowedGithubRepos,
  pollSubmissionStatus,
  submitRepoForPublicTracking,
  toggleGithubRepoFollow,
  trendingRepoToSearchCard,
} from '../../src/adapters/githubTrending';
import { fetchNavBootstrap } from '../../src/adapters/navBootstrap';
import {
  fetchRankings,
  rankingsToSearchCards,
  resolvePortalAssetUrl,
} from '../../src/adapters/rankings';
import { fetchResetRadar } from '../../src/adapters/resetRadar';
import { storageRemove } from '../../src/lib/cache';

describe('src/adapters core offline unit & parser coverage', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    await storageRemove('cache:v4:ai:cn:zh');
    await storageRemove('cache:v4:ai:global:en');
    await storageRemove('cache:v4:vps-cn:zh');
    await storageRemove('cache:v4:cloud-global:en');
    await storageRemove('cache:v4:nav:fuli:zh');
    await storageRemove('cache:v4:nav:fuli:en');
    await storageRemove('cache:v2:reset:entries');
    await storageRemove('cache:v2:rankings:value');
    await storageRemove('cache:v1:github:trending');
  });

  it('covers aiGuide.rules & fetchAiGuide across benefits, activities, pricing, and cache hit', async () => {
    expect(() => parseAiDataJs('bad payload')).toThrow();
    expect(() => parseAiDataJs('window.AI_DATA = {"vendors":[]} ;')).toThrow();
    const parsed = parseAiDataJs(
      'window.AI_DATA = {"boards":[{"n":"Models","c":[1]}],"cats":["Models"],"vendors":[{"id":1,"n":"V","r":1}]};'
    );
    expect(parsed.vendors).toHaveLength(1);
    expect(parseIsoDeadline('Ends 2099-12-31').expired).toBe(false);
    expect(parseIsoDeadline('Ended 2020-01-01').expired).toBe(true);
    expect(parseIsoDeadline('no date').expired).toBe(false);

    const vendorWithRules = {
      id: 10,
      n: 'Kimi',
      d: 'kimi.moonshot.cn',
      r: 1,
      board_ids: [1],
      no_card: true,
      b: [
        ['免费额度', '每天签到送 1000 tokens，3 选 1 权益'],
        ['学生优惠', '高校认证满 100 减 50，有效期 30 天'],
        ['新用户专享', '新客注册送 10 元额度'],
      ] as Array<[string, string]>,
      a: [
        ['限时活动', '2099-06-01 截止', '参与领取算力'],
        ['往期活动', '2020-01-01 截止', '已结束'],
      ] as Array<[string, string, string]>,
      q: [['免费额度', '登录即可'], ['学生', '需学信网认证']] as Array<[string, string]>,
      w: [['免费额度', 'Web 端设置页']] as Array<[string, string]>,
      s: ['单日限额 50 次'],
      p: {
        f: '每月赠送免费额度',
        m: '按量计费',
        note: '支持 API',
        rows: [
          ['免费版', '0 元/月', '—', '每日签到'],
          ['Pro', '¥49/月', '首月 ¥9.9', '高并发'],
        ],
      },
    };
    expect(relatedInfo(vendorWithRules, 'q', '学生优惠', '高校学生认证')).toContain('需学信网认证');
    expect(collectBenefits([vendorWithRules]).length).toBeGreaterThanOrEqual(2);
    expect(buildBoardChips([{ n: 'Models', c: [1] }], [])).toEqual([]);

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        ok: true,
        data: {
          items: [vendorWithRules],
          facets: { boards: [{ id: 1, key: 'models', label: '模型', count: 1 }] },
          total: 1,
          has_more: false,
        },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const fresh = await fetchAiGuide('cn', { forceRefresh: true, lang: 'zh' });
    expect(fresh.vendorCount).toBe(1);
    expect(fresh.benefits.length).toBeGreaterThanOrEqual(1);
    expect(fresh.activities).toHaveLength(2);
    expect(fresh.activities[0].expired).toBe(false);
    expect(fresh.activities[1].expired).toBe(true);
    expect(fresh.pricing).toHaveLength(1);
    expect(fresh.pricing[0].pricingTable?.rows).toHaveLength(2);

    const cached = await fetchAiGuide('cn', { forceRefresh: false, lang: 'zh' });
    expect(cached.vendorCount).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('covers cloudProviders.parsers & fetchCloudProviders for cn and global scopes', async () => {
    expect(() => parseCloudDataJs('invalid')).toThrow();
    expect(() => parseCloudDataJs('window.OFC_DATA = {}; window.OFC_SCHEMA = {};')).toThrow();
    const parsedJs = parseCloudDataJs(
      'window.OFC_DATA = {"providers":[{"id":"p1","vendor":"Oracle"}]}; window.OFC_SCHEMA = {};'
    );
    expect(parsedJs.providers).toHaveLength(1);
    expect(mapTone('green')).toBe('accent');
    expect(mapTone('blue')).toBe('blue');
    expect(mapTone('amber')).toBe('warn');
    expect(mapTone('red')).toBe('danger');
    expect(mapTone('purple')).toBe('purple');
    expect(mapTone('green', 'paid')).toBe('muted');

    const provCard = normalizeProviderCard(
      {
        id: 'cf-workers',
        vendor: 'Cloudflare',
        product: 'Workers',
        type: 'serverless',
        gates: ['Phone verification'],
        offer: '100k req/day',
        offer_en: '100k requests daily',
        spec: ['10ms CPU'],
        limits: ['Daily cap'],
        region: ['Global'],
        status: 'ok',
        free_kind: 'forever',
        cn_access: true,
        keepalive: false,
        price_usd: 0,
        duration: 'Permanent',
        best_for: 'Edge API',
      },
      {},
      'en',
      'global'
    );
    expect(provCard.filterKeys.gate).toBe('L2');
    expect(provCard.filterKeys.noKeepalive).toBe(true);
    expect(provCard.filterKeys.cnAccess).toBe(true);

    const vpsCard = normalizeVpsCnCard(
      {
        id: 'tx-1',
        vendor: 'Tencent',
        product: 'Lighthouse',
        category: 'newuser',
        first_year: '¥68',
        renew: '¥68',
        desc: '2C2G 轻量',
        cond: '新用户',
        stars: 5,
        status: 'sok',
        region: '广州',
        term: '1年',
      },
      'zh',
      new Set(),
      new Set()
    );
    expect(vpsCard.filterKeys.renewSame).toBe(true);
    expect(vpsCard.badges.some((b) => b.text === '★★★★★')).toBe(true);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          data: {
            items: [{ id: 'tx-1', vendor: 'Tencent', category: 'newuser', price: 68 }],
            total: 1,
            has_more: false,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          ok: true,
          data: {
            items: [{ id: 'cf-1', vendor: 'Cloudflare', type: 'serverless', free_kind: 'forever', gate: 'L0' }],
            facets: { types: [{ id: 1, key: 'serverless', label: 'Serverless', count: 1 }] },
            total: 1,
            has_more: false,
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const cnRes = await fetchCloudProviders('cn', { forceRefresh: true, lang: 'zh' });
    expect(cnRes.totalCount).toBe(1);
    const glRes = await fetchCloudProviders('global', { forceRefresh: true, lang: 'en' });
    expect(glRes.totalCount).toBe(1);
    expect(glRes.kindTotals?.forever).toBe(1);
    expect(glRes.gateChips?.[0].key).toBe('L0');
    expect(glRes.typeChips?.[0].key).toBe('serverless');

    // Cached read uses zero extra fetches
    const glCached = await fetchCloudProviders('global', { forceRefresh: false, lang: 'en' });
    expect(glCached.totalCount).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('covers navBootstrap, catalogPagination, rankings, resetRadar, githubTrending, githubSearch & dailyClaims', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/deal/api/nav/fuli')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            ok: true,
            data: {
              items: [
                {
                  id: 101,
                  name: 'DeepSeek',
                  url: 'https://chat.deepseek.com',
                  nav_board: 'ai',
                  nav_board_label: 'AI',
                  nav_group: 'Chat',
                  health_status: 'alive',
                  nav_clicks: 500,
                  logo_url: '/assets/ds.png',
                  description: 'trial_credit | official_verified | ¥120.00 (estimated)',
                  tags: ['always_free', '{"ignore":1}'],
                },
              ],
              facets: { boards: [{ id: 1, key: 'ai', label: 'AI', count: 1 }] },
              total: 1,
              has_more: false,
            },
          }),
        };
      }
      if (url.includes('/deal/api/rankings/value')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            ok: true,
            meta: { generated_date: '2026-12-04' },
            data: {
              items: [
                {
                  id: 1,
                  rank: 1,
                  model_name: 'Claude',
                  title: 'Best Coding',
                  provider: 'Anthropic',
                  value_cny: 199,
                  url: 'https://anthropic.com',
                },
              ],
            },
          }),
        };
      }
      if (url.includes('/deal/api/resets/events')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            ok: true,
            data: {
              items: [
                {
                  event_key: 'ev-codex-1',
                  product_key: 'codex',
                  product_name: 'Codex',
                  kind: 'reset',
                  status: 'restored',
                  title: 'Codex Quota Restored',
                  summary: 'All plans restored',
                  occurred_at: '2026-12-04T08:00:00Z',
                  yes_count: 5,
                  no_count: 1,
                  my_vote: 'yes',
                  evidence: { hot_score: 95, how_to_claim_zh: 'Re-login' },
                  sources: [{ platform_counts: { 'x.com': 3 } }],
                },
              ],
            },
          }),
        };
      }
      if (url.includes('/deal/api/resets/sources')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            ok: true,
            data: {
              items: [{ source_key: 's1', source_name: 'X Monitor', health: 'healthy', fetched_count_24h: 12 }],
            },
          }),
        };
      }
      if (url.includes('/deal/api/resets/platforms')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            ok: true,
            data: {
              items: [{ product_key: 'codex', name: 'Codex', official_url: 'https://chatgpt.com/codex' }],
            },
          }),
        };
      }
      if (url.includes('/trending/api/projects')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            items: [
              {
                id: 'repo-1',
                name: 'org/cool-ai',
                description: 'AI agent',
                aiSummary: '智能体框架',
                language: 'TypeScript',
                topics: ['ai', 'agent'],
                stars: 1200,
                trends: { '24': { delta: 50 }, '168': { delta: 200 } },
              },
            ],
          }),
        };
      }
      if (url.includes('/trending/api/search/github')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers(),
          json: async () => ({
            ok: true,
            data: { items: [{ full_name: 'org/cool-ai', tracked: true }], total: 1 },
            meta: { page: 1, page_size: 30, total_pages: 1 },
          }),
        };
      }
      if (url.includes('/deal/api/daily-claims')) {
        return {
          ok: true,
          status: 404,
          headers: new Headers(),
          json: async () => ({}),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ ok: true, data: {} }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    // catalogPagination + navBootstrap
    const navZh = await fetchNavBootstrap({ forceRefresh: true, lang: 'zh' });
    expect(navZh.totalSites).toBe(1);
    expect(navZh.allCards[0].iconUrl).toBe('https://lalyvip.com/assets/ds.png');
    const navEnCached = await fetchNavBootstrap({ forceRefresh: true, lang: 'en' });
    expect(navEnCached.treeGroups[0].category.name).toBe('AI & Models');

    // rankings
    expect(resolvePortalAssetUrl('./img/a.png')).toBe('https://lalyvip.com/img/a.png');
    const rankRes = await fetchRankings({ forceRefresh: true, category: 'coding' });
    expect(rankRes.modelsCard?.key).toBe('value');
    expect(rankingsToSearchCards(rankRes, 'en').length).toBeGreaterThan(1);

    // resetRadar
    const resetRes = await fetchResetRadar({ forceRefresh: true, lang: 'zh', accessToken: 'tok' });
    expect(resetRes.cards).toHaveLength(1);
    expect(resetRes.cards[0].filterKeys.status).toBe('landed');
    expect(resetRes.sourcesLive).toBe(1);
    expect(resetRes.voteMap?.['reset:ev-codex-1']?.myVote).toBe('yes');

    // githubTrending & follows
    const tr = await fetchGithubTrending({ forceRefresh: true });
    expect(tr.totalCount).toBe(1);
    const trCard = trendingRepoToSearchCard(tr.items[0], 'zh');
    expect(trCard.favKey).toBe('repo:org/cool-ai');
    const follows = await fetchFollowedGithubRepos();
    expect(Array.isArray(follows.github_repos)).toBe(true);
    const tog = await toggleGithubRepoFollow('org/cool-ai', false);
    expect(tog.following).toBe(true);

    // githubSearch
    expect(getSearchEngines('en').find((e) => e.id === 'baidu')?.label).toBe('Baidu');
    expect(buildExternalSearchUrl('pool', 'x')).toBeNull();
    await expect(searchGithubFederated('a')).rejects.toThrow(/2/);
    const ghSearch = await searchGithubFederated('agent');
    expect(ghSearch.total).toBe(1);

    // dailyClaims 404 pending fallback
    const claims = await fetchDailyClaimsCatalog({ force: true });
    expect(claims.pending).toBe(true);

    // fetchAllCatalogPages error path
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: new Headers(),
      json: async () => ({}),
    });
    await expect(fetchAllCatalogPages('https://lalyvip.com/deal/api/nav/fuli')).rejects.toThrow(/500/);

    // submitRepoForPublicTracking & pollSubmissionStatus error paths
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      headers: new Headers(),
      json: async () => ({ error: { message: 'bad repo' } }),
    });
    await expect(submitRepoForPublicTracking('bad')).rejects.toThrow(/bad repo/);
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: new Headers(),
      json: async () => ({ error: 'server err' }),
    });
    await expect(pollSubmissionStatus('sub-x')).rejects.toThrow(/server err/);
  });
});
