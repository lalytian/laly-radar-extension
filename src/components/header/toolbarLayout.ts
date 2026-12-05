import type { Lang } from '../../types/radar';

export const LALY_PORTAL_URL = 'https://lalyvip.com/';
export const LALY_GITHUB_URL = 'https://github.com/lalytian/laly-radar-extension';
export const CATALOG_SEEN_DATE_KEY = 'laly_radar_catalog_seen_date';

/** Returns local YYYY-MM-DD key so catalog click suppression resets cleanly each calendar day. */
export function getCatalogLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isCatalogSeenToday(savedDate: unknown, now = new Date()): boolean {
  return typeof savedDate === 'string' && savedDate === getCatalogLocalDateKey(now);
}

export interface ToolbarLayoutInput {
  rowWidth: number;
  lang: Lang;
  catalogOpen: boolean;
  hasClaimBadge: boolean;
  showTokenTool: boolean;
}

export interface ToolbarLayoutFlags {
  showAccountLabel: boolean;
  showCatalogLabel: boolean;
  showSearchLabel: boolean;
}

/** 根据顶部工具栏实时可用宽度计算各按钮是否展示文字标签，确保窄屏始终单行纯图标不换行。 */
export function computeToolbarLayout({
  rowWidth,
  lang,
  catalogOpen,
  hasClaimBadge,
  showTokenTool,
}: ToolbarLayoutInput): ToolbarLayoutFlags {
  const baseRightWidth =
    22 + // catalog icon
    22 + // pet icon
    22 + // notification bell icon
    (hasClaimBadge ? 38 : 22) + // calendar
    22 + // portal logo
    22 + // github logo
    (showTokenTool ? 24 : 0) + // optional token button + gap
    26 + // lang switch
    22 + // search icon
    22 + // refresh icon
    18; // compact 2px button gaps

  const accountIconWidth = 24;
  const accountLabelExtra = lang === 'zh' ? 46 : 54;
  const catalogLabelExtra = lang === 'zh' ? 56 : 64;
  const searchLabelExtra = lang === 'zh' ? 40 : 50;

  const showCatalogLabel =
    catalogOpen && rowWidth >= baseRightWidth + accountIconWidth + catalogLabelExtra;
  const usedAfterCatalog =
    baseRightWidth + accountIconWidth + (showCatalogLabel ? catalogLabelExtra : 0);
  const showAccountLabel = rowWidth >= usedAfterCatalog + accountLabelExtra;
  const usedAfterAccount = usedAfterCatalog + (showAccountLabel ? accountLabelExtra : 0);
  const showSearchLabel = rowWidth >= usedAfterAccount + searchLabelExtra;

  return {
    showAccountLabel,
    showCatalogLabel,
    showSearchLabel,
  };
}
