import { storageGet, storageSet } from './cache';
import { t } from './i18n';
import type { Lang, NoteItem } from '../types/radar';

export const NOTES_STORAGE_KEY = 'laly_radar_notes_v1';

export interface NotesState {
  activeId: string;
  notes: NoteItem[];
}

export function createBlankNote(now: number = Date.now()): NoteItem {
  const rand = Math.random().toString(36).slice(2, 7);
  return {
    id: `note-${now}-${rand}`,
    title: '',
    content: '',
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadNotesState(): Promise<NotesState> {
  const saved = await storageGet<Partial<NotesState>>(NOTES_STORAGE_KEY);
  const rawNotes = Array.isArray(saved?.notes)
    ? saved.notes.filter(
        (n): n is NoteItem =>
          Boolean(n) && typeof n.id === 'string' && typeof n.content === 'string'
      )
    : [];

  if (rawNotes.length === 0) {
    const initial = createBlankNote();
    const state: NotesState = { activeId: initial.id, notes: [initial] };
    await storageSet(NOTES_STORAGE_KEY, state);
    return state;
  }

  const activeExists = rawNotes.some((n) => n.id === saved?.activeId);
  return {
    activeId: activeExists && saved?.activeId ? saved.activeId : rawNotes[0].id,
    notes: rawNotes,
  };
}

export async function saveNotesState(state: NotesState): Promise<void> {
  await storageSet(NOTES_STORAGE_KEY, state);
}

export function deriveNoteTabLabel(note: NoteItem, lang: Lang): string {
  const titled = note.title.trim();
  if (titled) {
    return titled.length > 16 ? `${titled.slice(0, 16)}…` : titled;
  }
  const firstLine = note.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (firstLine) {
    return firstLine.length > 16 ? `${firstLine.slice(0, 16)}…` : firstLine;
  }
  const imgCount = note.images?.length ?? 0;
  if (imgCount > 0) {
    return `[${imgCount} ${t(lang, 'noteImagesUnit')}]`;
  }
  return t(lang, 'untitledNote');
}
