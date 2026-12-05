import { useMemo } from 'react';
import type { AiSubTab, BenefitKindFilter } from '../adapters/aiGuide';
import type { FilterTogglePill, SubTabOption } from '../components/FilterControls';
import { t } from '../lib/i18n';
import type { FilterChip, Lang, MainTabId } from '../types/radar';
import type { FilterConfig } from './types';
import type { AppDataSlotsController } from './useAppDataSlots';
import type { AppFiltersController } from './useAppFilters';

export interface UseGuideFilterConfigOptions {
  lang: Lang;
  activeTab: MainTabId;
  sub: string;
  filters: AppFiltersController;
  dataSlots: AppDataSlotsController;
  onSelectSubTab: (sub: string) => void;
}

export function useGuideFilterConfig({
  lang,
  activeTab,
  sub,
  filters,
  dataSlots,
  onSelectSubTab,
}: UseGuideFilterConfigOptions): FilterConfig {
  const { aiCn, aiGlobal, cloudCn, cloudGlobal } = dataSlots;
  const {
    aiBenefitKind,
    setAiBenefitKind,
    aiBoard,
    setAiBoard,
    aiRecOnly,
    setAiRecOnly,
    aiNoCardOnly,
    setAiNoCardOnly,
    aiFreeOnly,
    setAiFreeOnly,
    cloudKind,
    setCloudKind,
    cloudStatus,
    setCloudStatus,
    vpsCnRenewSame,
    setVpsCnRenewSame,
    vpsCnOldUserOk,
    setVpsCnOldUserOk,
    cloudProvisionType,
    setCloudProvisionType,
    cloudGate,
    setCloudGate,
    cloudZeroTrap,
    setCloudZeroTrap,
    cloudCnAccess,
    setCloudCnAccess,
    cloudNoKeepalive,
    setCloudNoKeepalive,
    cloudCommercial,
    setCloudCommercial,
  } = filters;

  return useMemo(() => {
    if (activeTab === 'ai-cn' || activeTab === 'ai-global') {
      const data = activeTab === 'ai-cn' ? aiCn.data : aiGlobal.data;
      const aiSub = (sub as AiSubTab) || 'benefits';
      const subTabsList: SubTabOption[] = [
        { key: 'benefits', label: lang === 'zh' ? '福利' : 'Benefits', count: data?.benefits.length },
        {
          key: 'activities',
          label: lang === 'zh' ? '活动' : 'Promos',
          count: data?.activities.length,
        },
        { key: 'pricing', label: lang === 'zh' ? '价格' : 'Pricing', count: data?.pricing.length },
      ];
      const benefitKindChips: FilterChip[] = data
        ? [
            {
              key: 'daily',
              label: lang === 'zh' ? '每日可领' : 'Daily',
              count: data.benefitCounts.daily,
            },
            {
              key: 'free',
              label: lang === 'zh' ? '免费额度' : 'Free Tier',
              count: data.benefitCounts.free,
            },
            {
              key: 'new',
              label: lang === 'zh' ? '新客福利' : 'New User',
              count: data.benefitCounts.new,
            },
            {
              key: 'education',
              label: lang === 'zh' ? '教育福利' : 'Education',
              count: data.benefitCounts.education,
            },
          ]
        : [];
      const boards = data?.boardChips[aiSub] ?? [];
      const aiToggles: FilterTogglePill[] = [
        {
          key: 'rec',
          label: lang === 'zh' ? '★★ 仅看强推' : '★★ Top Picks',
          active: aiRecOnly,
          testId: 'ai-toggle-rec',
          onToggle: () => setAiRecOnly((v) => !v),
        },
      ];
      if (activeTab === 'ai-global') {
        aiToggles.push({
          key: 'nocard',
          label: lang === 'zh' ? '💳 免绑卡' : '💳 No Card',
          active: aiNoCardOnly,
          testId: 'ai-toggle-nocard',
          onToggle: () => setAiNoCardOnly((v) => !v),
        });
      }
      if (aiSub === 'pricing') {
        aiToggles.push({
          key: 'free',
          label: lang === 'zh' ? '🎁 含免费档' : '🎁 Has Free Tier',
          active: aiFreeOnly,
          testId: 'ai-toggle-free',
          onToggle: () => setAiFreeOnly((v) => !v),
        });
      }

      return {
        subTabs: subTabsList,
        activeSubTab: aiSub,
        onSelectSubTab,
        primaryChips: aiSub === 'benefits' ? benefitKindChips : boards,
        activePrimary: aiSub === 'benefits' ? aiBenefitKind : aiBoard,
        onSelectPrimary: (k: string) =>
          aiSub === 'benefits' ? setAiBenefitKind(k as BenefitKindFilter) : setAiBoard(k),
        primaryAllLabel: aiSub === 'benefits' ? t(lang, 'allBenefits') : t(lang, 'allBoards'),
        primaryAllCount:
          aiSub === 'benefits'
            ? data?.benefitCounts.all
            : aiSub === 'activities'
              ? data?.activities.length
              : data?.pricing.length,
        secondaryChips: aiSub === 'benefits' ? boards : undefined,
        activeSecondary: aiBoard,
        onSelectSecondary: setAiBoard,
        secondaryLabel: t(lang, 'boardPrefix'),
        togglePills: aiToggles,
        quickPlaceholder: t(lang, 'quickPlaceholderAi'),
      };
    }

    if (activeTab === 'cloud-cn') {
      const data = cloudCn.data;
      const vpsToggles: FilterTogglePill[] = [
        {
          key: 'renewSame',
          label: lang === 'zh' ? '✓ 仅看续费同价/免费' : '✓ Same Renew / Free',
          active: vpsCnRenewSame,
          testId: 'vps-cn-toggle-renew-same',
          onToggle: () => setVpsCnRenewSame((v) => !v),
        },
        {
          key: 'oldUserOk',
          label: lang === 'zh' ? '✓ 老客可买' : '✓ Old User OK',
          active: vpsCnOldUserOk,
          testId: 'vps-cn-toggle-old-user',
          onToggle: () => setVpsCnOldUserOk((v) => !v),
        },
      ];
      return {
        subTabs: [
          {
            key: 'all',
            label: lang === 'zh' ? '国内 VPS · 特惠与白嫖' : 'CN VPS & Cloud',
            count: data?.totalCount,
          },
        ],
        activeSubTab: 'all',
        primaryChips: data?.freeKindChips ?? [],
        activePrimary: cloudKind,
        onSelectPrimary: setCloudKind,
        primaryAllLabel: t(lang, 'allTypes'),
        primaryAllCount: data?.totalCount,
        secondaryChips: data?.statusChips ?? [],
        activeSecondary: cloudStatus,
        onSelectSecondary: setCloudStatus,
        secondaryLabel: t(lang, 'statusPrefix'),
        togglePills: vpsToggles,
        quickPlaceholder: t(lang, 'quickPlaceholderCloud'),
      };
    }

    const data = cloudGlobal.data;
    const cloudSub = sub === 'forever' || sub === 'trial' ? sub : 'all';
    const typeChips =
      data?.typeChips && data.typeChips.length > 0 ? data.typeChips : data?.freeKindChips ?? [];
    const usingTypes = Boolean(data?.typeChips && data.typeChips.length > 0);
    const cloudToggles: FilterTogglePill[] = [
      {
        key: 'zeroTrap',
        label: lang === 'zh' ? '🛡️ 零反撸' : '🛡️ Zero-Trap',
        active: cloudZeroTrap,
        testId: 'cloud-toggle-zero-trap',
        onToggle: () => setCloudZeroTrap((v) => !v),
      },
      {
        key: 'cnAccess',
        label: lang === 'zh' ? '✓ 国内直连' : '✓ CN Direct',
        active: cloudCnAccess,
        testId: 'cloud-toggle-cn-access',
        onToggle: () => setCloudCnAccess((v) => !v),
      },
      {
        key: 'noKeepalive',
        label: lang === 'zh' ? '✓ 无需保活' : '✓ No Keepalive',
        active: cloudNoKeepalive,
        testId: 'cloud-toggle-no-keepalive',
        onToggle: () => setCloudNoKeepalive((v) => !v),
      },
      {
        key: 'commercial',
        label: lang === 'zh' ? '✓ 允许商用' : '✓ Commercial OK',
        active: cloudCommercial,
        testId: 'cloud-toggle-commercial',
        onToggle: () => setCloudCommercial((v) => !v),
      },
    ];
    return {
      subTabs: [
        {
          key: 'all',
          label: lang === 'zh' ? '全量云与 VPS' : 'All Cloud & VPS',
          count: data?.kindTotals?.all ?? data?.totalCount,
        },
        {
          key: 'forever',
          label: lang === 'zh' ? '永久免费' : 'Always Free',
          count: data?.kindTotals?.forever,
        },
        {
          key: 'trial',
          label: lang === 'zh' ? '试用与赠金' : 'Trial & Credit',
          count: data?.kindTotals?.trial,
        },
      ],
      activeSubTab: cloudSub,
      onSelectSubTab,
      primaryChips: typeChips,
      activePrimary: usingTypes ? cloudProvisionType : cloudKind,
      onSelectPrimary: usingTypes ? setCloudProvisionType : setCloudKind,
      primaryAllLabel: t(lang, 'allTypes'),
      primaryAllCount: data?.totalCount,
      secondaryChips:
        data?.gateChips && data.gateChips.length > 0 ? data.gateChips : data?.statusChips ?? [],
      activeSecondary: data?.gateChips && data.gateChips.length > 0 ? cloudGate : cloudStatus,
      onSelectSecondary:
        data?.gateChips && data.gateChips.length > 0 ? setCloudGate : setCloudStatus,
      secondaryLabel:
        data?.gateChips && data.gateChips.length > 0
          ? lang === 'zh'
            ? '门槛'
            : 'Gate'
          : t(lang, 'statusPrefix'),
      togglePills: cloudToggles,
      quickPlaceholder: t(lang, 'quickPlaceholderCloud'),
    };
  }, [
    lang,
    activeTab,
    sub,
    aiCn.data,
    aiGlobal.data,
    cloudCn.data,
    cloudGlobal.data,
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
    onSelectSubTab,
    setAiBenefitKind,
    setAiBoard,
    setAiRecOnly,
    setAiNoCardOnly,
    setAiFreeOnly,
    setCloudKind,
    setCloudStatus,
    setVpsCnRenewSame,
    setVpsCnOldUserOk,
    setCloudProvisionType,
    setCloudGate,
    setCloudZeroTrap,
    setCloudCnAccess,
    setCloudNoKeepalive,
    setCloudCommercial,
  ]);
}
