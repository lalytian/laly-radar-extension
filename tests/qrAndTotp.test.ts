import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const mocked = {
    ...actual,
    useSyncExternalStore: <T>(_sub: unknown, getSnapshot: () => T) => getSnapshot(),
  };
  return { ...mocked, default: mocked };
});

import { KEEP_ALIVE_TAB_IDS } from '../src/store/workspaceSlice';
import { generateQrSvg } from '../src/features/qr-shortlink/qrCodec';
import {
  SHORTLINK_API_URL,
  createEphemeralShortlink,
  validateShortlinkTarget,
} from '../src/features/qr-shortlink/shortlinkClient';
import { QR_SHORTLINK_COPY } from '../src/features/qr-shortlink/qrShortlinkCopy';
import { QrShortlinkView } from '../src/features/qr-shortlink/QrShortlinkView';
import { ShortlinkPanel } from '../src/features/qr-shortlink/ShortlinkPanel';
import {
  cleanBase32Secret,
  computeTotpCode,
  computeTotpFromKeyBytes,
  decodeBase32,
  parseTotpInputLines,
} from '../src/features/totp-calc/totpEngine';
import {
  resetTotpCalcStoreForTest,
  useTotpCalcStore,
} from '../src/features/totp-calc/useTotpCalcStore';
import { TotpCalcView } from '../src/features/totp-calc/TotpCalcView';

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

describe('qr-shortlink & totp-calc static privacy and architecture guardrails', () => {
  it('enforces <400 line modules, zero storage/network in totp-calc, zero persist, and non-keepalive lifecycle', () => {
    const qrFiles = walkFiles(path.join(SRC_DIR, 'features', 'qr-shortlink'), ['.ts', '.tsx']);
    const totpFiles = walkFiles(path.join(SRC_DIR, 'features', 'totp-calc'), ['.ts', '.tsx']);
    expect(qrFiles.length).toBeGreaterThanOrEqual(6);
    expect(totpFiles.length).toBeGreaterThanOrEqual(4);

    for (const file of [...qrFiles, ...totpFiles]) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/).length;
      expect(lines, `${path.relative(ROOT_DIR, file)} exceeds 400 lines (${lines})`).toBeLessThan(400);
      expect(content).not.toMatch(/zustand\/middleware/);
      expect(content).not.toMatch(/\bpersist\s*\(/);
      expect(content).not.toMatch(/\buseTotpCalcStore\s*\(\s*\)/);
    }

    for (const file of totpFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/chrome\.storage|storageSet|storageGet|localStorage|fetch\s*\(/);
    }

    const keepAlive = new Set<string>(KEEP_ALIVE_TAB_IDS);
    expect(keepAlive.has('qr-shortlink')).toBe(false);
    expect(keepAlive.has('totp-calc')).toBe(false);

    const bgFiles = [
      path.join(SRC_DIR, 'background.ts'),
      ...walkFiles(path.join(SRC_DIR, 'background'), ['.ts', '.tsx']),
    ].filter((f) => fs.existsSync(f));
    for (const bg of bgFiles) {
      const text = fs.readFileSync(bg, 'utf8');
      expect(text).not.toMatch(/qr-shortlink|totp-calc|shortlink/);
    }
  });
});

describe('totpEngine RFC 6238 vectors & batch parsing', () => {
  beforeEach(() => {
    resetTotpCalcStoreForTest();
  });

  afterEach(() => {
    resetTotpCalcStoreForTest();
  });

  it('matches official RFC 6238 SHA-1, SHA-256, and SHA-512 test vectors', async () => {
    const enc = new TextEncoder();
    const kSha1 = enc.encode('12345678901234567890');
    const kSha256 = enc.encode('12345678901234567890123456789012');
    const kSha512 = enc.encode('1234567890123456789012345678901234567890123456789012345678901234');

    expect((await computeTotpFromKeyBytes(kSha1, 8, 30, 'SHA-1', 59 * 1000)).code).toBe('94287082');
    expect((await computeTotpFromKeyBytes(kSha1, 8, 30, 'SHA-1', 1111111109 * 1000)).code).toBe('07081804');
    expect((await computeTotpFromKeyBytes(kSha1, 8, 30, 'SHA-1', 1234567890 * 1000)).code).toBe('89005924');

    expect((await computeTotpFromKeyBytes(kSha256, 8, 30, 'SHA-256', 59 * 1000)).code).toBe('46119246');
    expect((await computeTotpFromKeyBytes(kSha256, 8, 30, 'SHA-256', 1111111109 * 1000)).code).toBe('68084774');
    expect((await computeTotpFromKeyBytes(kSha256, 8, 30, 'SHA-256', 1234567890 * 1000)).code).toBe('91819424');

    expect((await computeTotpFromKeyBytes(kSha512, 8, 30, 'SHA-512', 59 * 1000)).code).toBe('90693936');
    expect((await computeTotpFromKeyBytes(kSha512, 8, 30, 'SHA-512', 1111111109 * 1000)).code).toBe('25091201');
    expect((await computeTotpFromKeyBytes(kSha512, 8, 30, 'SHA-512', 1111111111 * 1000)).code).toBe('99943326');
    expect((await computeTotpFromKeyBytes(kSha512, 8, 30, 'SHA-512', 1234567890 * 1000)).code).toBe('93441116');

    // End-to-end Base32 check for ASCII "12345678901234567890"
    expect(cleanBase32Secret(' gezd gnbv-gy3t qojq gezd gnbv gy3t qojq== ')).toBe(
      'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
    );
    expect(decodeBase32('JBSWY3DPEHPK3PXP')).toHaveLength(10);
    const computed = await computeTotpCode(
      {
        id: 't1',
        label: 'RFC',
        secret: 'GEZD GNBV GY3T QOJQ GEZD GNBV GY3T QOJQ',
        digits: 8,
        period: 30,
        algorithm: 'SHA-1',
      },
      59 * 1000
    );
    expect(computed.code).toBe('94287082');
    expect(computed.remainingSec).toBe(1);
  });

  it('parses single keys, batch lines, otpauth://totp URIs, and flags HOTP cleanly', () => {
    const specs = parseTotpInputLines(
      [
        'GitHub | jbsw y3dp ehpk 3pxp',
        'otpauth://totp/Cloudflare:ops@example.com?secret=GEZDGNBVGY3TQOJQ&digits=8&period=60&algorithm=SHA256',
        'otpauth://hotp/Legacy?secret=JBSWY3DPEHPK3PXP',
      ].join('\n'),
      { digits: 6, period: 30, algorithm: 'SHA-1' }
    );
    expect(specs).toHaveLength(3);
    expect(specs[0].label).toBe('GitHub');
    expect(specs[0].secret).toBe('JBSWY3DPEHPK3PXP');
    expect(specs[1].digits).toBe(8);
    expect(specs[1].period).toBe(60);
    expect(specs[1].algorithm).toBe('SHA-256');
    expect(specs[2].error).toBe('UNSUPPORTED_OTP');
  });
});

describe('qrCodec, shortlinkClient & bilingual SSR smoke renders', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetTotpCalcStoreForTest();
  });

  it('generates SVG QR codes, validates SSRF targets, and handles shortlink 201 / 404 / 429', async () => {
    const svg = await generateQrSvg('https://lalyvip.com/', 'M');
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');

    expect(validateShortlinkTarget('https://example.com/deal')).toEqual({
      ok: true,
      url: 'https://example.com/deal',
    });
    expect(validateShortlinkTarget('http://127.0.0.1:8080/admin')).toEqual({
      ok: false,
      reason: 'private_host',
    });
    expect(validateShortlinkTarget('http://localhost/test')).toEqual({
      ok: false,
      reason: 'private_host',
    });
    expect(validateShortlinkTarget('javascript:alert(1)')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(validateShortlinkTarget('https://lalyvip.com/deals')).toEqual({
      ok: false,
      reason: 'self_domain',
    });
    expect(validateShortlinkTarget('https://halo.lalyvip.com/post/1')).toEqual({
      ok: false,
      reason: 'self_domain',
    });
    expect(validateShortlinkTarget('https://s.lalyvip.com/abc')).toEqual({
      ok: false,
      reason: 'self_domain',
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          ok: true,
          data: {
            code: 'k9Pm2xQ',
            short_url: 'https://lalyvip.com/s/k9Pm2xQ',
            target_url: 'https://example.com/deal',
            ttl_sec: 3600,
            max_clicks: 1,
            expires_at: '2026-12-05T13:15:00Z',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => null,
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ ok: false, error: { code: 'RATE_LIMITED', message: 'slow down', retry_after: 45 } }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ ok: false, error: { code: 'UNAUTHORIZED', message: 'sign in required' } }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const okRes = await createEphemeralShortlink({
      url: 'https://example.com/deal',
      ttlSec: 3600,
      maxClicks: 1,
      accessToken: 'jwt-123',
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) expect(okRes.item.shortUrl).toBe('https://lalyvip.com/s/k9Pm2xQ');
    expect(fetchMock).toHaveBeenCalledWith(
      SHORTLINK_API_URL,
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer jwt-123' }),
      })
    );

    const pendingRes = await createEphemeralShortlink({ url: 'https://example.com/deal', ttlSec: 300, maxClicks: 0 });
    expect(pendingRes).toEqual(expect.objectContaining({ ok: false, code: 'BACKEND_NOT_READY' }));

    const rateRes = await createEphemeralShortlink({ url: 'https://example.com/deal', ttlSec: 300, maxClicks: 0 });
    expect(rateRes).toEqual(expect.objectContaining({ ok: false, code: 'RATE_LIMITED', retryAfter: 45 }));

    const unauthRes = await createEphemeralShortlink({ url: 'https://example.com/deal', ttlSec: 300, maxClicks: 0 });
    expect(unauthRes).toEqual(expect.objectContaining({ ok: false, code: 'UNAUTHORIZED' }));
  });

  it('renders QrShortlinkView, ShortlinkPanel login prompt, and TotpCalcView cleanly in zh and en SSR', () => {
    const qrZh = renderToStaticMarkup(
      React.createElement(QrShortlinkView, {
        lang: 'zh',
        signedIn: false,
        getAccessToken: async () => undefined,
        onOpenTotpTab: () => undefined,
      })
    );
    expect(qrZh).toContain('data-testid="qr-shortlink-view"');
    expect(qrZh).toContain('qr-shortlink-subtab-qr');
    expect(qrZh).toContain('qr-shortlink-subtab-shortlink');

    const guestShortHtml = renderToStaticMarkup(
      React.createElement(ShortlinkPanel, {
        lang: 'zh',
        signedIn: false,
        copy: QR_SHORTLINK_COPY.zh,
        getAccessToken: async () => undefined,
        onLogin: () => undefined,
        onSendToQr: () => undefined,
      })
    );
    expect(guestShortHtml).toContain('data-testid="shortlink-login-banner"');
    expect(guestShortHtml).toContain('data-testid="shortlink-login-cta"');

    const userShortHtml = renderToStaticMarkup(
      React.createElement(ShortlinkPanel, {
        lang: 'zh',
        signedIn: true,
        copy: QR_SHORTLINK_COPY.zh,
        getAccessToken: async () => 'jwt',
        onLogin: () => undefined,
        onSendToQr: () => undefined,
      })
    );
    expect(userShortHtml).not.toContain('data-testid="shortlink-login-banner"');

    useTotpCalcStore.getState().setRawInput('JBSWY3DPEHPK3PXP');
    const totpEn = renderToStaticMarkup(React.createElement(TotpCalcView, { lang: 'en' }));
    expect(totpEn).toContain('data-testid="totp-calc-view"');
    expect(totpEn).toContain('data-testid="totp-zero-storage-banner"');
    expect(totpEn).toContain('JBSWY3DPEHPK3PXP');
  });
});
