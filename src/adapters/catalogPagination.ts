export interface CatalogFacetOption {
  id?: number;
  key: string;
  label: string;
  count: number;
}

export interface PaginatedCatalogResult<T> {
  items: T[];
  total: number;
  facets: Record<string, unknown>;
  categories: CatalogFacetOption[];
}

interface CatalogEnvelope<T> {
  ok?: boolean;
  data?: {
    items?: T[];
    categories?: CatalogFacetOption[];
  };
  items?: T[];
  categories?: CatalogFacetOption[];
  facets?: Record<string, unknown>;
  total?: number;
  total_pages?: number;
  meta?: {
    total?: number;
    page?: number;
    page_size?: number;
    total_pages?: number;
    facets?: Record<string, unknown>;
  };
}

function buildPageUrl(
  baseUrl: string,
  page: number,
  pageSize: number,
  opts: { fields?: 'compact'; lang?: 'zh' | 'en' } = {}
): string {
  const sep = baseUrl.includes('?') ? '&' : '?';
  const extras = [
    `page=${page}`,
    `page_size=${pageSize}`,
    ...(opts.fields ? [`fields=${opts.fields}`] : []),
    ...(opts.lang ? [`lang=${opts.lang}`] : []),
  ];
  return `${baseUrl}${sep}${extras.join('&')}`;
}

function unwrapCatalogPayload<T>(json: CatalogEnvelope<T>): {
  items: T[];
  total: number;
  totalPages: number;
  facets: Record<string, unknown>;
  categories: CatalogFacetOption[];
} {
  const container = json?.data && typeof json.data === 'object' ? json.data : json;
  const items = Array.isArray(container.items) ? container.items : null;
  if (!items) {
    throw new Error('Catalog API payload missing data.items');
  }
  const facets =
    (json?.meta?.facets as Record<string, unknown> | undefined) ??
    (json?.facets as Record<string, unknown> | undefined) ??
    {};
  const totalPages = Math.max(
    1,
    Number(json?.meta?.total_pages ?? json?.total_pages ?? 1) || 1
  );
  const total = Number(json?.meta?.total ?? json?.total ?? items.length) || items.length;
  const categories = Array.isArray(container.categories) ? container.categories : [];
  return { items, total, totalPages, facets, categories };
}

async function fetchJsonPage<T>(
  url: string,
  forceRefresh?: boolean,
  timeoutMs = 15000
): Promise<CatalogEnvelope<T>> {
  const res = await fetch(url, {
    credentials: 'omit',
    signal: AbortSignal.timeout(timeoutMs),
    ...(forceRefresh ? { cache: 'no-store' as const } : {}),
  });
  if (!res.ok) {
    throw new Error(`Catalog API returned ${res.status}`);
  }
  const ct = res.headers?.get?.('content-type') ?? '';
  if (ct.includes('text/html')) {
    throw new Error('Catalog API returned unexpected text/html response');
  }
  const json = (await res.json()) as CatalogEnvelope<T>;
  unwrapCatalogPayload(json);
  return json;
}

/**
 * Fetch all pages of a Portal v2 paginated catalog endpoint (page_size capped at 1000).
 */
export async function fetchAllCatalogPages<T>(
  baseUrl: string,
  opts: {
    pageSize?: number;
    maxPages?: number;
    forceRefresh?: boolean;
    fields?: 'compact';
    lang?: 'zh' | 'en';
  } = {}
): Promise<PaginatedCatalogResult<T>> {
  const pageSize = Math.min(1000, Math.max(10, opts.pageSize ?? 1000));
  const maxPages = Math.max(1, opts.maxPages ?? 20);
  const queryOpts = { fields: opts.fields, lang: opts.lang };

  const firstEnvelope = await fetchJsonPage<T>(
    buildPageUrl(baseUrl, 1, pageSize, queryOpts),
    opts.forceRefresh
  );
  const first = unwrapCatalogPayload(firstEnvelope);
  const totalPages = Math.min(maxPages, first.totalPages);

  let allItems = [...first.items];
  if (totalPages > 1) {
    const restPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
    const restPayloads = await Promise.all(
      restPages.map((page) =>
        fetchJsonPage<T>(buildPageUrl(baseUrl, page, pageSize, queryOpts), opts.forceRefresh)
      )
    );
    for (const payload of restPayloads) {
      const parsed = unwrapCatalogPayload(payload);
      if (parsed.items.length > 0) {
        allItems = allItems.concat(parsed.items);
      }
    }
  }

  return {
    items: allItems,
    total: first.total || allItems.length,
    facets: first.facets,
    categories: first.categories,
  };
}
