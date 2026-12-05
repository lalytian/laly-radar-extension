export type TotpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';

export interface TotpEntrySpec {
  id: string;
  label: string;
  secret: string;
  digits: 6 | 8;
  period: 30 | 60;
  algorithm: TotpAlgorithm;
  error?: 'INVALID_BASE32' | 'UNSUPPORTED_OTP';
}

export interface TotpComputedResult {
  spec: TotpEntrySpec;
  code: string;
  nextCode: string;
  remainingSec: number;
  error?: string;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function cleanBase32Secret(raw: string): string {
  return raw.replace(/[\s-]+/g, '').replace(/=+$/g, '').toUpperCase();
}

export function decodeBase32(rawSecret: string): Uint8Array {
  const clean = cleanBase32Secret(rawSecret);
  if (!clean) throw new Error('INVALID_BASE32');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) throw new Error('INVALID_BASE32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  if (bytes.length === 0) throw new Error('INVALID_BASE32');
  return new Uint8Array(bytes);
}

function normalizeAlgorithm(raw: string | null | undefined): TotpAlgorithm {
  const upper = (raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (upper === 'SHA256') return 'SHA-256';
  if (upper === 'SHA512') return 'SHA-512';
  return 'SHA-1';
}

export function parseOtpAuthUri(
  uri: string,
  defaults: { digits: 6 | 8; period: 30 | 60; algorithm: TotpAlgorithm },
  idx = 0
): TotpEntrySpec | null {
  try {
    const url = new URL(uri.trim());
    if (url.protocol !== 'otpauth:') return null;
    if (url.hostname.toLowerCase() !== 'totp') {
      return {
        id: `totp-${idx}`,
        label: decodeURIComponent(url.pathname.replace(/^\/+/, '')) || 'OTP',
        secret: '',
        digits: defaults.digits,
        period: defaults.period,
        algorithm: defaults.algorithm,
        error: 'UNSUPPORTED_OTP',
      };
    }
    const rawLabel = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const issuer = url.searchParams.get('issuer')?.trim() || '';
    const label = rawLabel || issuer || `TOTP #${idx + 1}`;
    const secret = cleanBase32Secret(url.searchParams.get('secret') || '');
    const digitsParam = Number(url.searchParams.get('digits'));
    const periodParam = Number(url.searchParams.get('period'));
    const digits: 6 | 8 = digitsParam === 8 ? 8 : 6;
    const period: 30 | 60 = periodParam === 60 ? 60 : 30;
    const algorithm = normalizeAlgorithm(url.searchParams.get('algorithm'));
    return {
      id: `totp-${idx}`,
      label,
      secret,
      digits,
      period,
      algorithm,
    };
  } catch {
    return null;
  }
}

/**
 * Parse single or multi-line batch inputs:
 * - Raw Base32: "JBSW Y3DP EHPK 3PXP"
 * - Tagged line: "GitHub | JBSWY3DPEHPK3PXP" or "Cloudflare: JBSW..."
 * - Full otpauth URI: "otpauth://totp/..."
 */
export function parseTotpInputLines(
  rawInput: string,
  defaults: { digits: 6 | 8; period: 30 | 60; algorithm: TotpAlgorithm }
): TotpEntrySpec[] {
  const lines = rawInput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: TotpEntrySpec[] = [];

  lines.forEach((line, idx) => {
    if (/^otpauth:\/\//i.test(line)) {
      const parsed = parseOtpAuthUri(line, defaults, idx);
      if (parsed) out.push(parsed);
      return;
    }

    const sepMatch = line.match(/^([^|:]{1,40})\s*[|:]\s*(.+)$/);
    const label = sepMatch ? sepMatch[1].trim() : lines.length === 1 ? 'TOTP' : `Key #${idx + 1}`;
    const secretRaw = sepMatch ? sepMatch[2].trim() : line;
    const secret = cleanBase32Secret(secretRaw);
    out.push({
      id: `totp-${idx}`,
      label,
      secret,
      digits: defaults.digits,
      period: defaults.period,
      algorithm: defaults.algorithm,
    });
  });

  return out;
}

async function generateHotpForCounter(
  keyBytes: Uint8Array,
  counter: number,
  digits: 6 | 8,
  algorithm: TotpAlgorithm
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto subtle unavailable');
  const keyBuf = keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer;
  const cryptoKey = await subtle.importKey(
    'raw',
    keyBuf,
    { name: 'HMAC', hash: { name: algorithm } },
    false,
    ['sign']
  );
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const sig = new Uint8Array(await subtle.sign('HMAC', cryptoKey, counterBuf));
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return (binary % mod).toString().padStart(digits, '0');
}

/**
 * Compute RFC 6238 current & next-window TOTP codes in memory using raw UTF-8/Base32 bytes.
 */
export async function computeTotpFromKeyBytes(
  keyBytes: Uint8Array,
  digits: 6 | 8,
  period: number,
  algorithm: TotpAlgorithm,
  nowMs = Date.now()
): Promise<{ code: string; nextCode: string; remainingSec: number }> {
  const nowSec = Math.floor(nowMs / 1000);
  const counter = Math.floor(nowSec / period);
  const remainingSec = period - (nowSec % period);
  const [code, nextCode] = await Promise.all([
    generateHotpForCounter(keyBytes, counter, digits, algorithm),
    generateHotpForCounter(keyBytes, counter + 1, digits, algorithm),
  ]);
  return { code, nextCode, remainingSec };
}

export async function computeTotpCode(
  spec: TotpEntrySpec,
  nowMs = Date.now()
): Promise<TotpComputedResult> {
  if (spec.error) {
    return { spec, code: '', nextCode: '', remainingSec: spec.period, error: spec.error };
  }
  try {
    const keyBytes = decodeBase32(spec.secret);
    const { code, nextCode, remainingSec } = await computeTotpFromKeyBytes(
      keyBytes,
      spec.digits,
      spec.period,
      spec.algorithm,
      nowMs
    );
    return { spec, code, nextCode, remainingSec };
  } catch (err) {
    return {
      spec,
      code: '',
      nextCode: '',
      remainingSec: spec.period,
      error: err instanceof Error ? err.message : 'INVALID_BASE32',
    };
  }
}
