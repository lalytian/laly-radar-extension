import jsQR from 'jsqr';
import QRCode from 'qrcode';

export type QrErrorLevel = 'L' | 'M' | 'Q' | 'H';

export async function generateQrDataUrl(
  text: string,
  level: QrErrorLevel = 'M'
): Promise<string> {
  const payload = text.trim();
  if (!payload) return '';
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: level,
    margin: 2,
    width: 240,
    color: { dark: '#1f2937', light: '#ffffff' },
  });
}

export async function generateQrSvg(
  text: string,
  level: QrErrorLevel = 'M'
): Promise<string> {
  const payload = text.trim();
  if (!payload) return '';
  return QRCode.toString(payload, {
    type: 'svg',
    errorCorrectionLevel: level,
    margin: 2,
    width: 240,
    color: { dark: '#1f2937', light: '#ffffff' },
  });
}

function loadBitmapOrImage(blob: Blob): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob).then((bmp) => ({
      width: bmp.width,
      height: bmp.height,
      draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h),
      cleanup: () => bmp.close(),
    }));
  }
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof URL === 'undefined') {
      reject(new Error('Image decoding unavailable'));
      return;
    }
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('Failed to load image'));
    };
    img.src = objUrl;
  });
}

/** Decode a QR code from an image File/Blob using Chrome BarcodeDetector with jsQR canvas fallback. */
export async function decodeQrFromFileOrBlob(blob: Blob): Promise<string | null> {
  try {
    const bdCtor = (globalThis as unknown as {
      BarcodeDetector?: new (opts?: { formats: string[] }) => {
        detect: (src: ImageBitmap) => Promise<Array<{ rawValue?: string }>>;
      };
    }).BarcodeDetector;
    if (bdCtor && typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      try {
        const detector = new bdCtor({ formats: ['qr_code'] });
        const results = await detector.detect(bitmap);
        const value = results.find((r) => typeof r.rawValue === 'string' && r.rawValue.trim())?.rawValue?.trim();
        if (value) return value;
      } finally {
        bitmap.close();
      }
    }
  } catch {
    // Fall through to jsQR canvas decoder
  }

  if (typeof document === 'undefined') return null;
  try {
    const img = await loadBitmapOrImage(blob);
    try {
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      img.draw(ctx, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
      return decoded?.data?.trim() || null;
    } finally {
      img.cleanup();
    }
  } catch {
    return null;
  }
}

export async function readActiveTabUrl(): Promise<string | null> {
  try {
    const tabsApi = (globalThis as unknown as {
      chrome?: { tabs?: { query?: (q: { active: boolean; currentWindow: boolean }) => Promise<Array<{ url?: string }>> } };
    }).chrome?.tabs;
    if (!tabsApi?.query) return null;
    const tabs = await tabsApi.query({ active: true, currentWindow: true });
    const url = tabs?.[0]?.url?.trim() || '';
    return /^https?:\/\//i.test(url) ? url : null;
  } catch {
    return null;
  }
}
