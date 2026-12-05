import React from 'react';
import { Check, Copy, Download, Info, Plus, Trash2, X } from 'lucide-react';
import { deriveNoteTabLabel } from '../../lib/notes';
import { t } from '../../lib/i18n';
import type { Lang, NoteImageMeta, NoteItem } from '../../types/radar';

interface NoteSidebarListProps {
  lang: Lang;
  notes: NoteItem[];
  activeNoteId: string;
  tabsRef: React.RefObject<HTMLDivElement | null>;
  noticeDismissed: boolean;
  onSelectNote: (id: string) => void;
  onDeleteOrClear: (id: string) => void;
  onAddNote: () => void;
  onDismissNotice: () => void;
}

export const NoteSidebarList: React.FC<NoteSidebarListProps> = ({
  lang,
  notes,
  activeNoteId,
  tabsRef,
  noticeDismissed,
  onSelectNote,
  onDeleteOrClear,
  onAddNote,
  onDismissNotice,
}) => {
  return (
    <>
      {/* 多便签标签栏 */}
      <div
        className="shrink-0 flex items-center gap-1 border-b px-2 py-1.5"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div
          ref={tabsRef}
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto radar-scroll-x pb-0.5"
        >
          {notes.map((note) => {
            const isActive = note.id === activeNoteId;
            return (
              <div
                key={note.id}
                className="shrink-0 inline-flex items-center rounded-md border text-[11px] transition-colors"
                style={{
                  background: isActive ? 'var(--paper)' : 'transparent',
                  borderColor: isActive ? 'var(--accent)' : 'var(--line)',
                  color: isActive ? 'var(--accent)' : 'var(--muted)',
                  fontWeight: isActive ? 650 : 500,
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelectNote(note.id)}
                  className="max-w-[116px] truncate px-2 py-0.5 cursor-pointer"
                >
                  {deriveNoteTabLabel(note, lang)}
                </button>
                {notes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteOrClear(note.id)}
                    title={t(lang, 'deleteNote')}
                    aria-label={t(lang, 'deleteNote')}
                    className="pr-1 opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onAddNote}
          title={t(lang, 'newNote')}
          aria-label={t(lang, 'newNote')}
          className="shrink-0 inline-flex h-6 items-center gap-0.5 rounded-md border px-1.5 text-[11px] font-semibold cursor-pointer"
          style={{
            background: '#285a40',
            borderColor: '#285a40',
            color: '#fffefa',
          }}
        >
          <Plus className="h-3 w-3" />
          <span>{t(lang, 'newNote')}</span>
        </button>
      </div>

      {/* 仅本地存储提示横幅 */}
      {!noticeDismissed && (
        <div
          className="shrink-0 flex items-start justify-between gap-2 border-b px-3 py-1.5 text-[11px] leading-snug"
          style={{
            background: 'var(--warn-bg)',
            borderColor: 'var(--line)',
            color: 'var(--warn-fg)',
          }}
        >
          <div className="flex items-start gap-1.5 min-w-0">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{t(lang, 'noteLocalOnlyNotice')}</span>
          </div>
          <button
            type="button"
            onClick={onDismissNotice}
            title={t(lang, 'collapse')}
            aria-label={t(lang, 'collapse')}
            className="mt-0.5 shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
};

interface NoteImagePreviewModalProps {
  lang: Lang;
  previewMeta?: NoteImageMeta;
  previewUrl?: string;
  copiedImage: boolean;
  onClose: () => void;
  onCopyImage: (imgId: string) => void;
  onDownloadImage: (img: NoteImageMeta) => void;
  onRemoveImage: (imgId: string) => void;
}

export const NoteImagePreviewModal: React.FC<NoteImagePreviewModalProps> = ({
  lang,
  previewMeta,
  previewUrl,
  copiedImage,
  onClose,
  onCopyImage,
  onDownloadImage,
  onRemoveImage,
}) => {
  if (!previewMeta) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-black/80 p-3"
    >
      <div
        className="flex items-center justify-between text-[11px] text-white/85"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="tabular-nums">
          {previewMeta.width > 0 ? `${previewMeta.width}×${previewMeta.height} · ` : ''}
          {Math.max(1, Math.round(previewMeta.size / 1024))} KB
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          aria-label={t(lang, 'collapse')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        className="flex flex-1 min-h-0 items-center justify-center py-2"
        onClick={onClose}
      >
        {previewUrl && (
          <img
            src={previewUrl}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[72vh] max-w-full rounded-lg object-contain shadow-lg"
          />
        )}
      </div>

      <div
        className="flex items-center justify-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onCopyImage(previewMeta.id)}
          className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-white/25 cursor-pointer"
        >
          {copiedImage ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copiedImage ? t(lang, 'copiedImage') : t(lang, 'copyImage')}</span>
        </button>
        <button
          type="button"
          onClick={() => onDownloadImage(previewMeta)}
          className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-white/25 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{t(lang, 'downloadImage')}</span>
        </button>
        <button
          type="button"
          onClick={() => onRemoveImage(previewMeta.id)}
          className="inline-flex items-center gap-1 rounded-md bg-red-600/80 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-red-600 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t(lang, 'deleteImage')}</span>
        </button>
      </div>
    </div>
  );
};
