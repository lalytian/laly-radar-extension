import React, { useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { StashCopy } from './stashCopy';

export interface ExportPreviewState {
  format: 'text' | 'json';
  content: string;
}

export interface StashExportPreviewProps {
  copy: StashCopy;
  exportPreview: ExportPreviewState;
  onDownload: () => void;
  onClose: () => void;
}

export const StashExportPreview: React.FC<StashExportPreviewProps> = ({
  copy,
  exportPreview,
  onDownload,
  onClose,
}) => (
  <div
    data-testid="stash-export-preview"
    className="rounded-lg border p-2 space-y-1.5"
    style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
  >
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11px] font-semibold truncate">
        {exportPreview.format === 'text'
          ? copy.exportPreviewTextTitle
          : copy.exportPreviewJsonTitle}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          data-testid="stash-export-download-btn"
          onClick={onDownload}
          className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] cursor-pointer hover:border-[var(--accent)]"
          style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <Download className="h-3 w-3" />
          <span>{copy.exportDownloadBtn}</span>
        </button>
        <button
          type="button"
          data-testid="stash-export-close-btn"
          onClick={onClose}
          className="inline-flex items-center rounded border px-1.5 py-0.5 text-[10.5px] cursor-pointer hover:bg-[var(--soft)]"
          style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {copy.exportCloseBtn}
        </button>
      </div>
    </div>
    <textarea
      readOnly
      rows={3}
      value={exportPreview.content}
      className="w-full rounded border p-1.5 text-[10.5px] font-mono outline-none resize-none"
      style={{
        background: 'var(--bg)',
        borderColor: 'var(--line)',
        color: 'var(--ink)',
      }}
    />
  </div>
);

export interface StashImportModalProps {
  lang: Lang;
  copy: StashCopy;
  onClose: () => void;
  onSubmitImport: (rawText: string) => Promise<{ ok: boolean; error?: string }>;
}

export const StashImportModal: React.FC<StashImportModalProps> = ({
  copy,
  onClose,
  onSubmitImport,
}) => {
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [importBusy, setImportBusy] = useState(false);

  const handleSubmit = async () => {
    if (importBusy) return;
    setImportBusy(true);
    setImportError('');
    try {
      const res = await onSubmitImport(importText);
      if (!res.ok) {
        setImportError(res.error ?? '');
        return;
      }
      onClose();
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <div
      data-testid="stash-import-dialog"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
    >
      <div
        className="w-full max-w-sm rounded-xl border p-3.5 space-y-2.5 shadow-lg"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold truncate">
            {copy.importDialogTitle}
          </h3>
          <button
            type="button"
            disabled={importBusy}
            onClick={onClose}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)] disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ color: 'var(--muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted)' }}>
          {copy.importDialogHint}
        </p>

        <textarea
          data-testid="stash-import-textarea"
          rows={6}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder={copy.importPlaceholder}
          className="w-full rounded-lg border p-2 text-[11px] font-mono outline-none focus:border-[var(--accent)]"
          style={{
            background: 'var(--bg)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        />

        {importError && (
          <div
            data-testid="stash-import-error"
            className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
            style={{ background: 'var(--danger-bg)', color: 'var(--danger-fg)' }}
          >
            {importError}
          </div>
        )}

        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            data-testid="stash-import-cancel-btn"
            disabled={importBusy}
            onClick={onClose}
            className="rounded-lg border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer hover:bg-[var(--soft)]"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            {copy.importCancel}
          </button>
          <button
            type="button"
            data-testid="stash-import-submit-btn"
            disabled={importBusy}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
            style={{ background: '#285a40', color: '#fffefa' }}
          >
            {importBusy && <Loader2 className="h-3 w-3 animate-spin" />}
            <span>{importBusy ? copy.importing : copy.importSubmit}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
