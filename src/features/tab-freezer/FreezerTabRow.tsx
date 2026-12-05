import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, GripVertical, Lock, Snowflake, Sun, Unlock } from 'lucide-react';
import { formatVendorInitial } from '../../lib/format';
import { extractHostname, getDeterministicBrandColor } from '../../lib/vendorIcons';
import type { Lang } from '../../types/radar';
import {
  formatIdleDuration,
  isRestrictedTabUrl,
  sanitizeTabFaviconUrl,
  type TabProtectionReason,
} from '../browser-tools';
import type { FreezerCopy } from './freezerCopy';
import type { TabFreezerTabItem } from './types';

const TabFavicon: React.FC<{ title: string; url: string; favIconUrl?: string }> = ({
  title,
  url,
  favIconUrl,
}) => {
  const safeSrc = useMemo(() => sanitizeTabFaviconUrl(favIconUrl) ?? '', [favIconUrl]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-5 w-5 shrink-0 rounded border object-cover"
        style={{ borderColor: 'var(--line)', background: 'var(--bg)' }}
      />
    );
  }

  const host = extractHostname(url);
  const palette = getDeterministicBrandColor(host || title);
  const initial = formatVendorInitial(title || host);

  return (
    <span
      className="h-5 w-5 inline-flex shrink-0 items-center justify-center rounded border text-[10px] font-bold select-none"
      style={{
        background: palette.bg,
        color: palette.fg,
        borderColor: palette.ring,
      }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
};

function getProtectionBadgeClass(reason: TabProtectionReason): string {
  switch (reason) {
    case 'active':
      return 'laly-badge laly-badge-accent';
    case 'pinned':
    case 'audible':
    case 'locked':
      return 'laly-badge laly-badge-warn';
    case 'whitelist':
      return 'laly-badge laly-badge-purple';
    case 'system':
      return 'laly-badge laly-badge-muted';
    default:
      return 'laly-badge laly-badge-muted';
  }
}

export interface FreezerTabRowProps {
  tab: TabFreezerTabItem;
  lang: Lang;
  copy: FreezerCopy;
  now: number;
  busy: boolean;
  hasGroups: boolean;
  multiSelectMode: boolean;
  isSelected: boolean;
  isDragging: boolean;
  onDragStart: (e: React.DragEvent<HTMLElement>, tab: TabFreezerTabItem) => void;
  onDragEnd: () => void;
  onToggleSelect: (tabId: number) => void;
  onActivateTab: (tab: TabFreezerTabItem) => void;
  onBookmarkTab: (target: { title: string; url: string }) => void;
  onToggleLock: (tabId: number) => void;
  onToggleSingleFreeze: (tab: TabFreezerTabItem) => void;
}

export const FreezerTabRow: React.FC<FreezerTabRowProps> = ({
  tab,
  lang,
  copy,
  now,
  busy,
  hasGroups,
  multiSelectMode,
  isSelected,
  isDragging,
  onDragStart,
  onDragEnd,
  onToggleSelect,
  onActivateTab,
  onBookmarkTab,
  onToggleLock,
  onToggleSingleFreeze,
}) => {
  const badgeClass = tab.discarded
    ? 'laly-badge laly-badge-blue'
    : tab.protectionReason
      ? getProtectionBadgeClass(tab.protectionReason)
      : 'laly-badge laly-badge-muted';
  const badgeText = tab.discarded
    ? copy.statusFrozen
    : tab.protectionReason
      ? copy.protectionLabels[tab.protectionReason]
      : copy.statusFreezable;
  const canBookmarkTab = Boolean(tab.url && !isRestrictedTabUrl(tab.url));
  const isSelectable = tab.canFreeze || tab.discarded;
  const canDrag = hasGroups || canBookmarkTab;

  return (
    <div
      data-testid={`freezer-tab-item-${tab.id}`}
      draggable={canDrag}
      data-draggable={canDrag ? 'true' : 'false'}
      onDragStart={(e) => onDragStart(e, tab)}
      onDragEnd={onDragEnd}
      className={`group flex items-center gap-1.5 rounded-lg border px-2 py-2 min-w-0 transition-colors hover:border-[var(--accent)] ${
        isDragging ? 'opacity-50' : ''
      }`}
      style={{
        background: multiSelectMode && isSelected ? 'var(--soft)' : 'var(--paper)',
        borderColor: tab.active ? 'var(--accent)' : 'var(--line)',
        opacity: isDragging ? 0.5 : tab.discarded ? 0.86 : 1,
      }}
    >
      {multiSelectMode && (
        <input
          type="checkbox"
          data-testid={`freezer-tab-checkbox-${tab.id}`}
          checked={isSelected}
          disabled={busy || !isSelectable}
          aria-label={`${copy.selectTabAria}: ${tab.title}`}
          onChange={() => onToggleSelect(tab.id)}
          className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#285a40] disabled:opacity-35 disabled:cursor-not-allowed"
        />
      )}

      {canDrag && (
        <span
          className="inline-flex h-4 w-3 shrink-0 items-center justify-center opacity-40 group-hover:opacity-80 cursor-grab"
          title={copy.dragTabTitle}
          aria-hidden="true"
        >
          <GripVertical className="h-3 w-3" style={{ color: 'var(--muted)' }} />
        </span>
      )}

      <button
        type="button"
        data-testid={`freezer-tab-activate-${tab.id}`}
        disabled={busy}
        onClick={() => {
          if (multiSelectMode) {
            if (isSelectable) onToggleSelect(tab.id);
            return;
          }
          onActivateTab(tab);
        }}
        title={copy.activateTabTitle}
        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer disabled:cursor-not-allowed"
      >
        <TabFavicon title={tab.title} url={tab.url} favIconUrl={tab.favIconUrl} />

        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="truncate text-[12px] font-medium leading-tight hover:underline">
            {tab.title}
          </p>
          <div
            className="flex flex-wrap items-center gap-1.5 text-[10px] min-w-0"
            style={{ color: 'var(--muted)' }}
          >
            {tab.hostname && <span className="max-w-[130px] truncate">{tab.hostname}</span>}
            <span className="tabular-nums">
              {formatIdleDuration(tab.lastActiveAt, now, lang)}
            </span>
            <span className={badgeClass}>{badgeText}</span>
          </div>
        </div>
      </button>

      <div
        className="flex shrink-0 items-center gap-1"
        onClick={(e) => e.stopPropagation()}
      >
        {canBookmarkTab && (
          <button
            type="button"
            data-testid={`freezer-tab-bookmark-${tab.id}`}
            disabled={busy}
            onClick={() => onBookmarkTab({ title: tab.title, url: tab.url })}
            title={copy.bookmarkBtnTitle}
            aria-label={copy.bookmarkBtnTitle}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--muted)',
            }}
          >
            <Bookmark className="h-3 w-3" />
          </button>
        )}

        <button
          type="button"
          data-testid={`freezer-tab-lock-${tab.id}`}
          disabled={busy}
          onClick={() => onToggleLock(tab.id)}
          title={tab.locked ? copy.unlockTitle : copy.lockTitle}
          aria-label={tab.locked ? copy.unlockTitle : copy.lockTitle}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-50"
          style={{
            background: tab.locked ? 'var(--warn-bg)' : 'var(--bg)',
            borderColor: 'var(--line)',
            color: tab.locked ? 'var(--warn-fg)' : 'var(--muted)',
          }}
        >
          {tab.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
        </button>

        <button
          type="button"
          data-testid={
            tab.discarded ? `freezer-tab-wake-${tab.id}` : `freezer-tab-freeze-${tab.id}`
          }
          disabled={busy || (!tab.discarded && !tab.canFreeze)}
          onClick={() => onToggleSingleFreeze(tab)}
          className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--soft)] disabled:opacity-45 disabled:cursor-not-allowed"
          style={{
            background: tab.discarded ? 'var(--blue-bg)' : 'var(--bg)',
            borderColor: 'var(--line)',
            color: tab.discarded ? 'var(--blue-fg)' : 'var(--ink)',
          }}
        >
          {tab.discarded ? (
            <>
              <Sun className="h-3 w-3 shrink-0" />
              <span>{copy.wakeBtn}</span>
            </>
          ) : (
            <>
              <Snowflake className="h-3 w-3 shrink-0" />
              <span>{copy.freezeBtn}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
