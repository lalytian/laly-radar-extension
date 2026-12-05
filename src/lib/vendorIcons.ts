import {
  BUILTIN_VENDOR_ICONS,
  FALLBACK_PALETTES,
  type BuiltinVendorIcon,
  type SvgShape,
} from './vendorIconSvgs';

export { BUILTIN_VENDOR_ICONS, type BuiltinVendorIcon, type SvgShape };

export function extractHostname(url?: string): string {
  const raw = String(url ?? '').trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return '';
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function matchesKeyword(haystack: string, keyword: string): boolean {
  if (!haystack || !keyword) return false;
  const low = haystack.toLowerCase();
  const kw = keyword.toLowerCase();
  if (/^[a-z0-9. ]+$/.test(kw) && kw.length <= 3) {
    const re = new RegExp(`(^|[^a-z0-9])${kw.replace('.', '\\.')}([^a-z0-9]|$)`);
    return re.test(low);
  }
  return low.includes(kw);
}

export function matchBuiltinVendor(
  vendor?: string,
  title?: string,
  url?: string
): BuiltinVendorIcon | null {
  const host = extractHostname(url);
  if (host) {
    for (const item of BUILTIN_VENDOR_ICONS) {
      if (item.domains.some((d) => host === d || host.endsWith(`.${d}`))) {
        return item;
      }
    }
  }

  const cleanVendor = String(vendor ?? '').trim();
  if (cleanVendor) {
    for (const item of BUILTIN_VENDOR_ICONS) {
      if (item.keywords.some((kw) => matchesKeyword(cleanVendor, kw))) {
        return item;
      }
    }
  }

  const cleanTitle = String(title ?? '').trim();
  if (cleanTitle) {
    for (const item of BUILTIN_VENDOR_ICONS) {
      if (item.keywords.some((kw) => matchesKeyword(cleanTitle, kw))) {
        return item;
      }
    }
  }

  return null;
}

export function buildFaviconFallbackUrl(
  url?: string,
  navIconByHost?: Map<string, string>
): string | null {
  const host = extractHostname(url);
  if (!host || !host.includes('.')) return null;
  const navIcon = navIconByHost?.get(host);
  if (navIcon) return navIcon;
  return `https://${host}/favicon.ico`;
}

export function getDeterministicBrandColor(name: string): {
  bg: string;
  fg: string;
  ring: string;
} {
  const s = String(name || 'L').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length];
}
