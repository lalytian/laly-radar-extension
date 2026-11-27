import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ImagePlus, Info, Plus, Trash2, X } from 'lucide-react';
import { storageGet, storageSet } from '../lib/cache';
import { formatRelativeTime } from '../lib/format';
import { t } from '../lib/i18n';
import {
  copyImageBlobToClipboard,
  createNoteImageFromFile,
  deleteNoteImageBlob,
  deleteNoteImageBlobs,
  getNoteImageBlob,
} from '../lib/noteImages';
import {
  createBlankNote,
  deriveNoteTabLabel,
  loadNotesState,
  saveNotesState,
  type NotesState,
} from '../lib/notes';
import { useHorizontalWheel } from '../lib/useHorizontalWheel';
import type { Lang, NoteImageMeta, NoteItem } from '../types/radar';

const LOCAL_NOTICE_DISMISSED_KEY = 'laly_radar_notes_local_notice_dismissed';

interface NotesViewProps {
  lang: Lang;
}

function fileExtensionForMime(mimeType: string): string {
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('gif')) return 'gif';
  return 'png';
}

export const NotesView: React.FC<NotesViewProps> = ({ lang }) => {
  const [state, setState] = useState<NotesState | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);
  const [draggingImage, setDraggingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [noticeDismissed, setNoticeDismissed] = useState(true);

  const tabsRef = useRef<HTMLDivElement | null>(null);
  const imageStripRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestStateRef = useRef<NotesState | null>(null);
  const urlCacheRef = useRef<Map<string, string>>(new Map());

  useHorizontalWheel(tabsRef, true);
  useHorizontalWheel(imageStripRef, true);

  useEffect(() => {
    let active = true;
    void Promise.all([
      loadNotesState(),
      storageGet<boolean>(LOCAL_NOTICE_DISMISSED_KEY),
    ]).then(([loaded, dismissed]) => {
      if (!active) return;
      latestStateRef.current = loaded;
      setState(loaded);
      setNoticeDismissed(dismissed === true);
    });
    return () => {
      active = false;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        if (latestStateRef.current) {
          void saveNotesState(latestStateRef.current);
        }
      }
      for (const url of urlCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      urlCacheRef.current.clear();
    };
  }, []);

  const flushSave = useCallback((next: NotesState) => {
    latestStateRef.current = next;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSaving(true);
    void saveNotesState(next).finally(() => setSaving(false));
  }, []);

  const scheduleSave = useCallback((next: NotesState) => {
    latestStateRef.current = next;
    setSaving(true);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void saveNotesState(next).finally(() => setSaving(false));
    }, 300);
  }, []);

  const activeNote: NoteItem | undefined = useMemo(() => {
    if (!state) return undefined;
    return state.notes.find((n) => n.id === state.activeId) ?? state.notes[0];
  }, [state]);

  const activeImages = useMemo(() => activeNote?.images ?? [], [activeNote?.images]);

  // Synchronize object URLs for the active note's attached images cleanly
  useEffect(() => {
    let cancelled = false;
    const neededIds = activeImages.map((img) => img.id);

    const nextSnapshot: Record<string, string> = {};
    for (const id of neededIds) {
      const existing = urlCacheRef.current.get(id);
      if (existing) nextSnapshot[id] = existing;
    }
    setImageUrls(nextSnapshot);

    const missing = neededIds.filter((id) => !urlCacheRef.current.has(id));
    if (missing.length === 0) return;

    void Promise.all(
      missing.map(async (id) => {
        const blob = await getNoteImageBlob(id);
        return { id, blob };
      })
    ).then((loaded) => {
      if (cancelled) return;
      let changed = false;
      for (const { id, blob } of loaded) {
        if (blob && !urlCacheRef.current.has(id)) {
          urlCacheRef.current.set(id, URL.createObjectURL(blob));
          changed = true;
        }
      }
      if (changed) {
        const updated: Record<string, string> = {};
        for (const id of neededIds) {
          const url = urlCacheRef.current.get(id);
          if (url) updated[id] = url;
        }
        setImageUrls(updated);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeImages]);

  useEffect(() => {
    if (!previewImageId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewImageId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewImageId]);

  const updateActiveNote = (patch: Partial<Pick<NoteItem, 'title' | 'content'>>) => {
    if (!state || !activeNote) return;
    const now = Date.now();
    const nextNotes = state.notes.map((n) =>
      n.id === activeNote.id ? { ...n, ...patch, updatedAt: now } : n
    );
    const next: NotesState = { ...state, notes: nextNotes };
    setState(next);
    scheduleSave(next);
  };

  const attachImageFiles = useCallback(
    async (files: Blob[]) => {
      const currentState = latestStateRef.current ?? state;
      if (!currentState) return;
      const currentActive =
        currentState.notes.find((n) => n.id === currentState.activeId) ?? currentState.notes[0];
      if (!currentActive) return;

      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) return;

      setImageError(null);
      try {
        const created: NoteImageMeta[] = [];
        for (const file of imageFiles) {
          const { meta, blob } = await createNoteImageFromFile(file);
          const objUrl = URL.createObjectURL(blob);
          urlCacheRef.current.set(meta.id, objUrl);
          created.push(meta);
        }

        const now = Date.now();
        const latest = latestStateRef.current ?? currentState;
        const nextNotes = latest.notes.map((n) =>
          n.id === currentActive.id
            ? { ...n, images: [...(n.images ?? []), ...created], updatedAt: now }
            : n
        );
        const next: NotesState = { ...latest, notes: nextNotes };
        setState(next);
        flushSave(next);
      } catch {
        setImageError(t(lang, 'imageError'));
      }
    },
    [flushSave, lang, state]
  );

  const handleRemoveImage = (imgId: string) => {
    if (!state || !activeNote) return;
    const now = Date.now();
    const nextNotes = state.notes.map((n) =>
      n.id === activeNote.id
        ? { ...n, images: (n.images ?? []).filter((img) => img.id !== imgId), updatedAt: now }
        : n
    );
    const next: NotesState = { ...state, notes: nextNotes };
    setState(next);
    flushSave(next);

    const oldUrl = urlCacheRef.current.get(imgId);
    if (oldUrl) {
      URL.revokeObjectURL(oldUrl);
      urlCacheRef.current.delete(imgId);
    }
    if (previewImageId === imgId) {
      setPreviewImageId(null);
    }
    void deleteNoteImageBlob(imgId);
  };

  const handleSelectNote = (id: string) => {
    if (!state || id === state.activeId) return;
    setPreviewImageId(null);
    setImageError(null);
    const next: NotesState = { ...state, activeId: id };
    setState(next);
    flushSave(next);
  };

  const handleAddNote = () => {
    if (!state) return;
    setPreviewImageId(null);
    setImageError(null);
    const blank = createBlankNote();
    const next: NotesState = {
      activeId: blank.id,
      notes: [...state.notes, blank],
    };
    setState(next);
    flushSave(next);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleDeleteOrClear = (targetId: string) => {
    if (!state) return;
    const targetNote = state.notes.find((n) => n.id === targetId);
    const orphanIds = (targetNote?.images ?? []).map((img) => img.id);

    for (const imgId of orphanIds) {
      const oldUrl = urlCacheRef.current.get(imgId);
      if (oldUrl) {
        URL.revokeObjectURL(oldUrl);
        urlCacheRef.current.delete(imgId);
      }
      if (previewImageId === imgId) {
        setPreviewImageId(null);
      }
    }
    if (orphanIds.length > 0) {
      void deleteNoteImageBlobs(orphanIds);
    }

    if (state.notes.length <= 1) {
      const only = state.notes[0];
      const cleared: NoteItem = {
        ...only,
        title: '',
        content: '',
        images: [],
        updatedAt: Date.now(),
      };
      const next: NotesState = { activeId: cleared.id, notes: [cleared] };
      setState(next);
      flushSave(next);
      textareaRef.current?.focus();
      return;
    }

    const idx = state.notes.findIndex((n) => n.id === targetId);
    const remaining = state.notes.filter((n) => n.id !== targetId);
    const nextActiveId =
      state.activeId === targetId
        ? remaining[Math.max(0, Math.min(idx, remaining.length - 1))].id
        : state.activeId;
    const next: NotesState = { activeId: nextActiveId, notes: remaining };
    setState(next);
    flushSave(next);
  };

  const handleCopy = async () => {
    if (!activeNote) return;
    const payload = activeNote.title.trim()
      ? `# ${activeNote.title.trim()}\n\n${activeNote.content}`
      : activeNote.content;
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable outside secure context
    }
  };

  const handleExport = () => {
    if (!activeNote) return;
    const label = deriveNoteTabLabel(activeNote, lang)
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/…$/, '');
    const body = activeNote.title.trim()
      ? `# ${activeNote.title.trim()}\n\n${activeNote.content}`
      : activeNote.content;
    const blob = new Blob([body], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${label || 'note'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const pastedImages: Blob[] = [];
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) pastedImages.push(file);
      }
    }
    if (pastedImages.length === 0) {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/')
      );
      pastedImages.push(...files);
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      void attachImageFiles(pastedImages);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (Array.from(e.dataTransfer.types ?? []).includes('Files')) {
      e.preventDefault();
      if (!draggingImage) setDraggingImage(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDraggingImage(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (draggingImage) setDraggingImage(false);
    const files = Array.from(e.dataTransfer?.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      e.preventDefault();
      void attachImageFiles(files);
    }
  };

  const handleBodyKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const val = el.value;
    const updated = `${val.slice(0, start)}  ${val.slice(end)}`;
    updateActiveNote({ content: updated });
    requestAnimationFrame(() => {
      el.selectionStart = start + 2;
      el.selectionEnd = start + 2;
    });
  };

  const handleCopyImage = async (imgId: string) => {
    try {
      const blob = await getNoteImageBlob(imgId);
      if (!blob) return;
      await copyImageBlobToClipboard(blob);
      setCopiedImage(true);
      window.setTimeout(() => setCopiedImage(false), 1500);
    } catch {
      setImageError(t(lang, 'imageError'));
    }
  };

  const handleDownloadImage = async (img: NoteImageMeta) => {
    const blob = await getNoteImageBlob(img.id);
    if (!blob) return;
    const ext = fileExtensionForMime(img.mimeType);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${img.id}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!state || !activeNote) {
    return <div className="h-full" style={{ background: 'var(--paper)' }} />;
  }

  const charCount = activeNote.content.length;
  const lineCount = activeNote.content ? activeNote.content.split(/\r?\n/).length : 0;
  const savedAgo = formatRelativeTime(new Date(activeNote.updatedAt).toISOString(), lang);
  const hasAnyContent = Boolean(
    activeNote.content || activeNote.title || activeImages.length > 0
  );
  const previewMeta = previewImageId
    ? activeImages.find((img) => img.id === previewImageId)
    : undefined;
  const previewUrl = previewImageId ? imageUrls[previewImageId] : undefined;

  return (
    <div
      className="relative flex h-full flex-col"
      style={{ background: 'var(--paper)' }}
      onPaste={handlePaste}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          if (picked.length > 0) void attachImageFiles(picked);
          e.target.value = '';
        }}
      />

      {/* 多便签标签栏 */}
      <div
        className="shrink-0 flex items-center gap-1 border-b px-2 py-1.5"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div
          ref={tabsRef}
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto radar-scroll-x pb-0.5"
        >
          {state.notes.map((note) => {
            const isActive = note.id === activeNote.id;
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
                  onClick={() => handleSelectNote(note.id)}
                  className="max-w-[116px] truncate px-2 py-0.5 cursor-pointer"
                >
                  {deriveNoteTabLabel(note, lang)}
                </button>
                {state.notes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteOrClear(note.id)}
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
          onClick={handleAddNote}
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
            onClick={() => {
              setNoticeDismissed(true);
              void storageSet(LOCAL_NOTICE_DISMISSED_KEY, true);
            }}
            title={t(lang, 'collapse')}
            aria-label={t(lang, 'collapse')}
            className="mt-0.5 shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 标题与快捷工具栏 */}
      <div
        className="shrink-0 flex items-center justify-between gap-2 border-b px-3 py-1.5"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <input
          type="text"
          value={activeNote.title}
          onChange={(e) => updateActiveNote({ title: e.target.value })}
          onBlur={() => latestStateRef.current && flushSave(latestStateRef.current)}
          placeholder={t(lang, 'noteTitlePlaceholder')}
          className="min-w-0 flex-1 border-0 bg-transparent text-[13px] font-semibold outline-none"
          style={{ color: 'var(--ink)' }}
        />

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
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
            onClick={() => void handleCopy()}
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
            onClick={handleExport}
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
            onClick={() => handleDeleteOrClear(activeNote.id)}
            disabled={state.notes.length <= 1 && !hasAnyContent}
            title={state.notes.length > 1 ? t(lang, 'deleteNote') : t(lang, 'clearNote')}
            aria-label={state.notes.length > 1 ? t(lang, 'deleteNote') : t(lang, 'clearNote')}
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
          onChange={(e) => updateActiveNote({ content: e.target.value })}
          onBlur={() => latestStateRef.current && flushSave(latestStateRef.current)}
          onKeyDown={handleBodyKeyDown}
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
            onClick={() => setImageError(null)}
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
                    onClick={() => setPreviewImageId(img.id)}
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
                  onClick={() => handleRemoveImage(img.id)}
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

      {/* 图片大图预览弹层 */}
      {previewImageId && previewMeta && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewImageId(null)}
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
              onClick={() => setPreviewImageId(null)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
              aria-label={t(lang, 'collapse')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            className="flex flex-1 min-h-0 items-center justify-center py-2"
            onClick={() => setPreviewImageId(null)}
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
              onClick={() => void handleCopyImage(previewMeta.id)}
              className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-white/25 cursor-pointer"
            >
              {copiedImage ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedImage ? t(lang, 'copiedImage') : t(lang, 'copyImage')}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadImage(previewMeta)}
              className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-white/25 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t(lang, 'downloadImage')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRemoveImage(previewMeta.id)}
              className="inline-flex items-center gap-1 rounded-md bg-red-600/80 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-red-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t(lang, 'deleteImage')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
