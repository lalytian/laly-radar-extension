import { fetchAllCatalogPages, type CatalogFacetOption } from './catalogPagination';
import { getCached, setCached } from '../lib/cache';
import { safeUrl } from '../lib/format';
import type { CardBadge, DetailBlock, Lang, RadarCard } from '../types/radar';
import {
  KIND_LABELS,
  buildAiBoards,
  buildBoardChips,
  buildVendorBoardsMap,
  collectBenefits,
  cut,
  isVendorHasFreeTier,
  parseAiDataJs,
  parseIsoDeadline,
  relatedInfo,
  slimAiVendor,
  type AiBoard,
  type AiDataset,
  type AiGuideResult,
  type AiMarket,
  type AiSubTab,
  type AiV4CachedBundle,
  type AiVendor,
  type BenefitKindFilter,
  type CollectedBenefit,
} from './aiGuide.rules';

export {
  collectBenefits,
  parseAiDataJs,
  relatedInfo,
  type AiBoard,
  type AiDataset,
  type AiGuideResult,
  type AiMarket,
  type AiSubTab,
  type AiVendor,
  type BenefitKindFilter,
  type CollectedBenefit,
};

function transformDataset(
  market: AiMarket,
  data: AiDataset,
  fetchedAt: number,
  lang: Lang
): AiGuideResult {
  const boardMap = buildVendorBoardsMap(data.boards, data.vendors);

  // 1. Benefits tab (collectBenefits)
  const rawBenefits = collectBenefits(data.vendors);
  const benefitCounts: Record<BenefitKindFilter, number> = {
    all: rawBenefits.length,
    daily: rawBenefits.filter((b) => b.daily).length,
    free: rawBenefits.filter((b) => b.kind === 'free').length,
    new: rawBenefits.filter((b) => b.kind === 'new').length,
    education: rawBenefits.filter((b) => b.kind === 'education').length,
  };

  const sourceTab = market === 'cn' ? 'ai-cn' : 'ai-global';
  const vendorBenefitSeq = new Map<number, number>();
  const benefits: RadarCard[] = rawBenefits.map((b, idx) => {
    const seq = vendorBenefitSeq.get(b.v.id) ?? 0;
    vendorBenefitSeq.set(b.v.id, seq + 1);
    const vBoards = boardMap.get(b.v.id) ?? [];
    const reqs = relatedInfo(b.v, 'q', b.match, b.desc);
    const locs = relatedInfo(b.v, 'w', b.match, b.desc);

    const badges: CardBadge[] = [{ text: KIND_LABELS[lang][b.kind], tone: 'accent' }];
    if (b.daily) badges.push({ text: lang === 'zh' ? '每日可领' : 'Daily', tone: 'blue' });
    if (b.v.no_card) badges.push({ text: lang === 'zh' ? '免绑卡' : 'No Card', tone: 'blue' });
    if (b.value && b.value !== '免费') badges.push({ text: b.value, tone: 'purple' });

    const detailBlocks: DetailBlock[] = [];
    if (reqs.length > 0) {
      detailBlocks.push({ label: lang === 'zh' ? '领取要求' : 'Requirements', text: reqs.join('；') });
    }
    if (locs.length > 0) {
      detailBlocks.push({ label: lang === 'zh' ? '使用位置' : 'Where to Use', text: locs.join('；') });
    }
    if (b.rights) {
      detailBlocks.push({ label: lang === 'zh' ? '权益明细' : 'Entitlements', text: b.rights });
    }
    if (b.v.s && b.v.s.length > 0) {
      detailBlocks.push({ label: lang === 'zh' ? '限制与注意' : 'Limits & Notes', text: b.v.s.join('；') });
    }

    const title = `${b.v.n} · ${b.name}`;
    return {
      id: `ai:${market}:benefit:${b.v.id}:${idx}`,
      claimKey: `ai:${market}:b:${b.v.id}:${seq}`,
      favKey: `deal:ai:${market}:b:${b.v.id}:${seq}`,
      claimSourceTab: sourceTab,
      title,
      vendor: b.v.n,
      badges,
      summary: b.desc,
      metaLine:
        [
          b.value ? `${lang === 'zh' ? '额度：' : 'Quota: '}${b.value}` : '',
          b.deadline ? `${lang === 'zh' ? '周期/截止：' : 'Cycle/Ends: '}${b.deadline}` : '',
        ]
          .filter(Boolean)
          .join(' · ') || undefined,
      detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
      url: safeUrl(b.v.u || (b.v.d ? `https://${b.v.d}` : '')),
      score: b.v.r,
      filterKeys: {
        kind: b.kind,
        daily: b.daily,
        boards: vBoards,
        rec: (b.v.r ?? 0) >= 1,
        noCard: Boolean(b.v.no_card),
        hasFree: isVendorHasFreeTier(b.v),
      },
      searchText: [b.v.n, b.v.d, b.name, b.desc, b.value, ...reqs, ...locs, ...vBoards]
        .filter(Boolean)
        .join(' ')
        .toLowerCase(),
    };
  });

  // 2. Activities tab (vendors[].a sorted by deadline, expired at bottom)
  interface RawActivityEntry {
    card: RadarCard;
    sortTs: number;
    expired: boolean;
  }
  const activityEntries: RawActivityEntry[] = [];
  data.vendors.forEach((v) => {
    const acts = Array.isArray(v.a) ? v.a : [];
    const vBoards = boardMap.get(v.id) ?? [];
    acts.forEach((a, idx) => {
      const [actName, timing, content] = [a[0] || '', a[1] || '', a[2] || ''];
      if (!actName && !content) return;
      const { iso, expired } = parseIsoDeadline(`${timing} ${content}`);
      const reqs = relatedInfo(v, 'q', actName, content);
      const locs = relatedInfo(v, 'w', actName, content);
      const badges: CardBadge[] = [
        expired
          ? { text: lang === 'zh' ? '已过期' : 'Expired', tone: 'muted' }
          : { text: lang === 'zh' ? '进行中' : 'Active', tone: 'accent' },
      ];
      if (timing) badges.push({ text: cut(timing, 22), tone: expired ? 'muted' : 'warn' });

      const detailBlocks: DetailBlock[] = [];
      if (reqs.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '领取要求' : 'Requirements', text: reqs.join('；') });
      }
      if (locs.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '使用位置' : 'Where to Use', text: locs.join('；') });
      }
      if (v.s && v.s.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '限制与注意' : 'Limits & Notes', text: v.s.join('；') });
      }

      const sortTs = iso ? Date.parse(iso) : Number.MAX_SAFE_INTEGER - 1;
      activityEntries.push({
        expired,
        sortTs: Number.isNaN(sortTs) ? Number.MAX_SAFE_INTEGER - 1 : sortTs,
        card: {
          id: `ai:${market}:act:${v.id}:${idx}`,
          claimKey: `ai:${market}:a:${v.id}:${idx}`,
          favKey: `deal:ai:${market}:a:${v.id}:${idx}`,
          claimSourceTab: sourceTab,
          title: `${v.n} · ${actName}`,
          vendor: v.n,
          badges,
          summary: content || timing,
          metaLine: timing || undefined,
          detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
          url: safeUrl(v.u || (v.d ? `https://${v.d}` : '')),
          expiresAt: iso,
          expired,
          score: v.r,
          filterKeys: {
            boards: vBoards,
            rec: (v.r ?? 0) >= 1,
            noCard: Boolean(v.no_card),
            hasFree: isVendorHasFreeTier(v),
          },
          searchText: [v.n, actName, timing, content, ...vBoards].filter(Boolean).join(' ').toLowerCase(),
        },
      });
    });
  });

  activityEntries.sort((a, b) => {
    if (a.expired !== b.expired) return a.expired ? 1 : -1;
    return a.sortTs - b.sortTs;
  });
  const activities = activityEntries.map((x) => x.card);

  // 3. Pricing tab (vendors[].p.rows)
  const pricing: RadarCard[] = data.vendors
    .filter((v) => Boolean(v.p && ((v.p.rows && v.p.rows.length > 0) || v.p.f || v.p.m)))
    .map((v) => {
      const vBoards = boardMap.get(v.id) ?? [];
      const rows = v.p?.rows ?? [];
      const badges: CardBadge[] = [];
      if (v.p?.f) badges.push({ text: lang === 'zh' ? '含免费档' : 'Free Tier', tone: 'accent' });
      if (rows.length > 0) {
        badges.push({
          text: lang === 'zh' ? `${rows.length} 个档位` : `${rows.length} Tiers`,
          tone: 'blue',
        });
      }

      const detailBlocks: DetailBlock[] = [];
      if (v.p?.f) {
        detailBlocks.push({ label: lang === 'zh' ? '免费档说明' : 'Free Tier', text: v.p.f });
      }
      if (v.p?.note) {
        detailBlocks.push({ label: lang === 'zh' ? '计价备注' : 'Pricing Note', text: v.p.note });
      }
      if (v.s && v.s.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '限制与注意' : 'Limits & Notes', text: v.s.join('；') });
      }

      return {
        id: `ai:${market}:price:${v.id}`,
        claimKey: `ai:${market}:p:${v.id}`,
        favKey: `deal:ai:${market}:p:${v.id}`,
        claimSourceTab: sourceTab,
        title: v.n,
        vendor: v.n,
        badges,
        summary: v.p?.m || v.p?.f || v.t || '',
        pricingTable:
          rows.length > 0
            ? {
                headers:
                  lang === 'zh'
                    ? ['档位', '常规价', '活动/首期', '说明']
                    : ['Plan', 'Price', 'Promo', 'Details'],
                rows: rows.map((r) => [r[0] || '—', r[1] || '—', r[2] || '—', r[3] || '—']),
              }
            : undefined,
        detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
        url: safeUrl(v.u || (v.d ? `https://${v.d}` : '')),
        score: v.r,
        filterKeys: {
          boards: vBoards,
          rec: (v.r ?? 0) >= 1,
          noCard: Boolean(v.no_card),
          hasFree: isVendorHasFreeTier(v),
        },
        searchText: [
          v.n,
          v.d,
          v.t,
          v.p?.f,
          v.p?.m,
          ...rows.flat(),
          ...vBoards,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      };
    });

  return {
    market,
    boards: data.boards,
    benefits,
    activities,
    pricing,
    benefitCounts,
    boardChips: {
      benefits: buildBoardChips(data.boards, benefits),
      activities: buildBoardChips(data.boards, activities),
      pricing: buildBoardChips(data.boards, pricing),
    },
    vendorCount: data.vendors.length,
    fetchedAt,
  };
}

async function fetchAiCatalogV2Raw(
  market: AiMarket,
  lang: Lang,
  forceRefresh?: boolean
): Promise<AiV4CachedBundle> {
  const endpoint =
    market === 'cn'
      ? 'https://lalyvip.com/deal/api/catalog/ai-cn'
      : 'https://lalyvip.com/deal/api/catalog/ai-global';
  const result = await fetchAllCatalogPages<AiVendor>(endpoint, {
    pageSize: 1000,
    maxPages: 15,
    fields: 'compact',
    lang,
    forceRefresh,
  });
  const rawBoards = Array.isArray(result.facets.boards)
    ? (result.facets.boards as CatalogFacetOption[]).map((b) => ({
        id: b.id,
        key: b.key,
        label: b.label,
        count: b.count,
      }))
    : [];
  return {
    total: result.total,
    rawBoards,
    vendors: result.items.map(slimAiVendor),
  };
}

export async function fetchAiGuide(
  market: AiMarket,
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<AiGuideResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const v4CacheKey = `cache:v4:ai:${market}:${lang}`;

  let dataset: AiDataset | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cachedV4 = await getCached<AiV4CachedBundle>(v4CacheKey);
    if (cachedV4 && !cachedV4.expired && Array.isArray(cachedV4.data?.vendors)) {
      const boards = buildAiBoards(cachedV4.data.rawBoards ?? [], lang);
      dataset = {
        meta: { source: 'portal-v2', total: cachedV4.data.total },
        boards,
        cats: boards.map((b) => b.n),
        vendors: cachedV4.data.vendors,
      };
      fetchedAt = cachedV4.fetchedAt;
    }
  }

  if (!dataset) {
    const bundle = await fetchAiCatalogV2Raw(market, lang, opts.forceRefresh);
    fetchedAt = await setCached(v4CacheKey, bundle);
    const boards = buildAiBoards(bundle.rawBoards, lang);
    dataset = {
      meta: { source: 'portal-v2', total: bundle.total },
      boards,
      cats: boards.map((b) => b.n),
      vendors: bundle.vendors,
    };
  }

  return transformDataset(market, dataset, fetchedAt, lang);
}
