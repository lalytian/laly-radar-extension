import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Lang } from '../../types/radar';
import { useGameSession } from '../game-platform/useGameSession';
import type { ForgeCastConfig, ForgeFireworkBurstSpec } from './forgeEngine';
import {
  MAX_FORGE_LEVEL,
  attemptFodderForge,
  attemptForge,
  computeWeaponPower,
  generateForgeFireworkBursts,
  getForgeCastConfig,
  getForgeFireworkQuota,
  getForgeGlowTier,
  getForgeTierRule,
  getForgeVisualTier,
  getForgeWeapon,
  resetForgeStats,
} from './forgeEngine';
import {
  MAX_TICKETS_PER_TIER,
  claimDailyFreeBasicTickets,
} from './gameEconomy';
import { playForgeResultSound, playForgeStrikeSound } from './sound';
import { FORGE_COPY, type SwordAnimState } from './forgeCopy';
import { ForgeStageCard } from './ForgeStageCard';
import { ForgeToolbar } from './ForgeUpgradePanel';
import { ForgeCelebrationOverlay, ForgeHistoryBar } from './ForgeHistoryBar';
import type {
  ForgeState,
  ForgeSuccessGrade,
  ForgeWeaponId,
  ForgeWeaponMeta,
  PaidForgeWeaponId,
} from './types';

interface ForgeGameProps {
  lang: Lang;
  onOpenMall?: () => void;
}

export const ForgeGame: React.FC<ForgeGameProps> = ({ lang, onOpenMall }) => {
  const copy = FORGE_COPY[lang];
  const { state, stateRef, wallet, walletRef, updateState, mutateWallet } =
    useGameSession<ForgeState>('weapon-forge');
  const [forgingCast, setForgingCast] = useState<{
    fromLevel: number;
    toLevel: number;
    config: ForgeCastConfig;
    key: number;
  } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [successFx, setSuccessFx] = useState<{
    key: number;
    grade: ForgeSuccessGrade;
    toLevel: number;
    bonusTicketGranted: boolean;
    largeCount: number;
    smallCount: number;
    bursts: ForgeFireworkBurstSpec[];
    colors: [string, string, string];
  } | null>(null);
  const [shatterFx, setShatterFx] = useState<{
    key: number;
    brokenWeaponId: ForgeWeaponId;
    fromLevel: number;
    colors: [string, string, string];
  } | null>(null);
  const [banner, setBanner] = useState<{
    text: string;
    tone: 'success' | 'great' | 'warn' | 'danger' | 'neutral';
  } | null>(null);

  const successStreakRef = useRef<number>(0);
  const fxKeyRef = useRef<number>(0);
  const forgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const successFxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shatterFxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const forging = forgingCast !== null;

  useEffect(() => {
    return () => {
      if (forgeTimerRef.current !== null) clearTimeout(forgeTimerRef.current);
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
      if (successFxTimerRef.current !== null) clearTimeout(successFxTimerRef.current);
      if (shatterFxTimerRef.current !== null) clearTimeout(shatterFxTimerRef.current);
    };
  }, []);

  const persistState = useCallback(
    (next: ForgeState) => {
      updateState(next, { immediate: true });
    },
    [updateState]
  );

  const triggerShake = useCallback(() => {
    setShaking(true);
    if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      shakeTimerRef.current = null;
      setShaking(false);
    }, 360);
  }, []);

  const triggerSuccessCelebration = useCallback(
    (toLevel: number, accentHex: string, grade: ForgeSuccessGrade, bonusTicketGranted: boolean) => {
      const visual = getForgeVisualTier(toLevel, accentHex);
      const quota = getForgeFireworkQuota(toLevel, grade);
      const bursts = generateForgeFireworkBursts(toLevel, grade);
      const key = ++fxKeyRef.current;
      setSuccessFx({
        key,
        grade,
        toLevel,
        bonusTicketGranted,
        largeCount: quota.largeCount,
        smallCount: quota.smallCount,
        bursts,
        colors: visual.sparkColors,
      });
      if (successFxTimerRef.current !== null) clearTimeout(successFxTimerRef.current);
      successFxTimerRef.current = setTimeout(
        () => {
          successFxTimerRef.current = null;
          setSuccessFx(null);
        },
        grade === 'great' ? 1750 : 1200
      );
    },
    []
  );

  const triggerShatterDebris = useCallback(
    (brokenWeaponId: ForgeWeaponId, fromLevel: number, accentHex: string) => {
      const preVisual = getForgeVisualTier(fromLevel, accentHex);
      const key = ++fxKeyRef.current;
      setShatterFx({ key, brokenWeaponId, fromLevel, colors: preVisual.sparkColors });
      if (shatterFxTimerRef.current !== null) clearTimeout(shatterFxTimerRef.current);
      shatterFxTimerRef.current = setTimeout(() => {
        shatterFxTimerRef.current = null;
        setShatterFx(null);
      }, 760);
    },
    []
  );

  const executeEnhance = useCallback(() => {
    const prevWeaponMeta = getForgeWeapon(stateRef.current.weaponId);
    const tierStock = walletRef.current.tickets[prevWeaponMeta.ticketTier] ?? 0;
    const res = attemptForge({ ...stateRef.current, protectionTickets: tierStock });

    let nextTicketPrediction = tierStock;
    if (res.outcome === 'protected') {
      nextTicketPrediction = Math.max(0, tierStock - 1);
      void mutateWallet((latest) => {
        const currentStock = latest.tickets[prevWeaponMeta.ticketTier] ?? 0;
        return {
          nextWallet: {
            ...latest,
            tickets: {
              ...latest.tickets,
              [prevWeaponMeta.ticketTier]: Math.max(0, currentStock - 1),
            },
          },
          result: undefined,
        };
      });
    } else if (res.bonusTicketGranted) {
      nextTicketPrediction = Math.min(MAX_TICKETS_PER_TIER, tierStock + 1);
      void mutateWallet((latest) => {
        const currentStock = latest.tickets[prevWeaponMeta.ticketTier] ?? 0;
        return {
          nextWallet: {
            ...latest,
            tickets: {
              ...latest.tickets,
              [prevWeaponMeta.ticketTier]: Math.min(MAX_TICKETS_PER_TIER, currentStock + 1),
            },
          },
          result: undefined,
        };
      });
    }

    let nextForgeState = res.nextState;
    let shatteredPaidBlank = false;
    if (res.outcome === 'shattered' && prevWeaponMeta.id !== 'wooden-sword') {
      shatteredPaidBlank = true;
      nextForgeState = { ...res.nextState, weaponId: 'wooden-sword', level: 0 };
    }

    const postWeaponMeta = getForgeWeapon(nextForgeState.weaponId);
    const syncedTickets =
      postWeaponMeta.ticketTier === prevWeaponMeta.ticketTier
        ? nextTicketPrediction
        : (walletRef.current.tickets[postWeaponMeta.ticketTier] ?? 0);
    nextForgeState = {
      ...nextForgeState,
      protectionTickets: syncedTickets,
    };
    persistState(nextForgeState);

    successStreakRef.current = res.outcome === 'success' ? successStreakRef.current + 1 : 0;
    const grade: ForgeSuccessGrade = res.successGrade ?? 'normal';

    if (!nextForgeState.muted) {
      playForgeResultSound(res.outcome, {
        level: res.toLevel,
        streak: successStreakRef.current,
        isGreat: res.outcome === 'success' && grade === 'great',
      });
    }

    if (res.outcome === 'success') {
      triggerSuccessCelebration(res.toLevel, prevWeaponMeta.accentHex, grade, res.bonusTicketGranted);
    } else if (res.outcome === 'shattered') {
      triggerShake();
      triggerShatterDebris(prevWeaponMeta.id, res.fromLevel, prevWeaponMeta.accentHex);
    } else if (res.outcome === 'downgrade') {
      triggerShake();
    }

    const baseOutcomeText =
      res.outcome === 'success' && grade === 'great'
        ? copy.greatOutcome(res.fromLevel, res.toLevel, res.bonusTicketGranted)
        : copy.outcomes[res.outcome](res.fromLevel, res.toLevel);

    setBanner({
      text: shatteredPaidBlank
        ? lang === 'zh'
          ? `${baseOutcomeText}（付费胚子已损毁，已退回免费练习木剑）`
          : `${baseOutcomeText} (Paid blank destroyed -> back to Wooden Sword)`
        : baseOutcomeText,
      tone:
        res.outcome === 'success'
          ? grade === 'great'
            ? 'great'
            : 'success'
          : res.outcome === 'protected'
            ? 'warn'
            : 'danger',
    });
  }, [copy, lang, mutateWallet, persistState, triggerShake, triggerShatterDebris, triggerSuccessCelebration, walletRef]);

  const handleEnhanceClick = () => {
    if (forging || state.level >= MAX_FORGE_LEVEL) return;
    if (!state.muted) playForgeStrikeSound(state.level);
    if (state.fastMode) {
      executeEnhance();
      return;
    }
    const castConfig = getForgeCastConfig(state.level);
    const castKey = ++fxKeyRef.current;
    setForgingCast({ fromLevel: state.level, toLevel: state.level + 1, config: castConfig, key: castKey });
    forgeTimerRef.current = setTimeout(() => {
      forgeTimerRef.current = null;
      setForgingCast(null);
      executeEnhance();
    }, castConfig.durationMs);
  };

  const handleFodderClick = () => {
    if (forging) return;
    const res = attemptFodderForge(stateRef.current);
    persistState(res.nextState);
    if (!res.nextState.muted) {
      playForgeResultSound(res.succeeded ? 'success' : 'downgrade', {
        level: res.succeeded ? 4 : 0,
        streak: 1,
      });
    }
    if (!res.succeeded) triggerShake();
    setBanner({
      text: copy.fodderOutcome(res.succeeded, res.nextState.fodderFailStreak),
      tone: res.succeeded ? 'neutral' : 'warn',
    });
  };

  const handleSelectWeapon = useCallback(
    (item: ForgeWeaponMeta, isStarter: boolean, paidStock: number) => {
      const cur = stateRef.current;
      if (cur.weaponId === item.id) return;
      if (cur.weaponId !== 'wooden-sword' && cur.level > 0) {
        setBanner({
          text:
            lang === 'zh'
              ? '当前武器已强化，请先前往游戏商城出售后再更换胚子'
              : 'Current blade is enhanced; sell it in Game Mall before switching blanks.',
          tone: 'warn',
        });
        return;
      }
      if (!isStarter && paidStock <= 0) {
        setBanner({
          text:
            lang === 'zh'
              ? `暂无「${item.names.zh}」胚子库存，请先在游戏商城购买 (${item.blankPrice} 分)`
              : `No ${item.names.en} blank in stock. Buy in Game Mall (${item.blankPrice} pts).`,
          tone: 'warn',
        });
        return;
      }
      void mutateWallet((latest) => {
        const nextBlanks = { ...latest.weaponBlanks };
        if (cur.weaponId !== 'wooden-sword' && cur.level === 0) {
          const prevId = cur.weaponId as PaidForgeWeaponId;
          nextBlanks[prevId] = (nextBlanks[prevId] ?? 0) + 1;
        }
        if (!isStarter) {
          const targetId = item.id as PaidForgeWeaponId;
          nextBlanks[targetId] = Math.max(0, (nextBlanks[targetId] ?? 0) - 1);
        }
        return {
          nextWallet: { ...latest, weaponBlanks: nextBlanks },
          result: undefined,
        };
      });
      persistState({ ...cur, weaponId: item.id, level: 0 });
    },
    [lang, mutateWallet, persistState, stateRef]
  );

  const handleReset = useCallback(() => {
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (successFxTimerRef.current !== null) {
      clearTimeout(successFxTimerRef.current);
      successFxTimerRef.current = null;
    }
    if (shatterFxTimerRef.current !== null) {
      clearTimeout(shatterFxTimerRef.current);
      shatterFxTimerRef.current = null;
    }
    successStreakRef.current = 0;
    setShaking(false);
    setBanner(null);
    setSuccessFx(null);
    setShatterFx(null);
    persistState(resetForgeStats(stateRef.current));
  }, [persistState, stateRef]);

  const handleToggleFast = useCallback(() => {
    persistState({ ...stateRef.current, fastMode: !stateRef.current.fastMode });
  }, [persistState, stateRef]);

  const handleToggleMute = useCallback(() => {
    persistState({ ...stateRef.current, muted: !stateRef.current.muted });
  }, [persistState, stateRef]);

  const weapon = getForgeWeapon(state.weaponId);
  const power = computeWeaponPower(weapon, state.level);
  const nextRule = getForgeTierRule(state.level);
  const glow = getForgeGlowTier(state.level);
  const visualLevel = shatterFx ? shatterFx.fromLevel : state.level;
  const visual = getForgeVisualTier(visualLevel, weapon.accentHex);
  const isMaxed = state.level >= MAX_FORGE_LEVEL;
  const forgePhase: 'charging' | 'success' | 'shattered' | 'idle' = forgingCast
    ? 'charging'
    : shatterFx
      ? 'shattered'
      : successFx
        ? 'success'
        : 'idle';
  const swordAnim: SwordAnimState = shatterFx
    ? 'shattered'
    : forgingCast
      ? 'charging'
      : successFx
        ? 'triumph'
        : 'idle';

  return (
    <div data-testid="forge-game" className="p-3 pb-14 space-y-2.5 min-w-0">
      {successFx && <ForgeCelebrationOverlay copy={copy} successFx={successFx} />}

      <ForgeToolbar
        lang={lang}
        copy={copy}
        state={state}
        wallet={wallet}
        forging={forging}
        onSelectWeapon={handleSelectWeapon}
        onToggleFast={handleToggleFast}
        onToggleMute={handleToggleMute}
        onReset={handleReset}
      />

      <ForgeStageCard
        lang={lang}
        copy={copy}
        state={state}
        wallet={wallet}
        weapon={weapon}
        power={power}
        nextRule={nextRule}
        glow={glow}
        visualLevel={visualLevel}
        visual={visual}
        isMaxed={isMaxed}
        forging={forging}
        shaking={shaking}
        forgePhase={forgePhase}
        swordAnim={swordAnim}
        forgingCast={forgingCast}
        successFx={successFx}
        shatterFx={shatterFx}
        banner={banner}
        onEnhance={handleEnhanceClick}
        onFodder={handleFodderClick}
        onToggleProtection={(checked) =>
          persistState({ ...stateRef.current, useProtection: checked })
        }
        onClaimDaily={() => {
          void mutateWallet((latest) => {
            const res = claimDailyFreeBasicTickets(latest);
            if (!res.ok) {
              return { nextWallet: latest, result: 0, shouldPersist: false };
            }
            return { nextWallet: res.nextWallet, result: res.granted };
          }).then(({ result }) => {
            if (result > 0) {
              setBanner({
                text:
                  lang === 'zh'
                    ? `已领取今日免费初级保护券 +${result}`
                    : `Claimed daily +${result} free Basic ticket(s)`,
                tone: 'neutral',
              });
            }
          });
        }}
        onOpenMall={onOpenMall}
      />

      <ForgeHistoryBar lang={lang} copy={copy} state={state} />
    </div>
  );
};
