import { useCallback, useMemo, useState } from 'react';
import type React from 'react';
import {
  deriveClaimKey,
  deriveClaimSourceTab,
  getLocalDateKey,
  setClaimBadgeMode,
  stampClaim,
  syncClaimsWithAccount,
  unstampClaim,
  type ClaimBadgeTarget,
} from '../lib/claims';
import type { PetRoutableEvent } from '../lib/petEventRouter';
import type {
  AuthSession,
  ClaimBadgeItem,
  ClaimLogItem,
  Lang,
  MainTabId,
  RadarCard,
} from '../types/radar';
import type { UiTouchedFlags } from './types';

export interface UseAppClaimsOptions {
  lang: Lang;
  activeTab: MainTabId;
  clockTick: number;
  authSessionRef: React.MutableRefObject<AuthSession | null>;
  uiTouchedRef: React.MutableRefObject<UiTouchedFlags>;
  resolveFreshJwt: () => Promise<string | null>;
  firePetEvent: (ev: PetRoutableEvent) => void;
}

export function useAppClaims({
  lang,
  activeTab,
  clockTick,
  authSessionRef,
  uiTouchedRef,
  resolveFreshJwt,
  firePetEvent,
}: UseAppClaimsOptions) {
  const [claimLogs, setClaimLogs] = useState<ClaimLogItem[]>([]);
  const [claimBadges, setClaimBadges] = useState<ClaimBadgeItem[]>([]);
  const [claimsSyncing, setClaimsSyncing] = useState(false);
  const [claimsCloudUnavailable, setClaimsCloudUnavailable] = useState(false);

  const runCloudClaimsSync = useCallback(
    async (explicitToken?: string) => {
      setClaimsSyncing(true);
      try {
        const jwt =
          explicitToken !== undefined ? explicitToken : (await resolveFreshJwt()) ?? undefined;
        const res = await syncClaimsWithAccount(jwt);
        setClaimLogs(res.logs);
        setClaimBadges(res.badges);
        setClaimsCloudUnavailable(Boolean(res.unavailable));
      } finally {
        setClaimsSyncing(false);
      }
    },
    [resolveFreshJwt]
  );

  const todayKey = useMemo(() => {
    void clockTick;
    return getLocalDateKey();
  }, [clockTick]);

  const todayClaimedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const l of claimLogs) {
      if (!l.deleted_at && l.claim_date === todayKey) {
        s.add(l.claim_key);
      }
    }
    return s;
  }, [claimLogs, todayKey]);

  const claimBadgesMap = useMemo(() => {
    const m = new Map<string, ClaimBadgeItem>();
    for (const b of claimBadges) {
      if (!b.deleted_at) m.set(b.claim_key, b);
    }
    return m;
  }, [claimBadges]);

  const handleAutoStampCard = useCallback(
    async (card: RadarCard) => {
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await stampClaim(card, {
        dateKey: getLocalDateKey(),
        sourceTab: activeTab,
        accessToken: jwt,
        authenticated: Boolean(authSessionRef.current),
      });
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [activeTab, authSessionRef, uiTouchedRef, resolveFreshJwt]
  );

  const handleToggleTodayStamp = useCallback(
    async (card: RadarCard) => {
      const key = deriveClaimKey(card);
      if (!key) return;
      const today = getLocalDateKey();
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      if (todayClaimedKeys.has(key)) {
        const res = await unstampClaim(key, today, {
          accessToken: jwt,
          authenticated: Boolean(authSessionRef.current),
        });
        uiTouchedRef.current.claims = true;
        setClaimLogs(res.logs);
        setClaimBadges(res.badges);
      } else {
        const res = await stampClaim(card, {
          dateKey: today,
          sourceTab: activeTab,
          accessToken: jwt,
          authenticated: Boolean(authSessionRef.current),
        });
        uiTouchedRef.current.claims = true;
        setClaimLogs(res.logs);
        setClaimBadges(res.badges);
        firePetEvent({
          channelId: 'claims',
          kind: 'claim',
          title: lang === 'zh' ? '打卡成功！' : 'Checked in!',
        });
      }
    },
    [activeTab, authSessionRef, uiTouchedRef, firePetEvent, lang, resolveFreshJwt, todayClaimedKeys]
  );

  const handleTogglePermanentBadge = useCallback(
    async (card: RadarCard) => {
      const key = deriveClaimKey(card);
      if (!key) return;
      const curPerm = claimBadgesMap.get(key)?.badge_mode === 'permanent';
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await setClaimBadgeMode(
        {
          claim_key: key,
          source_tab: deriveClaimSourceTab(card, activeTab),
          title: card.title,
          vendor: card.vendor || '',
          url: card.url || '',
        },
        curPerm ? 'daily' : 'permanent',
        { accessToken: jwt, authenticated: Boolean(authSessionRef.current) }
      );
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [activeTab, authSessionRef, uiTouchedRef, claimBadgesMap, resolveFreshJwt]
  );

  const handleUnstampByKey = useCallback(
    async (claimKey: string, dateKey: string) => {
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await unstampClaim(claimKey, dateKey, {
        accessToken: jwt,
        authenticated: Boolean(authSessionRef.current),
      });
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [authSessionRef, uiTouchedRef, resolveFreshJwt]
  );

  const handleTogglePermanentByMeta = useCallback(
    async (target: ClaimBadgeTarget, currentlyPermanent: boolean) => {
      const jwt = authSessionRef.current ? (await resolveFreshJwt()) ?? undefined : undefined;
      const res = await setClaimBadgeMode(
        target,
        currentlyPermanent ? 'daily' : 'permanent',
        { accessToken: jwt, authenticated: Boolean(authSessionRef.current) }
      );
      uiTouchedRef.current.claims = true;
      setClaimLogs(res.logs);
      setClaimBadges(res.badges);
    },
    [authSessionRef, uiTouchedRef, resolveFreshJwt]
  );

  return {
    claimLogs,
    setClaimLogs,
    claimBadges,
    setClaimBadges,
    claimsSyncing,
    claimsCloudUnavailable,
    todayKey,
    todayClaimedKeys,
    claimBadgesMap,
    runCloudClaimsSync,
    handleAutoStampCard,
    handleToggleTodayStamp,
    handleTogglePermanentBadge,
    handleUnstampByKey,
    handleTogglePermanentByMeta,
  };
}
