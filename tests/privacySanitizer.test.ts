import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SENSITIVE_QUERY_KEYS,
  isPrivateOrBlockedUrl,
  sanitizeSnapshotUrl,
} from '../src/lib/privacySanitizer';

describe('privacySanitizer — URL filtering and sensitive query stripping', () => {
  it('blocks browser internal, loopback, RFC1918, and CGNAT/Tailscale URLs', () => {
    expect(isPrivateOrBlockedUrl('chrome://extensions')).toBe(true);
    expect(isPrivateOrBlockedUrl('chrome-extension://abcdef/sidepanel.html')).toBe(true);
    expect(isPrivateOrBlockedUrl('file:///C:/Users/demo/secret.html')).toBe(true);
    expect(isPrivateOrBlockedUrl('javascript:alert(1)')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://localhost:8080/dashboard')).toBe(true);
    expect(isPrivateOrBlockedUrl('https://sub.localhost/api')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://nas.local:5000')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://127.0.0.1:3000')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://10.0.0.1/admin')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://172.16.5.4:8000')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://172.31.255.254')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://192.168.1.1/')).toBe(true);
    expect(isPrivateOrBlockedUrl('https://100.70.32.80:8081')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://100.127.255.1')).toBe(true);
    expect(isPrivateOrBlockedUrl('http://[::1]:8080')).toBe(true);
  });

  it('allows public http/https URLs including non-CGNAT 100.x ranges', () => {
    expect(isPrivateOrBlockedUrl('https://lalyvip.com/deal')).toBe(false);
    expect(isPrivateOrBlockedUrl('https://github.com/lalytian/laly-radar-extension')).toBe(false);
    expect(isPrivateOrBlockedUrl('https://100.128.0.1/public')).toBe(false);
    expect(isPrivateOrBlockedUrl('https://172.32.0.1/public')).toBe(false);
  });

  it('strips sensitive query params while preserving non-sensitive params and fragment', () => {
    const dirty =
      'https://dash.cloudflare.com/login?token=secret123&code=abc&page=2&Key=MYKEY#panel';
    const cleaned = sanitizeSnapshotUrl(dirty);
    expect(cleaned).not.toBeNull();
    const parsed = new URL(cleaned!);
    expect(parsed.searchParams.has('token')).toBe(false);
    expect(parsed.searchParams.has('code')).toBe(false);
    expect(parsed.searchParams.has('Key')).toBe(false);
    expect(parsed.searchParams.get('page')).toBe('2');
    expect(parsed.hash).toBe('#panel');

    for (const k of DEFAULT_SENSITIVE_QUERY_KEYS) {
      const u = sanitizeSnapshotUrl(`https://example.com/cb?${k}=xyz&keep=1`);
      expect(new URL(u!).searchParams.has(k)).toBe(false);
      expect(new URL(u!).searchParams.get('keep')).toBe('1');
    }
  });

  it('respects skipPrivateNetworks=false while still rejecting chrome:// and file:// schemes', () => {
    expect(
      sanitizeSnapshotUrl('http://192.168.1.10:3000/?token=abc', {
        skipPrivateNetworks: false,
        stripSensitiveQuery: true,
      })
    ).toBe('http://192.168.1.10:3000/');
    expect(
      sanitizeSnapshotUrl('chrome://settings', {
        skipPrivateNetworks: false,
      })
    ).toBeNull();
  });
});
