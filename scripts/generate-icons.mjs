import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const SIZES = [16, 32, 48, 128];
const BASE_SIZE = 256;
const ROOT = path.resolve(import.meta.dirname, '..');
const LOGO_SVG = path.join(ROOT, 'public', 'logo.svg');
const OUT_DIR = path.join(ROOT, 'public', 'icons');

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No local Chrome/Edge binary found to rasterize public/logo.svg');
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgba(buf) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  if (colorType !== 6 && colorType !== 2) {
    throw new Error(`Unsupported PNG colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * 4);

  let inPos = 0;
  const prevRow = Buffer.alloc(stride);
  const curRow = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    for (let i = 0; i < stride; i++) {
      const x = raw[inPos++];
      const a = i >= bpp ? curRow[i - bpp] : 0;
      const b = prevRow[i];
      const c = i >= bpp ? prevRow[i - bpp] : 0;
      let val = x;
      if (filter === 1) val = (x + a) & 0xff;
      else if (filter === 2) val = (x + b) & 0xff;
      else if (filter === 3) val = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (x + paeth(a, b, c)) & 0xff;
      curRow[i] = val;
    }
    curRow.copy(prevRow);
    for (let x = 0; x < width; x++) {
      const sIdx = x * bpp;
      const dIdx = (y * width + x) * 4;
      pixels[dIdx] = curRow[sIdx];
      pixels[dIdx + 1] = curRow[sIdx + 1];
      pixels[dIdx + 2] = curRow[sIdx + 2];
      pixels[dIdx + 3] = bpp === 4 ? curRow[sIdx + 3] : 255;
    }
  }
  return { width, height, rgba: pixels };
}

function cropTopLeft(src, size) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const sOff = y * src.width * 4;
    const dOff = y * size * 4;
    src.rgba.copy(out, dOff, sOff, sOff + size * 4);
  }
  return out;
}

function downsampleRgba(srcRgba, srcSize, dstSize) {
  if (srcSize === dstSize) return srcRgba;
  const out = Buffer.alloc(dstSize * dstSize * 4);
  const scale = srcSize / dstSize;
  for (let dy = 0; dy < dstSize; dy++) {
    const sy0 = dy * scale;
    const sy1 = (dy + 1) * scale;
    for (let dx = 0; dx < dstSize; dx++) {
      const sx0 = dx * scale;
      const sx1 = (dx + 1) * scale;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let weightSum = 0;

      const yStart = Math.floor(sy0);
      const yEnd = Math.min(srcSize - 1, Math.floor(sy1 - 1e-6));
      const xStart = Math.floor(sx0);
      const xEnd = Math.min(srcSize - 1, Math.floor(sx1 - 1e-6));

      for (let sy = yStart; sy <= yEnd; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        for (let sx = xStart; sx <= xEnd; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          const w = wx * wy;
          const idx = (sy * srcSize + sx) * 4;
          const sa = srcRgba[idx + 3] / 255;
          r += srcRgba[idx] * sa * w;
          g += srcRgba[idx + 1] * sa * w;
          b += srcRgba[idx + 2] * sa * w;
          a += sa * w;
          weightSum += w;
        }
      }
      const dIdx = (dy * dstSize + dx) * 4;
      const avgA = weightSum > 0 ? a / weightSum : 0;
      if (avgA > 0.001) {
        out[dIdx] = Math.round(r / a);
        out[dIdx + 1] = Math.round(g / a);
        out[dIdx + 2] = Math.round(b / a);
        out[dIdx + 3] = Math.round(Math.min(1, avgA) * 255);
      }
    }
  }
  return out;
}

const svgContent = fs.readFileSync(LOGO_SVG, 'utf8');
const browser = findBrowser();
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laly-icon-'));
const htmlPath = path.join(tmpDir, 'render.html');
const rawShotPath = path.join(tmpDir, 'raw.png');
const userDataDir = path.join(tmpDir, 'profile');

try {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
    svg { display: block; width: ${BASE_SIZE}px; height: ${BASE_SIZE}px; }
  </style></head><body>${svgContent}</body></html>`;
  fs.writeFileSync(htmlPath, html, 'utf8');

  execFileSync(browser, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--default-background-color=00000000',
    `--user-data-dir=${userDataDir}`,
    '--window-size=600,600',
    `--screenshot=${rawShotPath}`,
    `file:///${htmlPath.replace(/\\/g, '/')}`,
  ], { stdio: 'ignore' });

  const decoded = decodePngRgba(fs.readFileSync(rawShotPath));
  if (decoded.width < BASE_SIZE || decoded.height < BASE_SIZE) {
    throw new Error(`Screenshot smaller than ${BASE_SIZE}px: ${decoded.width}x${decoded.height}`);
  }
  const masterRgba = cropTopLeft(decoded, BASE_SIZE);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const size of SIZES) {
    const resized = downsampleRgba(masterRgba, BASE_SIZE, size);
    const outFile = path.join(OUT_DIR, `icon${size}.png`);
    fs.writeFileSync(outFile, encodePng(size, size, resized));
  }
  console.log('Rasterized official logo.svg into PNG icons at', OUT_DIR);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
