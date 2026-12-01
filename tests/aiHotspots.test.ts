import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_HOTSPOTS_PLUGIN_URL,
  clearAiHotspotsMemCache,
  fetchAiHotspotDetail,
  fetchAiHotspots,
  getAiHotspotStatusMeta,
} from '../src/adapters/aiHotspots';
import { resetDealsBackoffForTest } from '../src/adapters/deals';
import { AiHotspotsView } from '../src/components/AiHotspotsView';
import { storageRemove } from '../src/lib/cache';

async function clearHotspotStorageKeys(): Promise<void> {
  if (typeof localStorage !== 'undefined') {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith('cache:v1:ai_hotspots:')) {
        keys.push(k);
      }
    }
    for (const k of keys) {
      localStorage.removeItem(k);
    }
  }
  await storageRemove('cache:v1:ai_hotspots:48:30:live:all');
  await storageRemove('cache:v1:ai_hotspots:48:30:dead:all');
  await storageRemove('cache:v1:ai_hotspots:72:12:live:Gemini');
}

describe('AI Hotspots Radar adapter & view', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    clearAiHotspotsMemCache();
    await resetDealsBackoffForTest();
    await clearHotspotStorageKeys();
  });

  it('maps status labels & semantic tones cleanly in zh and en', () => {
    expect(getAiHotspotStatusMeta('active_claim', '可上车', 'zh')).toEqual({
      label: '可上车',
      tone: 'accent',
    });
    expect(getAiHotspotStatusMeta('quota_reset', '额度重置', 'en')).toEqual({
      label: 'Quota Reset',
      tone: 'blue',
    });
    expect(getAiHotspotStatusMeta('nerf_warning', '缩水预警', 'zh')).toEqual({
      label: '缩水预警',
      tone: 'warn',
    });
    expect(getAiHotspotStatusMeta('shrinking', '缩水预警', 'en')).toEqual({
      label: 'Nerf Alert',
      tone: 'warn',
    });
    expect(getAiHotspotStatusMeta('expired_risk', '已黄风险', 'en')).toEqual({
      label: 'Expired Risk',
      tone: 'red',
    });
  });

  it('fetches plugin hotspots, sends If-None-Match on refresh, and reuses cache on HTTP 304', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ etag: 'W/"aihot-v1"' }),
        json: async () => ({
          ok: true,
          schema_version: '1.0',
          updated_at: '2026-12-01T11:37:00Z',
          etag: 'W/"aihot-v1"',
          badge_count: 1,
          total: 1,
          limit: 30,
          include_dead: false,
          items: [
            {
              id: 60,
              key: 'aihot:zhipu_glm:free_claim:0cb5f67d',
              entity: '智谱 GLM',
              bucket: 'free_claim',
              status: 'active_claim',
              status_label: '可上车',
              score: 46.1,
              headline: '智谱 GLM 7 天 AI 编程体验卡集中放送，支持 GLM-5.4',
              claim_guide: '登录 BigModel 激活体验卡',
              verdict: '门槛低但名额有限',
              platforms: 2,
              platform_counts: { 'linux.do': 4, 't.me': 2 },
              mentions: 6,
              recent_2h: 1,
              primary_url: 'https://linux.do/t/topic/3277963',
              samples: [
                {
                  signal_id: 549370,
                  platform: 'linux.do',
                  tier: 'T1',
                  title: '5张 7天GLM体验卡，自取',
                  url: 'javascript:alert(1)',
                  created_at: '2026-12-01T02:56:34Z',
                },
              ],
              last_signal_at: '2026-12-01T05:56:40Z',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 304,
        headers: new Headers({ etag: 'W/"aihot-v1"' }),
        json: async () => ({}),
      });
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchAiHotspots({ forceRefresh: true });
    expect(first.from304).toBe(false);
    expect(first.etag).toBe('W/"aihot-v1"');
    expect(first.badgeCount).toBe(1);
    expect(first.items).toHaveLength(1);
    expect(first.items[0].samples[0].url).toBe(''); // Unsafe javascript: URL stripped
    expect(first.items[0].searchText).toContain('bigmodel');

    const second = await fetchAiHotspots({ forceRefresh: true });
    expect(second.from304).toBe(true);
    expect(second.items[0].headline).toContain('GLM-5.4');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondOpts = fetchMock.mock.calls[1][1] as RequestInit;
    expect((secondOpts.headers as Record<string, string>)['If-None-Match']).toBe('W/"aihot-v1"');
  });

  it('forwards include_dead=1, hours, limit, and entity query params, and enforces 429 backoff', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ etag: 'W/"aihot-q"' }),
        json: async () => ({ ok: true, items: [], total: 0, badge_count: 0 }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: new Headers({ 'Retry-After': '5' }),
        json: async () => ({}),
      });
    vi.stubGlobal('fetch', fetchMock);

    await fetchAiHotspots({
      limit: 12,
      hours: 72,
      entity: 'Gemini',
      includeDead: true,
      forceRefresh: true,
    });
    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain(AI_HOTSPOTS_PLUGIN_URL);
    expect(calledUrl).toContain('limit=12');
    expect(calledUrl).toContain('hours=72');
    expect(calledUrl).toContain('include_dead=1');
    expect(calledUrl).toContain('entity=Gemini');

    await expect(
      fetchAiHotspots({ limit: 30, hours: 48, includeDead: true, forceRefresh: true })
    ).rejects.toThrow(/429/);
    await expect(
      fetchAiHotspots({ limit: 30, hours: 48, includeDead: true, forceRefresh: true })
    ).rejects.toThrow(/重试|retry/i);
  });

  it('fetches and caches cluster detail timeline with normalized members', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        ok: true,
        item: {
          id: 60,
          cluster_key: 'aihot:zhipu_glm:free_claim:0cb5f67d',
          entity_name: '智谱 GLM',
          live_status: 'active_claim',
          hot_score: 45.7,
          headline_zh: '智谱 GLM 7 天体验卡',
          how_to_claim_zh: '激活即可',
          community_verdict_zh: '真实可上车',
          distinct_platforms: 2,
          platform_counts: { 'linux.do': 2 },
          mention_count: 2,
          recent_2h_count: 1,
          expired_votes: 2,
          members: [
            {
              signal_id: 1,
              platform: 'linux.do',
              tier: 'T1',
              title: 'GLM 体验卡帖子',
              url: 'https://linux.do/t/topic/3277963',
              created_at: '2026-12-01T02:56:34Z',
            },
          ],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const detail = await fetchAiHotspotDetail(60);
    expect(detail.expiredVotes).toBe(2);
    expect(detail.members).toHaveLength(1);
    expect(detail.members[0].url).toBe('https://linux.do/t/topic/3277963');

    const cached = await fetchAiHotspotDetail(60);
    expect(cached).toEqual(detail);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('renders AiHotspotsView cleanly as collapsible cards when collapsed and expanded', () => {
    const sampleItem = {
      id: 60,
      key: 'aihot:zhipu_glm:free_claim:0cb5f67d',
      entity: 'Codex / ChatGPT / OpenAI Ultra Long Vendor',
      bucket: 'free_claim',
      status: 'quota_reset',
      statusLabel: '额度重置',
      score: 45.7,
      headline: 'GLM-5.4 体验卡',
      claimGuide: '登录领取 7 天体验卡',
      verdict: '社区实测可领',
      platforms: 3,
      platform_counts: { 'linux.do': 4, 't.me': 2 } as unknown as Record<string, number>,
      platformCounts: { 'linux.do': 4, 't.me': 2 },
      mentions: 7,
      recent2h: 2,
      primaryUrl: 'https://linux.do/t/topic/3277963',
      samples: [
        {
          signal_id: 549370,
          platform: 'linux.do',
          tier: 'T1',
          title: '5张体验卡自取',
          url: 'https://linux.do/t/topic/3277963',
        },
      ],
      searchText: 'codex glm',
    } as never;

    const collapsedHtml = renderToStaticMarkup(
      React.createElement(AiHotspotsView, {
        lang: 'zh',
        items: [sampleItem],
        totalItems: 1,
        badgeCount: 1,
        from304: true,
        includeDead: true,
        onToggleIncludeDead: () => {},
      })
    );

    expect(collapsedHtml).toContain('304 省流');
    expect(collapsedHtml).toContain('含已失效');
    expect(collapsedHtml).toContain('复制 API');
    expect(collapsedHtml).toContain('rounded-xl border p-2.5');
    expect(collapsedHtml).toContain('aria-expanded="false"');
    expect(collapsedHtml).toContain('额度重置');
    expect(collapsedHtml).toContain('min-w-0 truncate');
    expect(collapsedHtml).toContain('GLM-5.4 体验卡');
    expect(collapsedHtml).not.toContain('怎么薅');

    const expandedHtml = renderToStaticMarkup(
      React.createElement(AiHotspotsView, {
        lang: 'zh',
        items: [sampleItem],
        totalItems: 1,
        badgeCount: 1,
        from304: false,
        includeDead: false,
        onToggleIncludeDead: () => {},
        initialExpandedIds: [60],
      })
    );

    expect(expandedHtml).toContain('aria-expanded="true"');
    expect(expandedHtml).toContain('怎么薅');
    expect(expandedHtml).toContain('社区风评');
    expect(expandedHtml).toContain('linux.do');
    expect(expandedHtml).toContain('溯源时间线 (7)');
  });
});
