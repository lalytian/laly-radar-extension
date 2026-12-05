import { fetchAllCatalogPages, type CatalogFacetOption } from './catalogPagination';
import { getCached, setCached } from '../lib/cache';
import { translateCloudFreeKind, translateCloudStatus } from '../lib/i18n';
import type { BadgeTone, FilterChip, Lang, RadarCard } from '../types/radar';
import {
  FALLBACK_KIND_LABELS,
  FALLBACK_STATUS_LABELS,
  FREE_KIND_ORDER,
  GATE_LABELS,
  GATE_ORDER,
  PROVISION_TYPE_LABELS,
  STATUS_ORDER,
  VPS_CN_CAT_LABELS,
  VPS_CN_CAT_ORDER,
  mapTone,
  normalizeProviderCard,
  normalizeVpsCnCard,
  parseCloudDataJs,
  type CloudGlobalCachedBundle,
  type CloudProviderRaw,
  type CloudRawBundle,
  type CloudResult,
  type CloudSchema,
  type CloudScope,
  type VpsCnCachedBundle,
  type VpsCnRaw,
} from './cloudProviders.parsers';

export {
  parseCloudDataJs,
  type CloudProviderRaw,
  type CloudRawBundle,
  type CloudResult,
  type CloudSchema,
  type CloudScope,
  type VpsCnRaw,
};

const VPS_CN_KEPT_KEYS: ReadonlyArray<keyof VpsCnRaw> = [
  'id',
  'key',
  'vendor',
  'product',
  'title',
  'category',
  'category_name',
  'vendor_group',
  'first_year',
  'annual_label',
  'price',
  'renew',
  'renew_same',
  'old_user_ok',
  'cond',
  'desc',
  'badge',
  'note',
  'term',
  'type',
  'type_name',
  'ident',
  'stars',
  'status',
  'link',
  'site',
  'region',
];

const CLOUD_PROVIDER_KEPT_KEYS: ReadonlyArray<keyof CloudProviderRaw> = [
  'id',
  'vendor',
  'product',
  'site',
  'spec',
  'type',
  'type_label',
  'gates',
  'gate',
  'gate_level',
  'offer',
  'offer_en',
  'limits',
  'caps',
  'region',
  'status',
  'verify',
  'updated',
  'country',
  'cn_access',
  'cn_access_tier',
  'free_kind',
  'duration',
  'keepalive',
  'no_keepalive',
  'sleep',
  'zero_trap',
  'price_usd',
  'commercial',
  'note',
  'note_en',
  'best_for',
  'best_for_en',
  'u',
];

function slimRecordByKeys<T extends object>(item: T, keys: ReadonlyArray<keyof T>): T {
  const out = {} as T;
  for (const key of keys) {
    if (item[key] !== undefined) {
      out[key] = item[key];
    }
  }
  return out;
}

async function fetchVpsCnV2(
  lang: Lang,
  forceRefresh?: boolean
): Promise<{ cards: RadarCard[]; fetchedAt: number }> {
  const cacheKey = `cache:v4:vps-cn:${lang}`;
  let bundle: VpsCnCachedBundle | null = null;
  let fetchedAt = Date.now();

  if (!forceRefresh) {
    const cached = await getCached<VpsCnCachedBundle>(cacheKey);
    if (cached && !cached.expired) {
      bundle = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!bundle) {
    const allRes = await fetchAllCatalogPages<VpsCnRaw>(
      'https://lalyvip.com/deal/api/catalog/vps-cn',
      {
        pageSize: 1000,
        maxPages: 15,
        fields: 'compact',
        lang,
        forceRefresh,
      }
    );

    bundle = {
      items: allRes.items.map((item) => slimRecordByKeys(item, VPS_CN_KEPT_KEYS)),
      renewSameIds: [],
      oldUserOkIds: [],
    };
    fetchedAt = await setCached(cacheKey, bundle);
  }

  const renewSet = new Set(bundle.renewSameIds);
  const oldSet = new Set(bundle.oldUserOkIds);
  return {
    cards: bundle.items.map((item) => normalizeVpsCnCard(item, lang, renewSet, oldSet)),
    fetchedAt,
  };
}

async function fetchCloudGlobalV2(
  lang: Lang,
  forceRefresh?: boolean
): Promise<{ cards: RadarCard[]; facets: Record<string, unknown>; fetchedAt: number }> {
  const cacheKey = `cache:v4:cloud-global:${lang}`;
  let bundle: CloudGlobalCachedBundle | null = null;
  let fetchedAt = Date.now();

  if (!forceRefresh) {
    const cached = await getCached<CloudGlobalCachedBundle>(cacheKey);
    if (cached && !cached.expired) {
      bundle = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!bundle) {
    const res = await fetchAllCatalogPages<CloudProviderRaw>(
      'https://lalyvip.com/deal/api/catalog/cloud-global',
      {
        pageSize: 1000,
        maxPages: 15,
        fields: 'compact',
        lang,
        forceRefresh,
      }
    );
    bundle = {
      items: res.items.map((item) => slimRecordByKeys(item, CLOUD_PROVIDER_KEPT_KEYS)),
      facets: res.facets,
    };
    fetchedAt = await setCached(cacheKey, bundle);
  }

  return {
    cards: bundle.items.map((p) => normalizeProviderCard(p, {}, lang, 'global')),
    facets: bundle.facets,
    fetchedAt,
  };
}

function buildCloudChipsAndResult(
  scope: CloudScope,
  cards: RadarCard[],
  lang: Lang,
  fetchedAt: number,
  schema: CloudSchema = {},
  facets: Record<string, unknown> = {}
): CloudResult {
  const kindCounts: Record<string, number> = {};
  const statusCounts: Record<string, number> = {};
  const typeCounts: Record<string, number> = {};
  const gateCounts: Record<string, number> = {};

  cards.forEach((c) => {
    const k = c.filterKeys.kind || 'other';
    const s = c.filterKeys.status || 'ok';
    kindCounts[k] = (kindCounts[k] ?? 0) + 1;
    statusCounts[s] = (statusCounts[s] ?? 0) + 1;
    if (c.filterKeys.provisionType) {
      const pt = c.filterKeys.provisionType;
      typeCounts[pt] = (typeCounts[pt] ?? 0) + 1;
    }
    if (c.filterKeys.gate) {
      const g = c.filterKeys.gate;
      gateCounts[g] = (gateCounts[g] ?? 0) + 1;
    }
  });

  const kindSchema = schema.dims?.free_kind?.items ?? {};
  const statusSchema = schema.dims?.status?.items ?? {};

  const orderList = scope === 'cn' ? VPS_CN_CAT_ORDER : FREE_KIND_ORDER;
  const freeKindChips: FilterChip[] = Object.keys(kindCounts)
    .sort((a, b) => {
      const ia = orderList.indexOf(a);
      const ib = orderList.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((key) => {
      if (scope === 'cn' && VPS_CN_CAT_LABELS[lang][key]) {
        return {
          key,
          label: VPS_CN_CAT_LABELS[lang][key],
          count: kindCounts[key],
          tone: 'accent' as BadgeTone,
        };
      }
      const zhLabel =
        key === 'paid'
          ? '对照'
          : kindSchema[key]?.short || kindSchema[key]?.label || FALLBACK_KIND_LABELS[key] || key;
      return {
        key,
        label: translateCloudFreeKind(key, zhLabel, lang),
        count: kindCounts[key],
        tone: mapTone(kindSchema[key]?.tone, key),
      };
    });

  const statusChips: FilterChip[] = Object.keys(statusCounts)
    .sort((a, b) => {
      const ia = STATUS_ORDER.indexOf(a);
      const ib = STATUS_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map((key) => {
      const zhLabel =
        statusSchema[key]?.short || statusSchema[key]?.label || FALLBACK_STATUS_LABELS[key] || key;
      return {
        key,
        label: translateCloudStatus(key, zhLabel, lang),
        count: statusCounts[key],
        tone: mapTone(statusSchema[key]?.tone),
      };
    });

  let typeChips: FilterChip[] | undefined;
  const facetTypes = Array.isArray(facets.types) ? (facets.types as CatalogFacetOption[]) : [];
  if (scope === 'global') {
    if (facetTypes.length > 0) {
      typeChips = facetTypes.map((ft) => ({
        key: ft.key,
        label: PROVISION_TYPE_LABELS[lang][ft.key] || ft.label || ft.key,
        count: typeCounts[ft.key] ?? ft.count,
      }));
    } else if (Object.keys(typeCounts).length > 0) {
      typeChips = Object.keys(typeCounts)
        .sort((a, b) => typeCounts[b] - typeCounts[a])
        .map((key) => ({
          key,
          label: PROVISION_TYPE_LABELS[lang][key] || key,
          count: typeCounts[key],
        }));
    }
  }

  const gateChips: FilterChip[] | undefined =
    scope === 'global' && Object.keys(gateCounts).length > 0
      ? GATE_ORDER.filter((g) => (gateCounts[g] ?? 0) > 0).map((g) => ({
          key: g,
          label: GATE_LABELS[lang][g] || g,
          count: gateCounts[g],
        }))
      : undefined;

  const foreverTotal = (kindCounts.forever ?? 0) + (kindCounts.allowance ?? 0);
  const trialTotal = (kindCounts.trial ?? 0) + (kindCounts.credit ?? 0);

  return {
    scope,
    cards,
    freeKindChips,
    statusChips,
    typeChips,
    gateChips,
    kindTotals: {
      forever: foreverTotal,
      trial: trialTotal,
      all: cards.length,
    },
    totalCount: cards.length,
    fetchedAt,
  };
}

export async function fetchCloudProviders(
  scope: CloudScope,
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<CloudResult> {
  const lang: Lang = opts.lang ?? 'zh';

  if (scope === 'cn') {
    const { cards, fetchedAt } = await fetchVpsCnV2(lang, opts.forceRefresh);
    return buildCloudChipsAndResult('cn', cards, lang, fetchedAt);
  }
  const { cards, facets, fetchedAt } = await fetchCloudGlobalV2(lang, opts.forceRefresh);
  return buildCloudChipsAndResult('global', cards, lang, fetchedAt, {}, facets);
}
