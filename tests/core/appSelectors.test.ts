import { afterEach, describe, expect, it, vi } from 'vitest';
import { filterCardsForTab, type CardFilterInput } from '../../src/app/cardFilterSelectors';
import { loadDealsTab } from '../../src/app/dealsTabLoader';
import { reloadCachedTabsForLangHelper } from '../../src/app/langReloadHelper';
import {
  computeActiveMeta,
  computeCurrentPoolCards,
  type PoolSelectorSlots,
} from '../../src/app/poolSelectors';
import {
  createInitialUiTouchedFlags,
  emptySlot,
  isSlotStale,
} from '../../src/app/types';
import type { AppCoreLoaders } from '../../src/app/useAppCoreLoaders';
import type { AppFiltersController } from '../../src/app/useAppFilters';
import type { MainTabId, RadarCard } from '../../src/types/radar';

function makeCard(overrides: Partial<RadarCard> & { id: string }): RadarCard {
  return {
    title: overrides.id,
    badges: [],
    filterKeys: {},
    searchText: overrides.id.toLowerCase(),
    ...overrides,
  };
}

function makeSubTabs(overrides: Partial<Record<MainTabId, string>> = {}): Record<MainTabId, string> {
  return {
    deals: 'clues',
    'ai-cn': 'benefits',
    'ai-global': 'benefits',
    'cloud-cn': 'all',
    'cloud-global': 'all',
    nav: 'fuli',
    relays: 'all',
    'ai-news': 'events',
    trending: 'all',
    blog: 'all',
    reset: 'all',
    rankings: 'all',
    subscriptions: 'all',
    bookmarks: 'all',
    'tab-stash': 'all',
    'tab-freezer': 'all',
    'ip-check': 'all',
    'qr-shortlink': 'all',
    'totp-calc': 'all',
    notes: 'all',
    saved: 'all',
    'wooden-fish': 'all',
    'weapon-forge': 'all',
    'gold-mines': 'all',
    'game-mall': 'all',
    ...overrides,
  };
}

function makeSlots(now = Date.now()): PoolSelectorSlots {
  return {
    dealsClues: {
      data: {
        cards: [makeCard({ id: 'clue-1', createdAt: '2026-12-04T00:00:00Z', filterKeys: { category: 'ai_credit' } })],
        categoryChips: [],
        mustGrab: false,
        totalCount: 1,
        matchedTotal: 1,
        hasMore: false,
        nextOffset: 0,
        pagination: { page: 1, page_size: 20, total: 1, total_pages: 1, offset: 0, has_prev: false, has_more: false, max_jump_page: 1 },
        querySignature: 'sig-clues',
        fetchedAt: now,
      },
      loading: false,
      error: null,
    },
    dealsGames: {
      data: {
        cards: [makeCard({ id: 'game-1', filterKeys: { category: 'freebie' } })],
        categoryChips: [],
        mustGrab: false,
        totalCount: 1,
        matchedTotal: 1,
        hasMore: false,
        nextOffset: 0,
        pagination: { page: 1, page_size: 20, total: 1, total_pages: 1, offset: 0, has_prev: false, has_more: false, max_jump_page: 1 },
        querySignature: 'sig-games',
        fetchedAt: now - 10,
      },
      loading: false,
      error: null,
    },
    dealsTools: {
      data: {
        cards: [makeCard({ id: 'tool-1', filterKeys: { category: 'opensource' } })],
        categoryChips: [],
        mustGrab: false,
        totalCount: 1,
        matchedTotal: 1,
        hasMore: false,
        nextOffset: 0,
        pagination: { page: 1, page_size: 20, total: 1, total_pages: 1, offset: 0, has_prev: false, has_more: false, max_jump_page: 1 },
        querySignature: 'sig-tools',
        fetchedAt: now - 20,
      },
      loading: false,
      error: null,
    },
    dealsMustGrab: {
      data: {
        cards: [makeCard({ id: 'mg-1' })],
        categoryChips: [],
        mustGrab: true,
        totalCount: 1,
        matchedTotal: 1,
        hasMore: false,
        nextOffset: 0,
        pagination: { page: 1, page_size: 50, total: 1, total_pages: 1, offset: 0, has_prev: false, has_more: false, max_jump_page: 1 },
        querySignature: 'mg',
        fetchedAt: now - 30,
      },
      loading: false,
      error: null,
    },
    aiHotspots: {
      data: {
        items: [],
        limit: 20,
        hours: 48,
        includeDead: false,
        etag: null,
        total: 0,
        badgeCount: 0,
        from304: false,
        fetchedAt: now - 40,
        querySignature: 'hot-sig',
      },
      loading: false,
      error: null,
    },
    rawPool: {
      data: {
        cards: [makeCard({ id: 'raw-1' })],
        total: 1,
        nextCursor: null,
        nextOffset: 0,
        hasMore: false,
        highlightTerms: [],
        pagination: { page: 1, page_size: 50, total: 1, total_pages: 1, offset: 0, has_prev: false, has_more: false, max_jump_page: 1 },
        meta: { total: 1 },
        displayLang: 'zh',
        querySignature: 'raw-sig',
        fetchedAt: now - 50,
      },
      loading: false,
      error: null,
    },
    aiCn: {
      data: {
        market: 'cn',
        benefits: [makeCard({ id: 'aicn-ben', filterKeys: { kind: 'free', boards: ['chat'], rec: true } })],
        activities: [makeCard({ id: 'aicn-act' })],
        pricing: [makeCard({ id: 'aicn-pri', filterKeys: { hasFree: true } })],
        boards: [],
        benefitCounts: { all: 1, daily: 0, free: 1, new: 0, education: 0 },
        boardChips: { benefits: [], activities: [], pricing: [] },
        vendorCount: 1,
        fetchedAt: now - 60,
      },
      loading: false,
      error: null,
    },
    aiGlobal: {
      data: {
        market: 'global',
        benefits: [makeCard({ id: 'aigl-ben', filterKeys: { kind: 'new', noCard: true, daily: true } })],
        activities: [makeCard({ id: 'aigl-act' })],
        pricing: [makeCard({ id: 'aigl-pri', filterKeys: { hasFree: false } })],
        boards: [],
        benefitCounts: { all: 1, daily: 1, free: 0, new: 1, education: 0 },
        boardChips: { benefits: [], activities: [], pricing: [] },
        vendorCount: 1,
        fetchedAt: now - 70,
      },
      loading: false,
      error: null,
    },
    cloudCn: {
      data: {
        scope: 'cn',
        cards: [
          makeCard({
            id: 'ccn-1',
            filterKeys: { kind: 'newuser', status: 'active', renewSame: true, oldUserOk: true },
          }),
        ],
        freeKindChips: [],
        statusChips: [],
        totalCount: 1,
        fetchedAt: now - 80,
      },
      loading: false,
      error: null,
    },
    cloudGlobal: {
      data: {
        scope: 'global',
        cards: [
          makeCard({
            id: 'cgl-1',
            filterKeys: {
              kind: 'forever',
              provisionType: 'vps',
              gate: 'L0',
              zeroTrap: true,
              cnAccess: true,
              noKeepalive: true,
              commercial: true,
            },
          }),
          makeCard({ id: 'cgl-2', filterKeys: { kind: 'trial' } }),
        ],
        freeKindChips: [],
        statusChips: [],
        totalCount: 2,
        fetchedAt: now - 90,
      },
      loading: false,
      error: null,
    },
    navData: {
      data: {
        treeGroups: [],
        allCards: [
          makeCard({ id: 'nav-1', favKey: 'site:a.com', filterKeys: { tags: ['ai'] }, searchText: 'alpha ai' }),
          makeCard({ id: 'nav-2', favKey: 'site:b.com', filterKeys: { tags: ['dev'] }, searchText: 'beta dev' }),
        ],
        topTagChips: [],
        totalSites: 2,
        fetchedAt: now - 100,
      },
      loading: false,
      error: null,
    },
    goMeta: {
      data: {
        boards: [],
        activeTotal: 100,
        fetchedAt: now - 110,
      },
      loading: false,
      error: null,
    },
    goBoard: {
      data: {
        slug: 'ai',
        category: 'ai',
        group: 'llm',
        page: 1,
        limit: 24,
        total: 1,
        hasMore: false,
        sort: 'clicks',
        querySignature: 'go-sig',
        cards: [makeCard({ id: 'go-1', searchText: 'go item' })],
        fetchedAt: now - 120,
      },
      loading: false,
      error: null,
    },
    trendingData: {
      data: {
        items: [
          {
            id: 't1',
            full_name: 'org/repo',
            description: 'desc',
            html_url: 'https://github.com/org/repo',
            topics: [],
            stars: 100,
            delta24h: 10,
            delta72h: 20,
            delta7d: 30,
            enteredAt: now,
            observedAt: now,
            searchText: 'org repo',
          },
        ],
        languageChips: [],
        totalCount: 1,
        fetchedAt: now - 130,
      },
      loading: false,
      error: null,
    },
    blogData: {
      data: {
        cards: [
          makeCard({
            id: 'blog:1',
            createdAt: '2026-12-04T01:00:00Z',
            filterKeys: { kind: 'originals', boards: ['news'], tags: ['ai'] },
          }),
          makeCard({
            id: 'blog:2',
            createdAt: '2026-12-04T02:00:00Z',
            filterKeys: { kind: 'guides', boards: ['guides'], tags: ['guide'] },
          }),
        ],
        categoryChips: [],
        tagChips: [],
        originalsCount: 1,
        guidesCount: 1,
        totalCount: 2,
        fetchedAt: now - 140,
        fromCache: false,
      },
      loading: false,
      error: null,
    },
    resetData: {
      data: {
        cards: [
          makeCard({ id: 'reset:1', filterKeys: { kind: 'teaser', category: 'codex', status: 'up' } }),
          makeCard({ id: 'reset:2', filterKeys: { kind: 'reset', category: 'claude', status: 'down' } }),
        ],
        sources: [],
        productChips: [],
        statusChips: [],
        kindCounts: { all: 2, teaser: 1, reset: 1, card: 0 },
        sourcesLive: 0,
        sourcesTotal: 0,
        generatedCst: '2026-12-04 00:00',
        totalCount: 2,
        fetchedAt: now - 150,
      },
      loading: false,
      error: null,
    },
    rankingsData: {
      data: {
        generatedDate: '2026-12-04',
        modelsCard: null,
        externalBoards: [{ id: 'b1', category: 'general', name: 'LMSYS', nameEn: 'LMSYS', provider: 'LMSYS', tag: 'Arena', tagEn: 'Arena', summary: 'Elo', summaryEn: 'Elo', url: 'https://lmarena.ai/' }],
        fetchedAt: now - 160,
      },
      loading: false,
      error: null,
    },
  };
}

describe('src/app pure selectors, types, dealsTabLoader & langReloadHelper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('handles app/types helpers: emptySlot, isSlotStale, createInitialUiTouchedFlags', () => {
    const empty = emptySlot<{ fetchedAt: number }>();
    expect(empty).toEqual({ data: null, loading: false, error: null });
    expect(isSlotStale(empty, 1000)).toBe(true);
    expect(isSlotStale({ data: null, loading: false, error: 'boom' }, 1000)).toBe(false);
    expect(isSlotStale({ data: { fetchedAt: Date.now() }, loading: false, error: null }, 60_000)).toBe(false);
    expect(isSlotStale({ data: { fetchedAt: Date.now() - 120_000 }, loading: false, error: null }, 60_000)).toBe(true);

    const flags = createInitialUiTouchedFlags();
    expect(flags.activeTab).toBe(false);
    expect(flags.subTabs.size).toBe(0);
  });

  it('computeCurrentPoolCards and computeActiveMeta cover every MainTabId and subTab', () => {
    const now = Date.now();
    const slots = makeSlots(now);
    const favs = [
      {
        item_key: 'site:a.com',
        item_type: 'site' as const,
        source_site: 'lalyvip.com',
        title: 'A',
        url: 'https://a.com',
        folder: 'Work',
        updated_at: '2026-12-04T00:00:00Z',
      },
      {
        item_key: 'site:extra.com',
        item_type: 'site' as const,
        source_site: 'lalyvip.com',
        title: 'Extra',
        url: 'https://extra.com',
        folder: 'ExtraFolder',
        updated_at: '2026-12-04T00:00:00Z',
      },
    ];
    const favKeys = new Set(['site:a.com', 'site:extra.com']);

    expect(computeCurrentPoolCards('deals', makeSubTabs({ deals: 'raw' }), slots, favs, favKeys, 'zh')[0].id).toBe('raw-1');
    expect(computeCurrentPoolCards('deals', makeSubTabs({ deals: 'games' }), slots, favs, favKeys, 'zh')[0].id).toBe('game-1');
    expect(computeCurrentPoolCards('deals', makeSubTabs({ deals: 'tools' }), slots, favs, favKeys, 'zh')[0].id).toBe('tool-1');
    expect(computeCurrentPoolCards('deals', makeSubTabs({ deals: 'must_grab' }), slots, favs, favKeys, 'zh')[0].id).toBe('mg-1');
    expect(computeCurrentPoolCards('deals', makeSubTabs({ deals: 'clues' }), slots, favs, favKeys, 'zh')[0].id).toBe('clue-1');

    expect(computeCurrentPoolCards('ai-cn', makeSubTabs({ 'ai-cn': 'activities' }), slots, favs, favKeys, 'zh')[0].id).toBe('aicn-act');
    expect(computeCurrentPoolCards('ai-cn', makeSubTabs({ 'ai-cn': 'pricing' }), slots, favs, favKeys, 'zh')[0].id).toBe('aicn-pri');
    expect(computeCurrentPoolCards('ai-cn', makeSubTabs({ 'ai-cn': 'benefits' }), slots, favs, favKeys, 'zh')[0].id).toBe('aicn-ben');
    expect(computeCurrentPoolCards('ai-global', makeSubTabs({ 'ai-global': 'activities' }), slots, favs, favKeys, 'en')[0].id).toBe('aigl-act');
    expect(computeCurrentPoolCards('ai-global', makeSubTabs({ 'ai-global': 'pricing' }), slots, favs, favKeys, 'en')[0].id).toBe('aigl-pri');
    expect(computeCurrentPoolCards('ai-global', makeSubTabs({ 'ai-global': 'benefits' }), slots, favs, favKeys, 'en')[0].id).toBe('aigl-ben');

    expect(computeCurrentPoolCards('cloud-cn', makeSubTabs(), slots, favs, favKeys, 'zh')[0].id).toBe('ccn-1');
    expect(computeCurrentPoolCards('cloud-global', makeSubTabs(), slots, favs, favKeys, 'zh')).toHaveLength(2);

    expect(computeCurrentPoolCards('nav', makeSubTabs({ nav: 'go' }), slots, favs, favKeys, 'zh')[0].id).toBe('go-1');
    const navFavs = computeCurrentPoolCards('nav', makeSubTabs({ nav: 'favs' }), slots, favs, favKeys, 'en');
    expect(navFavs.map((c) => c.id)).toEqual(['nav-1', 'nav:fav:site:extra.com']);
    expect(navFavs[0].filterKeys.category).toBe('Work');
    expect(computeCurrentPoolCards('nav', makeSubTabs({ nav: 'fuli' }), slots, favs, favKeys, 'zh')).toHaveLength(2);

    expect(computeCurrentPoolCards('trending', makeSubTabs(), slots, favs, favKeys, 'zh')).toHaveLength(1);
    expect(computeCurrentPoolCards('blog', makeSubTabs({ blog: 'originals' }), slots, favs, favKeys, 'zh')[0].id).toBe('blog:1');
    expect(computeCurrentPoolCards('blog', makeSubTabs({ blog: 'guides' }), slots, favs, favKeys, 'zh')[0].id).toBe('blog:2');
    expect(computeCurrentPoolCards('blog', makeSubTabs({ blog: 'all' }), slots, favs, favKeys, 'zh')).toHaveLength(2);
    expect(computeCurrentPoolCards('reset', makeSubTabs({ reset: 'teaser' }), slots, favs, favKeys, 'zh')[0].id).toBe('reset:1');
    expect(computeCurrentPoolCards('reset', makeSubTabs({ reset: 'all' }), slots, favs, favKeys, 'zh')).toHaveLength(2);
    expect(computeCurrentPoolCards('rankings', makeSubTabs(), slots, favs, favKeys, 'zh')).toHaveLength(1);

    for (const localTab of ['relays', 'ai-news', 'subscriptions', 'bookmarks', 'tab-stash', 'tab-freezer', 'ip-check', 'qr-shortlink', 'totp-calc', 'notes', 'saved', 'wooden-fish', 'weapon-forge', 'gold-mines', 'game-mall'] as MainTabId[]) {
      expect(computeCurrentPoolCards(localTab, makeSubTabs(), slots, favs, favKeys, 'zh')).toEqual([]);
    }

    expect(computeActiveMeta('bookmarks', makeSubTabs(), slots)).toEqual({ fetchedAt: null, loading: false, error: null });
    expect(computeActiveMeta('deals', makeSubTabs({ deals: 'ai_daily' }), slots)).toEqual({ fetchedAt: null, loading: false, error: null });
    expect(computeActiveMeta('nav', makeSubTabs({ nav: 'go' }), slots).fetchedAt).toBe(now - 120);
    expect(computeActiveMeta('deals', makeSubTabs({ deals: 'ai_hotspots' }), slots).fetchedAt).toBe(now - 40);
    expect(computeActiveMeta('reset', makeSubTabs(), slots).fetchedAt).toBe(now - 150);
    expect(computeActiveMeta('rankings', makeSubTabs(), slots).fetchedAt).toBe(now - 160);
    expect(computeActiveMeta('blog', makeSubTabs(), slots).fetchedAt).toBe(now - 140);
  });

  it('filterCardsForTab filters and sorts across deals, ai, cloud, nav, blog, and reset', () => {
    const slots = makeSlots();
    const baseInput = (overrides: Partial<CardFilterInput>): CardFilterInput => ({
      activeTab: 'deals',
      subTabs: makeSubTabs(),
      currentPoolCards: [],
      dealsPagedQuerySignature: 'other',
      dealsCluesQuerySig: 'sig-clues',
      rawPoolQuerySignature: 'other',
      rawPoolQuerySig: 'raw-sig',
      debouncedDealQuery: '',
      goBoardCards: slots.goBoard.data!.cards,
      quickFilter: '',
      dealCategory: 'all',
      dealSort: 'newest',
      aiBenefitKind: 'all',
      aiBoard: 'all',
      aiRecOnly: false,
      aiNoCardOnly: false,
      aiFreeOnly: false,
      cloudKind: 'all',
      cloudStatus: 'all',
      vpsCnRenewSame: false,
      vpsCnOldUserOk: false,
      cloudProvisionType: 'all',
      cloudGate: 'all',
      cloudZeroTrap: false,
      cloudCnAccess: false,
      cloudNoKeepalive: false,
      cloudCommercial: false,
      navTag: 'all',
      navFavFolder: 'all',
      blogCategory: 'all',
      blogTag: 'all',
      blogSort: 'newest',
      resetProduct: 'all',
      resetStatus: 'all',
      ...overrides,
    });

    // Server-paged deals short-circuit
    const serverRes = filterCardsForTab(
      baseInput({
        dealsPagedQuerySignature: 'sig-clues',
        currentPoolCards: [makeCard({ id: 'c1', searchText: 'claude' }), makeCard({ id: 'c2', searchText: 'other' })],
        quickFilter: 'claude',
      })
    );
    expect(serverRes.map((c) => c.id)).toEqual(['c1']);

    // Raw pool short-circuit
    expect(
      filterCardsForTab(
        baseInput({
          subTabs: makeSubTabs({ deals: 'raw' }),
          rawPoolQuerySignature: 'raw-sig',
          currentPoolCards: slots.rawPool.data!.cards,
        })
      )
    ).toHaveLength(1);

    // Go board empty query short-circuit
    expect(
      filterCardsForTab(baseInput({ activeTab: 'nav', subTabs: makeSubTabs({ nav: 'go' }) }))
    ).toHaveLength(1);

    // AI Global filtering
    expect(
      filterCardsForTab(
        baseInput({
          activeTab: 'ai-global',
          currentPoolCards: slots.aiGlobal.data!.benefits,
          aiBenefitKind: 'daily',
          aiNoCardOnly: true,
        })
      )
    ).toHaveLength(1);

    // Cloud CN filtering
    expect(
      filterCardsForTab(
        baseInput({
          activeTab: 'cloud-cn',
          currentPoolCards: slots.cloudCn.data!.cards,
          cloudKind: 'newuser',
          cloudStatus: 'active',
          vpsCnRenewSame: true,
          vpsCnOldUserOk: true,
        })
      )
    ).toHaveLength(1);

    // Cloud Global forever / trial filtering
    expect(
      filterCardsForTab(
        baseInput({
          activeTab: 'cloud-global',
          subTabs: makeSubTabs({ 'cloud-global': 'forever' }),
          currentPoolCards: slots.cloudGlobal.data!.cards,
          cloudProvisionType: 'vps',
          cloudGate: 'L0',
          cloudZeroTrap: true,
          cloudCnAccess: true,
          cloudNoKeepalive: true,
          cloudCommercial: true,
        })
      ).map((c) => c.id)
    ).toEqual(['cgl-1']);
    expect(
      filterCardsForTab(
        baseInput({
          activeTab: 'cloud-global',
          subTabs: makeSubTabs({ 'cloud-global': 'trial' }),
          currentPoolCards: slots.cloudGlobal.data!.cards,
        })
      ).map((c) => c.id)
    ).toEqual(['cgl-2']);

    // Nav favs & fuli tag filtering
    expect(
      filterCardsForTab(
        baseInput({
          activeTab: 'nav',
          subTabs: makeSubTabs({ nav: 'fuli' }),
          currentPoolCards: slots.navData.data!.allCards,
          navTag: 'ai',
          quickFilter: 'alpha',
        })
      ).map((c) => c.id)
    ).toEqual(['nav-1']);

    // Blog category/tag/sort
    expect(
      filterCardsForTab(
        baseInput({
          activeTab: 'blog',
          currentPoolCards: slots.blogData.data!.cards,
          blogCategory: 'guides',
          blogTag: 'guide',
        })
      ).map((c) => c.id)
    ).toEqual(['blog:2']);

    // Reset product/status
    expect(
      filterCardsForTab(
        baseInput({
          activeTab: 'reset',
          currentPoolCards: slots.resetData.data!.cards,
          resetProduct: 'codex',
          resetStatus: 'up',
        })
      ).map((c) => c.id)
    ).toEqual(['reset:1']);
  });

  it('loadDealsTab and reloadCachedTabsForLangHelper dispatch loaders across sub-tabs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ ok: true, data: { items: [], deals: [], total: 0 } }),
      }))
    );

    const loadSlot = vi.fn(async (_setter: unknown, fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch {
        // Ignore mocked payload mismatches inside adapters
      }
    });
    const slots = makeSlots(Date.now() - 999_999_999);
    const core = {
      ...slots,
      setDealsClues: vi.fn(),
      setDealsGames: vi.fn(),
      setDealsTools: vi.fn(),
      setDealsMustGrab: vi.fn(),
      setAiHotspots: vi.fn(),
      setRawPool: vi.fn(),
      setAiCn: vi.fn(),
      setAiGlobal: vi.fn(),
      setCloudCn: vi.fn(),
      setCloudGlobal: vi.fn(),
      setNavData: vi.fn(),
      setGoBoard: vi.fn(),
      setBlogData: vi.fn(),
      setResetData: vi.fn(),
      dealsCluesInFlightSigRef: { current: null },
      dealsGamesInFlightSigRef: { current: null },
      dealsToolsInFlightSigRef: { current: null },
      aiHotspotsInFlightSigRef: { current: null },
      rawPoolInFlightSigRef: { current: null },
      rawPoolAbortRef: { current: null },
      goBoardInFlightSigRef: { current: null },
      dealsCluesQuerySig: 'sig-clues',
      rawPoolQuerySig: 'raw-sig',
      aiHotspotsQuerySig: 'hot-sig',
      goBoardQuerySig: 'go-sig',
      debouncedDealQuery: '',
      debouncedRawQuery: '',
      effectiveGoSlug: 'ai',
      effectiveGoCategory: undefined,
      effectiveGoGroup: undefined,
      refreshRadarCounts: vi.fn(async () => {}),
      loadSlot,
    } as unknown as AppCoreLoaders;

    const filters = {
      dealCategory: 'all',
      dealQuickMode: 'all',
      dealsCluesPage: 1,
      dealsCluesPageSize: 20,
      rawPoolStage: '',
      rawPoolChannel: '',
      rawPoolHours: 0,
      rawPoolPage: 1,
      rawPoolPageSize: 50,
      rawPoolCursor: '',
      rawPoolLangOverride: null,
      aiHotspotsHours: 48,
      aiHotspotsIncludeDead: false,
      goSort: 'clicks',
    } as unknown as AppFiltersController;

    loadDealsTab('raw', true, 'zh', 'newest', filters, core);
    loadDealsTab('ai_hotspots', true, 'zh', 'newest', filters, core);
    loadDealsTab('ai_daily', false, 'zh', 'newest', filters, core);
    loadDealsTab('must_grab', true, 'zh', 'newest', filters, core);
    loadDealsTab('games', true, 'zh', 'newest', filters, core);
    loadDealsTab('tools', true, 'zh', 'newest', filters, core);
    loadDealsTab('clues', true, 'zh', 'newest', filters, core);

    expect(core.refreshRadarCounts).toHaveBeenCalledTimes(7);
    expect(loadSlot.mock.calls.length).toBeGreaterThanOrEqual(7);

    loadSlot.mockClear();
    reloadCachedTabsForLangHelper(
      'en',
      ['deals', 'ai-cn', 'ai-global', 'cloud-cn', 'cloud-global', 'nav', 'blog', 'reset'],
      'newest',
      filters,
      core
    );
    expect(loadSlot).toHaveBeenCalledTimes(14);
  });
});
