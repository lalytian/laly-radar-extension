import React from 'react';
import { Check, Copy, Download, ImagePlus, Info, Trash2, X } from 'lucide-react';
import { formatRelativeTime } from '../../lib/format';
import { t } from '../../lib/i18n';
import type { Lang, NoteImageMeta, NoteItem } from '../../types/radar';

interface NoteEditorPaneProps {
  lang: Lang;
  activeNote: NoteItem;
  notesCount: number;
  activeImages: NoteImageMeta[];
  imageUrls: Record<string, string>;
  saving: boolean;
  copied: boolean;
  draggingImage: boolean;
  imageError: string | null;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  imageStripRef: React.RefObject<HTMLDivElement | null>;
  onUpdateNote: (patch: Partial<Pick<NoteItem, 'title' | 'content'>>) => void;
  onFlushSave: () => void;
  onBodyKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onPickImages: () => void;
  onCopyNote: () => void;
  onExportNote: () => void;
  onDeleteOrClear: () => void;
  onClearImageError: () => void;
  onPreviewImage: (imgId: string) => void;
  onRemoveImage: (imgId: string) => void;
}

export const NoteEditorPane: React.FC<NoteEditorPaneProps> = ({
  lang,
  activeNote,
  notesCount,
  activeImages,
  imageUrls,
  saving,
  copied,
  draggingImage,
  imageError,
  textareaRef,
  imageStripRef,
  onUpdateNote,
  onFlushSave,
  onBodyKeyDown,
  onPickImages,
  onCopyNote,
  onExportNote,
  onDeleteOrClear,
  onClearImageError,
  onPreviewImage,
  onRemoveImage,
}) => {
  const charCount = activeNote.content.length;
  const lineCount = activeNote.content ? activeNote.content.split(/\r?\n/).length : 0;
  const savedAgo = formatRelativeTime(new Date(activeNote.updatedAt).toISOString(), lang);
  const hasAnyContent = Boolean(
    activeNote.content || activeNote.title || activeImages.length > 0
  );

  return (
    <>
      {/* 标题与快捷工具栏 */}
      <div
        className="shrink-0 flex items-center justify-between gap-2 border-b px-3 py-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <input
          type="text"
          value={activeNote.title}
          onChange={(e) => onUpdateNote({ title: e.target.value })}
          onBlur={onFlushSave}
          placeholder={t(lang, 'noteTitlePlaceholder')}
          className="min-w-0 flex-1 border-0 bg-transparent text-[13px] font-semibold outline-none"
          style={{ color: 'var(--ink)' }}
        />

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onPickImages}
            title={t(lang, 'addImageTitle')}
            aria-label={t(lang, 'addImageTitle')}
            className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10.5px] cursor-pointer hover:border-[var(--accent)]"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--muted)',
            }}
          >
            <ImagePlus className="h-3 w-3" />
            <span>{t(lang, 'addImage')}</span>
          </button>
          <button
            type="button"
            onClick={onCopyNote}
            disabled={!activeNote.content && !activeNote.title}
            title={copied ? t(lang, 'copiedNote') : t(lang, 'copyNote')}
            className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10.5px] cursor-pointer disabled:opacity-40"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: copied ? 'var(--accent)' : 'var(--muted)',
            }}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? t(lang, 'copiedNote') : t(lang, 'copyNote')}</span>
          </button>
          <button
            type="button"
            onClick={onExportNote}
            disabled={!activeNote.content && !activeNote.title}
            title={t(lang, 'exportNote')}
            className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer disabled:opacity-40"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--muted)',
            }}
          >
            <Download className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onDeleteOrClear}
            disabled={notesCount <= 1 && !hasAnyContent}
            title={notesCount > 1 ? t(lang, 'deleteNote') : t(lang, 'clearNote')}
            aria-label={notesCount > 1 ? t(lang, 'deleteNote') : t(lang, 'clearNote')}
            className="inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer disabled:opacity-40"
            style={{
              background: 'var(--bg)',
              borderColor: 'var(--line)',
              color: 'var(--muted)',
            }}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* 自由空白书写画布 */}
      <div className="flex-1 min-h-0 flex">
        <textarea
          ref={textareaRef}
          value={activeNote.content}
          onChange={(e) => onUpdateNote({ content: e.target.value })}
          onBlur={onFlushSave}
          onKeyDown={onBodyKeyDown}
          placeholder={t(lang, 'noteBodyPlaceholder')}
          spellCheck={false}
          className="h-full w-full resize-none border-0 bg-transparent px-3 py-2.5 text-[13px] leading-relaxed outline-none radar-scroll"
          style={{ color: 'var(--ink)' }}
        />
      </div>

      {imageError && (
        <div
          className="shrink-0 flex items-center justify-between border-t px-3 py-1 text-[11px]"
          style={{
            background: 'var(--danger-bg)',
            borderColor: 'var(--line)',
            color: 'var(--danger-fg)',
          }}
        >
          <span>{imageError}</span>
          <button
            type="button"
            onClick={onClearImageError}
            className="cursor-pointer opacity-80 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* 紧凑图片附件缩略图条（仅当有贴图时出现，空便签保持纯白） */}
      {activeImages.length > 0 && (
        <div
          ref={imageStripRef}
          className="shrink-0 flex items-center gap-2 border-t px-3 py-2 overflow-x-auto radar-scroll-x"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          {activeImages.map((img) => {
            const url = imageUrls[img.id];
            return (
              <div
                key={img.id}
                className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border"
                style={{ borderColor: 'var(--line)', background: 'var(--paper)' }}
              >
                {url ? (
                  <button
                    type="button"
                    onClick={() => onPreviewImage(img.id)}
                    title={t(lang, 'previewImage')}
                    aria-label={t(lang, 'previewImage')}
                    className="h-full w-full cursor-pointer block"
                  >
                    <img
                      src={url}
                      alt=""
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </button>
                ) : (
                  <div className="h-full w-full animate-pulse" style={{ background: 'var(--soft)' }} />
                )}
                <button
                  type="button"
                  onClick={() => onRemoveImage(img.id)}
                  title={t(lang, 'deleteImage')}
                  aria-label={t(lang, 'deleteImage')}
                  className="absolute top-0.5 right-0.5 hidden group-hover:inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 底部极简状态栏 */}
      <div
        className="shrink-0 flex items-center justify-between border-t px-3 py-1 text-[10.5px] tabular-nums"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        <span>
          {charCount} {t(lang, 'noteCharsUnit')} · {lineCount} {t(lang, 'noteLinesUnit')}
          {activeImages.length > 0 && ` · ${activeImages.length} ${t(lang, 'noteImagesUnit')}`}
        </span>
        <div className="flex items-center gap-2">
          <span
            title={t(lang, 'noteLocalOnlyNotice')}
            className="inline-flex items-center gap-0.5 rounded px-1 py-0.25 text-[10px]"
            style={{ background: 'var(--soft)', color: 'var(--accent)' }}
          >
            <Info className="h-2.5 w-2.5" />
            {t(lang, 'noteLocalOnlyBadge')}
          </span>
          <span>
            {saving
              ? t(lang, 'noteSaving')
              : `${t(lang, 'noteSaved')}${savedAgo ? ` · ${savedAgo}` : ''}`}
          </span>
        </div>
      </div>

      {/* 拖拽图片蒙层 */}
      {draggingImage && (
        <div
          className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-xl border-2 border-dashed text-[12.5px] font-semibold"
          style={{
            background: 'color-mix(in srgb, var(--paper) 88%, transparent)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          {t(lang, 'dropImageHint')}
        </div>
      )}
    </>
  );
};
