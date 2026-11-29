import React, { useEffect, useState } from 'react';
import { t } from '../lib/i18n';
import {
  buildPageItems,
  PAGE_SIZE_OPTIONS,
  type PageSizeOption,
} from '../lib/pagination';
import type { Lang, PaginationMeta } from '../types/radar';

interface PaginationBarProps {
  lang: Lang;
  pagination: PaginationMeta;
  loading?: boolean;
  itemCount: number;
  onPageChange: (page: number) => void;
  onNextCursor?: () => void;
  onPrevCursor?: () => void;
  onPageSizeChange: (pageSize: PageSizeOption) => void;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  lang,
  pagination,
  loading = false,
  itemCount,
  onPageChange,
  onNextCursor,
  onPrevCursor,
  onPageSizeChange,
}) => {
  const { page, page_size: pageSize, total, total_pages: totalPages, has_prev: hasPrev, has_more: hasMore } =
    pagination;
  const maxJumpPage =
    typeof pagination.max_jump_page === 'number' && pagination.max_jump_page > 0
      ? Math.min(totalPages || pagination.max_jump_page, pagination.max_jump_page)
      : totalPages;
  const maxSelectablePage = Math.max(0, maxJumpPage);
  const [jumpInput, setJumpInput] = useState(String(page));

  useEffect(() => {
    setJumpInput(String(page));
  }, [page]);

  if (total === 0 && itemCount === 0) return null;

  const start = itemCount > 0 ? (page - 1) * pageSize + 1 : 0;
  const end = itemCount > 0 ? start + itemCount - 1 : 0;
  const pageItems = buildPageItems(Math.min(page, maxSelectablePage), maxSelectablePage);
  const isBeyondJumpLimit = Boolean(
    pagination.max_jump_page && page > pagination.max_jump_page
  );

  const handlePrev = () => {
    if (loading || !hasPrev) return;
    if (pagination.mode === 'cursor' && onPrevCursor) {
      onPrevCursor();
    } else if (page > 1) {
      onPageChange(page - 1);
    }
  };

  const handleNext = () => {
    if (loading || !hasMore) return;
    if (
      pagination.max_jump_page &&
      page >= pagination.max_jump_page &&
      onNextCursor
    ) {
      onNextCursor();
    } else {
      onPageChange(page + 1);
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || maxSelectablePage <= 0) return;
    const parsed = Number.parseInt(jumpInput.trim(), 10);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(maxSelectablePage, Math.max(1, parsed));
    setJumpInput(String(clamped));
    if (clamped !== page || pagination.mode === 'cursor') {
      onPageChange(clamped);
    }
  };

  const navBtnClass =
    'rounded border px-1.5 py-0.5 text-[11px] font-medium tabular-nums cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors';

  return (
    <div
      data-testid="pagination-bar"
      className="mt-2 rounded-xl border px-2.5 py-2 space-y-1.5 text-[11px]"
      style={{
        background: 'var(--paper)',
        borderColor: 'var(--line)',
        color: 'var(--ink)',
      }}
    >
      {/* Row 1: range summary + per-page selector */}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate tabular-nums" style={{ color: 'var(--muted)' }}>
          {start > 0
            ? `${start.toLocaleString()}–${end.toLocaleString()} / ${total.toLocaleString()} ${t(lang, 'pageSummaryItems')} · ${page}/${Math.max(1, totalPages)} ${t(lang, 'pageUnit')}`
            : `0 / ${total.toLocaleString()} ${t(lang, 'pageSummaryItems')}`}
        </span>
        <label className="flex shrink-0 items-center gap-1 text-[10.5px]" style={{ color: 'var(--muted)' }}>
          <span>{t(lang, 'pagePerPage')}</span>
          <select
            data-testid="pagination-page-size"
            aria-label={t(lang, 'pagePerPage')}
            disabled={loading}
            value={PAGE_SIZE_OPTIONS.includes(pageSize as PageSizeOption) ? pageSize : 50}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as PageSizeOption)}
            className="rounded border px-1 py-0.5 text-[10.5px] font-medium tabular-nums cursor-pointer"
            style={{
              background: 'var(--soft)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Row 2: page number navigation */}
      <div className="flex flex-wrap items-center justify-center gap-1">
        <button
          type="button"
          data-testid="pagination-first"
          aria-label={t(lang, 'pageFirst')}
          title={t(lang, 'pageFirst')}
          disabled={loading || page <= 1}
          onClick={() => onPageChange(1)}
          className={navBtnClass}
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          «
        </button>
        <button
          type="button"
          data-testid="pagination-prev"
          aria-label={t(lang, 'pagePrev')}
          title={t(lang, 'pagePrev')}
          disabled={loading || !hasPrev}
          onClick={handlePrev}
          className={navBtnClass}
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          ‹
        </button>

        {pageItems.map((item, idx) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-0.5 text-[11px] select-none"
              style={{ color: 'var(--muted)' }}
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              data-testid={`pagination-page-${item}`}
              disabled={loading}
              onClick={() => {
                if (item !== page || pagination.mode === 'cursor') {
                  onPageChange(item);
                }
              }}
              className={navBtnClass}
              style={
                item === page
                  ? {
                      background: 'var(--accent)',
                      borderColor: 'var(--accent)',
                      color: '#fff',
                    }
                  : {
                      background: 'var(--paper)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }
              }
            >
              {item}
            </button>
          )
        )}

        {isBeyondJumpLimit && (
          <>
            <span className="px-0.5 text-[11px] select-none" style={{ color: 'var(--muted)' }}>
              …
            </span>
            <span
              className="rounded border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                background: 'var(--accent)',
                borderColor: 'var(--accent)',
                color: '#fff',
              }}
            >
              {page}
            </span>
          </>
        )}

        <button
          type="button"
          data-testid="pagination-next"
          aria-label={t(lang, 'pageNext')}
          title={t(lang, 'pageNext')}
          disabled={loading || !hasMore}
          onClick={handleNext}
          className={navBtnClass}
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          ›
        </button>
        <button
          type="button"
          data-testid="pagination-last"
          aria-label={t(lang, 'pageLast')}
          title={
            pagination.max_jump_page && totalPages > pagination.max_jump_page
              ? `${t(lang, 'pageMaxJumpNotePrefix')}${pagination.max_jump_page}${t(lang, 'pageUnit')}`
              : t(lang, 'pageLast')
          }
          disabled={loading || maxSelectablePage <= 0 || page >= maxSelectablePage}
          onClick={() => onPageChange(maxSelectablePage)}
          className={navBtnClass}
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          »
        </button>
      </div>

      {/* Row 3: quick jump form + optional max_jump_page note */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
        <form onSubmit={handleJumpSubmit} className="flex items-center gap-1">
          <input
            type="number"
            min={1}
            max={Math.max(1, maxSelectablePage)}
            data-testid="pagination-jump-input"
            aria-label={t(lang, 'pageJumpPlaceholder')}
            disabled={loading || maxSelectablePage <= 1}
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            placeholder={t(lang, 'pageJumpPlaceholder')}
            className="w-14 rounded border px-1.5 py-0.5 text-[10.5px] tabular-nums"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="submit"
            data-testid="pagination-jump-btn"
            disabled={loading || maxSelectablePage <= 1}
            className="rounded border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer disabled:opacity-40"
            style={{
              background: 'var(--soft)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            {t(lang, 'pageJumpBtn')}
          </button>
        </form>
        {Boolean(pagination.max_jump_page && totalPages > pagination.max_jump_page) && (
          <span
            data-testid="pagination-max-jump-note"
            className="truncate text-[10px] tabular-nums"
            style={{ color: 'var(--muted)' }}
          >
            {t(lang, 'pageMaxJumpNotePrefix')} {pagination.max_jump_page}
            {t(lang, 'pageMaxJumpNoteSuffix')}
          </span>
        )}
      </div>
    </div>
  );
};
