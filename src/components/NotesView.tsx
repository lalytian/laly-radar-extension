import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { storageGet, storageSet } from '../lib/cache';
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
import { NoteEditorPane } from './notes/NoteEditorPane';
import { NoteImagePreviewModal, NoteSidebarList } from './notes/NoteSidebarList';

const LOCAL_NOTICE_DISMISSED_KEY = 'laly_radar_notes_local_notice_dismissed';

interface NotesViewProps {
  lang: Lang;
  isActive?: boolean;
}

function fileExtensionForMime(mimeType: string): string {
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  if (mimeType.includes('gif')) return 'gif';
  return 'png';
}

export const NotesView: React.FC<NotesViewProps> = ({ lang, isActive = true }) => {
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

  useHorizontalWheel(tabsRef, isActive);
  useHorizontalWheel(imageStripRef, isActive);

  useEffect(() => {
    if (!isActive && saveTimerRef.current !== null && latestStateRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      void saveNotesState(latestStateRef.current).finally(() => setSaving(false));
    }
  }, [isActive]);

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

      <NoteSidebarList
        lang={lang}
        notes={state.notes}
        activeNoteId={activeNote.id}
        tabsRef={tabsRef}
        noticeDismissed={noticeDismissed}
        onSelectNote={handleSelectNote}
        onDeleteOrClear={handleDeleteOrClear}
        onAddNote={handleAddNote}
        onDismissNotice={() => {
          setNoticeDismissed(true);
          void storageSet(LOCAL_NOTICE_DISMISSED_KEY, true);
        }}
      />

      <NoteEditorPane
        lang={lang}
        activeNote={activeNote}
        notesCount={state.notes.length}
        activeImages={activeImages}
        imageUrls={imageUrls}
        saving={saving}
        copied={copied}
        draggingImage={draggingImage}
        imageError={imageError}
        textareaRef={textareaRef}
        imageStripRef={imageStripRef}
        onUpdateNote={updateActiveNote}
        onFlushSave={() => latestStateRef.current && flushSave(latestStateRef.current)}
        onBodyKeyDown={handleBodyKeyDown}
        onPickImages={() => fileInputRef.current?.click()}
        onCopyNote={() => void handleCopy()}
        onExportNote={handleExport}
        onDeleteOrClear={() => handleDeleteOrClear(activeNote.id)}
        onClearImageError={() => setImageError(null)}
        onPreviewImage={(id) => setPreviewImageId(id)}
        onRemoveImage={handleRemoveImage}
      />

      <NoteImagePreviewModal
        lang={lang}
        previewMeta={previewMeta}
        previewUrl={previewUrl}
        copiedImage={copiedImage}
        onClose={() => setPreviewImageId(null)}
        onCopyImage={(id) => void handleCopyImage(id)}
        onDownloadImage={(img) => void handleDownloadImage(img)}
        onRemoveImage={handleRemoveImage}
      />
    </div>
  );
};
