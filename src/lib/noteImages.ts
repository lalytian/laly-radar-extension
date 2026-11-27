import type { NoteImageMeta } from '../types/radar';

const DB_NAME = 'laly_radar_note_images';
const STORE_NAME = 'images';
const DB_VERSION = 1;

const memoryBlobFallback = new Map<string, Blob>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open note image store'));
  });
}

export async function saveNoteImageBlob(id: string, blob: Blob): Promise<void> {
  if (!hasIndexedDb()) {
    memoryBlobFallback.set(id, blob);
    return;
  }
  const db = await openImageDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save note image'));
    });
  } finally {
    db.close();
  }
}

export async function getNoteImageBlob(id: string): Promise<Blob | null> {
  if (!hasIndexedDb()) {
    return memoryBlobFallback.get(id) ?? null;
  }
  const db = await openImageDb();
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res instanceof Blob ? res : null);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read note image'));
    });
  } finally {
    db.close();
  }
}

export async function deleteNoteImageBlob(id: string): Promise<void> {
  await deleteNoteImageBlobs([id]);
}

export async function deleteNoteImageBlobs(ids: string[]): Promise<void> {
  const cleanIds = ids.filter(Boolean);
  if (cleanIds.length === 0) return;

  if (!hasIndexedDb()) {
    for (const id of cleanIds) memoryBlobFallback.delete(id);
    return;
  }
  const db = await openImageDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of cleanIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete note images'));
    });
  } finally {
    db.close();
  }
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeBlobForCanvas(file: Blob): Promise<DecodedImage | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement loader
    }
  }

  if (typeof Image === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return null;
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => {},
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

function renderToBlob(
  decoded: DecodedImage,
  targetW: number,
  targetH: number,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(decoded.source, 0, 0, targetW, targetH);
  return new Promise((resolve) => {
    canvas.toBlob((out) => resolve(out), mimeType, quality);
  });
}

export async function compressImageFile(
  file: Blob,
  opts: { maxDim?: number; quality?: number } = {}
): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const maxDim = opts.maxDim ?? 1600;
  const quality = opts.quality ?? 0.85;
  const origMime = file.type || 'image/png';

  const decoded = await decodeBlobForCanvas(file);
  if (!decoded || decoded.width <= 0 || decoded.height <= 0) {
    decoded?.cleanup();
    return { blob: file, width: 0, height: 0, mimeType: origMime };
  }

  try {
    if (origMime === 'image/gif') {
      return {
        blob: file,
        width: decoded.width,
        height: decoded.height,
        mimeType: origMime,
      };
    }

    const longest = Math.max(decoded.width, decoded.height);
    const scale = longest > maxDim ? maxDim / longest : 1;
    const targetW = Math.max(1, Math.round(decoded.width * scale));
    const targetH = Math.max(1, Math.round(decoded.height * scale));
    const resized = scale < 1;

    const webpBlob = await renderToBlob(decoded, targetW, targetH, 'image/webp', quality);
    if (!webpBlob) {
      return {
        blob: file,
        width: decoded.width,
        height: decoded.height,
        mimeType: origMime,
      };
    }

    if (!resized && webpBlob.size >= file.size) {
      return {
        blob: file,
        width: decoded.width,
        height: decoded.height,
        mimeType: origMime,
      };
    }

    return {
      blob: webpBlob,
      width: targetW,
      height: targetH,
      mimeType: webpBlob.type || 'image/webp',
    };
  } finally {
    decoded.cleanup();
  }
}

export async function createNoteImageFromFile(
  file: Blob
): Promise<{ meta: NoteImageMeta; blob: Blob }> {
  const { blob, width, height, mimeType } = await compressImageFile(file);
  const now = Date.now();
  const rand = Math.random().toString(36).slice(2, 7);
  const meta: NoteImageMeta = {
    id: `img-${now}-${rand}`,
    mimeType,
    width,
    height,
    size: blob.size,
    createdAt: now,
  };
  await saveNoteImageBlob(meta.id, blob);
  return { meta, blob };
}

export async function copyImageBlobToClipboard(blob: Blob): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('Clipboard image write is unsupported');
  }

  let pngBlob: Blob = blob;
  if (blob.type !== 'image/png') {
    const decoded = await decodeBlobForCanvas(blob);
    if (!decoded || decoded.width <= 0 || decoded.height <= 0) {
      decoded?.cleanup();
      throw new Error('Failed to convert image to PNG');
    }
    try {
      const converted = await renderToBlob(decoded, decoded.width, decoded.height, 'image/png');
      if (!converted) {
        throw new Error('PNG conversion returned empty blob');
      }
      pngBlob = converted;
    } finally {
      decoded.cleanup();
    }
  }

  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
}
