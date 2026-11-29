import type { PaginationMeta } from '../types/radar';

export const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

export function isPageSizeOption(val: number): val is PageSizeOption {
  return val === 20 || val === 50 || val === 100;
}

export interface NormalizePaginationInput {
  pagination?: Partial<PaginationMeta> | null;
  page?: number;
  page_size?: number;
  total?: number;
  total_pages?: number;
  limit?: number;
  offset?: number | null;
  has_prev?: boolean;
  has_more?: boolean;
  next_cursor?: string | null;
  requestedPage?: number;
  requestedPageSize?: number;
  itemCount: number;
  usedCursor?: boolean;
  maxOffsetLimit?: number;
}

export function normalizePaginationMeta(input: NormalizePaginationInput): PaginationMeta {
  const p = input.pagination ?? undefined;
  const pageSize = Math.max(
    1,
    Math.floor(p?.page_size ?? input.page_size ?? input.limit ?? input.requestedPageSize ?? 50)
  );
  const total = Math.max(0, Math.floor(p?.total ?? input.total ?? input.itemCount));
  const totalPages =
    typeof p?.total_pages === 'number'
      ? Math.max(0, Math.floor(p.total_pages))
      : typeof input.total_pages === 'number'
        ? Math.max(0, Math.floor(input.total_pages))
        : total === 0
          ? 0
          : Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(
    1,
    Math.floor(p?.page ?? input.page ?? input.requestedPage ?? 1)
  );
  const mode: 'offset' | 'cursor' =
    p?.mode ?? (input.usedCursor ? 'cursor' : 'offset');
  const nextCursor =
    p?.next_cursor !== undefined ? (p.next_cursor ?? null) : (input.next_cursor ?? null);
  const offset =
    p?.offset !== undefined
      ? p.offset
      : mode === 'cursor'
        ? null
        : typeof input.offset === 'number'
          ? input.offset
          : Math.max(0, (page - 1) * pageSize);
  const hasPrev = Boolean(p?.has_prev ?? input.has_prev ?? page > 1);
  const hasMore = Boolean(
    p?.has_more ??
      p?.has_next ??
      input.has_more ??
      (totalPages > 0 ? page < totalPages : false)
  );

  let maxJumpPage: number | null =
    p?.max_jump_page !== undefined ? (p.max_jump_page ?? null) : null;
  if (
    maxJumpPage === null &&
    typeof input.maxOffsetLimit === 'number' &&
    input.maxOffsetLimit > 0 &&
    totalPages > 0
  ) {
    maxJumpPage = Math.min(totalPages, Math.floor(input.maxOffsetLimit / pageSize) + 1);
  }

  return {
    page,
    page_size: pageSize,
    total,
    total_pages: totalPages,
    offset,
    has_prev: hasPrev,
    has_more: hasMore,
    has_next: hasMore,
    next_cursor: nextCursor,
    max_jump_page: maxJumpPage,
    mode,
  };
}

export function buildPageItems(
  currentPage: number,
  maxSelectablePage: number
): Array<number | 'ellipsis'> {
  if (maxSelectablePage <= 0) return [];
  if (maxSelectablePage === 1) return [1];
  if (maxSelectablePage <= 7) {
    return Array.from({ length: maxSelectablePage }, (_, idx) => idx + 1);
  }

  const clamped = Math.min(maxSelectablePage, Math.max(1, Math.floor(currentPage)));
  const candidates = new Set<number>([1, maxSelectablePage, clamped]);
  candidates.add(Math.max(1, clamped - 1));
  candidates.add(Math.min(maxSelectablePage, clamped + 1));
  if (clamped <= 2) candidates.add(3);
  if (clamped >= maxSelectablePage - 1) candidates.add(maxSelectablePage - 2);

  const sorted = Array.from(candidates).sort((a, b) => a - b);
  const result: Array<number | 'ellipsis'> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const val = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      if (val - prev === 2) {
        result.push(prev + 1);
      } else if (val - prev > 2) {
        result.push('ellipsis');
      }
    }
    result.push(val);
  }
  return result;
}
