const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'access_token',
  'refresh_token',
  'id_token',
  'code',
  'key',
  'api_key',
  'secret',
  'sig',
  'signature',
  'session',
  'auth',
  'password',
]);

export const DEFAULT_SENSITIVE_QUERY_KEYS: readonly string[] = Array.from(SENSITIVE_QUERY_KEYS);

export interface SnapshotSanitizeOptions {
  skipPrivateNetworks?: boolean;
  stripSensitiveQuery?: boolean;
}

function parseIpv4Octets(hostname: string): [number, number, number, number] | null {
  const m = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const nums = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isPrivateOrReservedIp(hostname: string): boolean {
  const cleanHost = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!cleanHost) return true;

  if (cleanHost === '::1' || cleanHost === '::' || cleanHost.startsWith('fe80:') || cleanHost.startsWith('fc') || cleanHost.startsWith('fd')) {
    return true;
  }

  const ipv4 = parseIpv4Octets(cleanHost);
  if (!ipv4) return false;
  const [a, b] = ipv4;

  // 0.0.0.0/8, 127.0.0.0/8, 10.0.0.0/8
  if (a === 0 || a === 127 || a === 10) return true;
  // 169.254.0.0/16 (link-local)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true;
  // 100.64.0.0/10 (CGNAT / Tailscale 100.x)
  if (a === 100 && b >= 64 && b <= 127) return true;

  return false;
}

/**
 * Returns true if the URL is a browser-internal scheme, local host, or private/CGNAT IP
 * that must not leave the device during cloud snapshot sync.
 */
export function isPrivateOrBlockedUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (proto !== 'http:' && proto !== 'https:') {
      return true;
    }
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (!host) return true;
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return true;
    }
    if (isPrivateOrReservedIp(host)) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Sanitizes a URL before uploading to cloud snapshots:
 * 1) Always drops non-http(s) URLs.
 * 2) Optionally skips localhost / *.local / RFC1918 / Tailscale 100.64/10 URLs (default true).
 * 3) Optionally strips sensitive query parameters (default true).
 */
export function sanitizeSnapshotUrl(
  rawUrl: string,
  opts: SnapshotSanitizeOptions = {}
): string | null {
  const skipPrivate = opts.skipPrivateNetworks ?? true;
  const stripSensitive = opts.stripSensitiveQuery ?? true;

  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const proto = parsed.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') {
    return null;
  }
  if (skipPrivate && isPrivateOrBlockedUrl(parsed.href)) {
    return null;
  }

  if (stripSensitive && parsed.searchParams) {
    const keys = Array.from(parsed.searchParams.keys());
    let mutated = false;
    for (const k of keys) {
      if (SENSITIVE_QUERY_KEYS.has(k.trim().toLowerCase())) {
        parsed.searchParams.delete(k);
        mutated = true;
      }
    }
    if (mutated) {
      return parsed.toString();
    }
  }

  return parsed.toString();
}
