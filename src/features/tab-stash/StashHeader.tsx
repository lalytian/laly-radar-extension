import React from 'react';
import {
  Archive,
  FileJson,
  FileText,
  FolderOpen,
  Layers,
  Loader2,
  Search,
  Snowflake,
  Upload,
  X,
} from 'lucide-react';
import type { StashCopy } from './stashCopy';
import { StashExportPreview, type ExportPreviewState } from './StashExportModal';
import type { StashMode, TabStashPrefs } from './types';

export interface StashHeaderProps {
  copy: StashCopy;
  stashBusy: boolean;
  totalStashedItems: number;
  prefs: TabStashPrefs;
  multiSelectMode: boolean;
  searchQuery: string;
  actionError: string;
  statusMessage: string;
  exportPreview: ExportPreviewState | null;
  onStash: (mode: StashMode) => void;
  onRestoreAll: () => void;
  onToggleRestorePolicy: () => void;
  onToggleDedupe: () => void;
  onToggleStashMode: () => void;
  onToggleMultiSelectMode: () => void;
  onExport: (format: 'text' | 'json') => void;
  onOpenImport: () => void;
  onSearchChange: (q: string) => void;
  onDownloadExport: () => void;
  onCloseExportPreview: () => void;
}

export const StashHeader: React.FC<StashHeaderProps> = ({
  copy,
  stashBusy,
  totalStashedItems,
  prefs,
  multiSelectMode,
  searchQuery,
  actionError,
  statusMessage,
  exportPreview,
  onStash,
  onRestoreAll,
  onToggleRestorePolicy,
  onToggleDedupe,
  onToggleStashMode,
  onToggleMultiSelectMode,
  onExport,
  onOpenImport,
  onSearchChange,
  onDownloadExport,
  onCloseExportPreview,
}) => (
  <div
    className="shrink-0 border-b px-3 py-2 space-y-2"
    style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
  >
    {/* Row 1: One-click stash actions */}
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        data-testid="stash-all-btn"
        disabled={stashBusy}
        onClick={() => onStash('all')}
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
        style={{ background: '#285a40', color: '#fffefa' }}
      >
        {stashBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Archive className="h-3.5 w-3.5" />
        )}
        <span>{stashBusy ? copy.stashing : copy.stashAll}</span>
      </button>

      <button
        type="button"
        data-testid="stash-others-btn"
        disabled={stashBusy}
        onClick={() => onStash('others')}
        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-60"
        style={{
          background: 'var(--paper)',
          borderColor: 'var(--line)',
          color: 'var(--ink)',
        }}
      >
        <Layers className="h-3.5 w-3.5" />
        <span>{copy.stashOthers}</span>
      </button>

      <button
        type="button"
        data-testid="stash-restore-all-btn"
        disabled={stashBusy || totalStashedItems === 0}
        onClick={onRestoreAll}
        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          background: 'var(--paper)',
          borderColor: 'var(--line)',
          color: 'var(--accent)',
        }}
      >
        <FolderOpen className="h-3.5 w-3.5" />
        <span>
          {totalStashedItems > 0
            ? copy.restoreAllCountBtn(totalStashedItems)
            : copy.restoreAllBtn}
        </span>
      </button>
    </div>

    {/* Row 2: Policy toggles + Import/Export */}
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        data-testid="stash-restore-policy-toggle"
        aria-pressed={prefs.removeOnRestore}
        onClick={onToggleRestorePolicy}
        className={`laly-chip ${prefs.removeOnRestore ? 'active' : ''}`}
      >
        <span>{prefs.removeOnRestore ? copy.restoreRemove : copy.restoreKeep}</span>
      </button>

      <button
        type="button"
        data-testid="stash-dedupe-toggle"
        aria-pressed={prefs.dedupeOnStash}
        onClick={onToggleDedupe}
        className={`laly-chip ${prefs.dedupeOnStash ? 'active' : ''}`}
      >
        <span>{prefs.dedupeOnStash ? copy.dedupeOn : copy.dedupeOff}</span>
      </button>

      <button
        type="button"
        data-testid="stash-mode-toggle"
        aria-pressed={prefs.stashMode === 'hibernate'}
        title={copy.stashModeTitle}
        onClick={onToggleStashMode}
        className={`laly-chip ${prefs.stashMode === 'hibernate' ? 'active' : ''}`}
      >
        <Snowflake className="h-3 w-3 inline mr-0.5" />
        <span>
          {prefs.stashMode === 'hibernate' ? copy.stashModeHibernate : copy.stashModeClose}
        </span>
      </button>

      <button
        type="button"
        data-testid="stash-multiselect-toggle"
        aria-pressed={multiSelectMode}
        onClick={onToggleMultiSelectMode}
        className={`laly-chip ${multiSelectMode ? 'active' : ''}`}
      >
        <span>{multiSelectMode ? copy.exitMultiSelect : copy.enterMultiSelect}</span>
      </button>

      <div className="ml-auto flex flex-wrap items-center gap-1">
        <button
          type="button"
          data-testid="stash-export-text-btn"
          onClick={() => onExport('text')}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          <FileText className="h-3 w-3" />
          <span>{copy.exportText}</span>
        </button>

        <button
          type="button"
          data-testid="stash-export-json-btn"
          onClick={() => onExport('json')}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          <FileJson className="h-3 w-3" />
          <span>{copy.exportJson}</span>
        </button>

        <button
          type="button"
          data-testid="stash-import-btn"
          onClick={onOpenImport}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: 'var(--paper)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          <Upload className="h-3 w-3" />
          <span>{copy.importBtn}</span>
        </button>
      </div>
    </div>

    {prefs.stashMode === 'hibernate' && (
      <div
        data-testid="stash-hibernate-mode-banner"
        className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium"
        style={{
          background: 'rgba(14, 165, 233, 0.08)',
          borderColor: 'rgba(2, 132, 199, 0.3)',
          color: '#0369a1',
        }}
      >
        <Snowflake className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 flex-1 leading-snug">{copy.hibernateModeBanner}</span>
      </div>
    )}

    {/* Row 3: Keyword search */}
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
        style={{ color: 'var(--muted)' }}
      />
      <input
        type="text"
        data-testid="stash-search-input"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={copy.searchPlaceholder}
        className="h-7 w-full rounded-md border pl-7 pr-6 text-[11.5px] outline-none focus:border-[var(--accent)]"
        style={{
          background: 'var(--paper)',
          borderColor: 'var(--line)',
          color: 'var(--ink)',
        }}
      />
      {searchQuery && (
        <button
          type="button"
          data-testid="stash-search-clear"
          title={copy.clearSearchTitle}
          onClick={() => onSearchChange('')}
          className="absolute right-1.5 top-1/2 inline-flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
          style={{ color: 'var(--muted)' }}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>

    {actionError && (
      <div
        data-testid="stash-action-error"
        className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
        style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
      >
        {actionError}
      </div>
    )}

    {statusMessage && (
      <div
        data-testid="stash-status-banner"
        className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
        style={{ background: 'var(--soft)', color: 'var(--accent)' }}
      >
        {statusMessage}
      </div>
    )}

    {exportPreview && (
      <StashExportPreview
        copy={copy}
        exportPreview={exportPreview}
        onDownload={onDownloadExport}
        onClose={onCloseExportPreview}
      />
    )}
  </div>
);
