import type { BenefitKindFilter } from '../adapters/aiGuide';
import { sortBlogCards } from '../adapters/blog';
import { isDealsPagedSubTab, matchesDealFilter, sortDealCards } from '../adapters/deals';
import { matchesNavTokens } from '../adapters/goNav';
import { normalizeSearch } from '../lib/format';
import type { BlogSortMode, DealSortMode, MainTabId, RadarCard } from '../types/radar';

export interface CardFilterInput {
  activeTab: MainTabId;
  subTabs: Record<MainTabId, string>;
  currentPoolCards: RadarCard[];
  dealsPagedQuerySignature?: string;
  dealsCluesQuerySig: string;
  rawPoolQuerySignature?: string;
  rawPoolQuerySig: string;
  debouncedDealQuery: string;
  goBoardCards?: RadarCard[];
  quickFilter: string;
  dealCategory: string;
  dealSort: DealSortMode;
  aiBenefitKind: BenefitKindFilter;
  aiBoard: string;
  aiRecOnly: boolean;
  aiNoCardOnly: boolean;
  aiFreeOnly: boolean;
  cloudKind: string;
  cloudStatus: string;
  vpsCnRenewSame: boolean;
  vpsCnOldUserOk: boolean;
  cloudProvisionType: string;
  cloudGate: string;
  cloudZeroTrap: boolean;
  cloudCnAccess: boolean;
  cloudNoKeepalive: boolean;
  cloudCommercial: boolean;
  navTag: string;
  navFavFolder: string;
  blogCategory: string;
  blogTag: string;
  blogSort: BlogSortMode;
  resetProduct: string;
  resetStatus: string;
}

export function filterCardsForTab(input: CardFilterInput): RadarCard[] {
  const {
    activeTab,
    subTabs,
    currentPoolCards,
    dealsPagedQuerySignature,
    dealsCluesQuerySig,
    rawPoolQuerySignature,
    rawPoolQuerySig,
    debouncedDealQuery,
    goBoardCards,
    quickFilter,
    dealCategory,
    dealSort,
    aiBenefitKind,
    aiBoard,
    aiRecOnly,
    aiNoCardOnly,
    aiFreeOnly,
    cloudKind,
    cloudStatus,
    vpsCnRenewSame,
    vpsCnOldUserOk,
    cloudProvisionType,
    cloudGate,
    cloudZeroTrap,
    cloudCnAccess,
    cloudNoKeepalive,
    cloudCommercial,
    navTag,
    navFavFolder,
    blogCategory,
    blogTag,
    blogSort,
    resetProduct,
    resetStatus,
  } = input;

  const q = normalizeSearch(quickFilter);
  const sub = subTabs[activeTab];

  if (
    activeTab === 'deals' &&
    isDealsPagedSubTab(sub) &&
    dealsPagedQuerySignature === dealsCluesQuerySig
  ) {
    const serverFiltered =
      q && q !== debouncedDealQuery
        ? currentPoolCards.filter((card) => card.searchText.includes(q))
        : currentPoolCards;
    return dealSort === 'expires'
      ? sortDealCards(serverFiltered, 'expires')
      : serverFiltered;
  }

  if (
    activeTab === 'deals' &&
    sub === 'raw' &&
    rawPoolQuerySignature === rawPoolQuerySig
  ) {
    return currentPoolCards;
  }

  if (activeTab === 'nav' && sub === 'go' && !q) {
    return goBoardCards ?? [];
  }

  const filtered = currentPoolCards.filter((card) => {
    if (activeTab === 'deals') {
      if (sub !== 'raw' && !matchesDealFilter(card, sub, dealCategory)) {
        return false;
      }
    } else if (activeTab === 'ai-cn' || activeTab === 'ai-global') {
      if (sub === 'benefits' && aiBenefitKind !== 'all') {
        if (aiBenefitKind === 'daily' && !card.filterKeys.daily) return false;
        if (aiBenefitKind !== 'daily' && card.filterKeys.kind !== aiBenefitKind) return false;
      }
      if (aiBoard !== 'all' && !(card.filterKeys.boards ?? []).includes(aiBoard)) return false;
      if (aiRecOnly && !card.filterKeys.rec) return false;
      if (activeTab === 'ai-global' && aiNoCardOnly && !card.filterKeys.noCard) return false;
      if (sub === 'pricing' && aiFreeOnly && !card.filterKeys.hasFree) return false;
    } else if (activeTab === 'cloud-cn') {
      if (cloudKind !== 'all' && card.filterKeys.kind !== cloudKind) return false;
      if (cloudStatus !== 'all' && card.filterKeys.status !== cloudStatus) return false;
      if (vpsCnRenewSame && !card.filterKeys.renewSame) return false;
      if (vpsCnOldUserOk && !card.filterKeys.oldUserOk) return false;
    } else if (activeTab === 'cloud-global') {
      if (sub === 'forever') {
        if (card.filterKeys.kind !== 'forever' && card.filterKeys.kind !== 'allowance') return false;
      } else if (sub === 'trial') {
        if (card.filterKeys.kind !== 'trial' && card.filterKeys.kind !== 'credit') return false;
      }
      if (cloudProvisionType !== 'all' && card.filterKeys.provisionType !== cloudProvisionType) return false;
      if (cloudGate !== 'all' && card.filterKeys.gate !== cloudGate) return false;
      if (cloudKind !== 'all' && card.filterKeys.kind !== cloudKind) return false;
      if (cloudZeroTrap && !card.filterKeys.zeroTrap) return false;
      if (cloudCnAccess && !card.filterKeys.cnAccess) return false;
      if (cloudNoKeepalive && !card.filterKeys.noKeepalive) return false;
      if (cloudCommercial && !card.filterKeys.commercial) return false;
    } else if (activeTab === 'nav') {
      if (sub === 'favs') {
        if (navFavFolder !== 'all' && card.filterKeys.category !== navFavFolder) {
          return false;
        }
      } else if (sub !== 'go' && navTag !== 'all' && !(card.filterKeys.tags ?? []).includes(navTag)) {
        return false;
      }
      return matchesNavTokens(card.searchText, quickFilter);
    } else if (activeTab === 'blog') {
      if (blogCategory !== 'all' && !(card.filterKeys.boards ?? []).includes(blogCategory)) {
        return false;
      }
      if (blogTag !== 'all' && !(card.filterKeys.tags ?? []).includes(blogTag)) {
        return false;
      }
    } else if (activeTab === 'reset') {
      if (resetProduct !== 'all' && card.filterKeys.category !== resetProduct) return false;
      if (resetStatus !== 'all' && card.filterKeys.status !== resetStatus) return false;
    }

    if (q && !card.searchText.includes(q)) return false;
    return true;
  });

  if (activeTab === 'deals' && sub !== 'raw') {
    return sortDealCards(filtered, dealSort);
  }
  if (activeTab === 'blog') {
    return sortBlogCards(filtered, blogSort);
  }
  return filtered;
}
