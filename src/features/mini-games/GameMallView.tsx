import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Gamepad2, Hammer, Sparkles } from 'lucide-react';
import type { Lang, MainTabId } from '../../types/radar';
import { GAME_MALL_EXTRA_SECTIONS } from '../game-platform/gameRegistry';
import {
  ensureGameStorageBridge,
  hydrateGameStateOnce,
  scheduleGameStateSave,
} from '../game-platform/gameStorageBridge';
import { useGameStore } from '../game-platform/useGameStore';
import {
  hydrateGameWalletOnce,
  runWalletTransaction,
} from '../game-platform/walletTransactionQueue';
import { DEFAULT_FORGE_STATE, getForgeWeapon } from './forgeEngine';
import {
  TICKET_LABELS,
  buyMalletUpgrade,
  buyProtectionTicket,
  buyWeaponBlank,
  buyWoodfishUpgrade,
  canClaimDailyFreeBasicTickets,
  claimDailyFreeBasicTickets,
  computeForgeSellValue,
  convertMeritToPoints,
  depositPointsToChips,
  getConvertibleMeritPoints,
  getMalletTierMeta,
  getWoodfishTierMeta,
  repayMinesDebt,
  sellForgedWeapon,
  withdrawChipsToPoints,
} from './gameEconomy';
import { DEFAULT_GOLD_MINES_STATE } from './goldMinesEngine';
import { GAME_MALL_COPY } from './GameMallItems';
import { MallExchangeSection, MallForgeSection, MallWoodfishSection } from './GameMallItemCard';
import type {
  ForgeState,
  GameMallSubTab,
  GoldMinesState,
  PaidForgeWeaponId,
  ProtectionTicketTier,
} from './types';

interface GameMallViewProps {
  lang: Lang;
  onNavigateGame?: (tab: MainTabId) => void;
}

export const GameMallView: React.FC<GameMallViewProps> = ({ lang, onNavigateGame }) => {
  const copy = GAME_MALL_COPY[lang];
  const [subTab, setSubTab] = useState<GameMallSubTab | string>('exchange');
  const wallet = useGameStore((s) => s.wallet);
  const forge = useGameStore(
    (s) => (s.gameCache['weapon-forge'] as ForgeState | undefined) ?? DEFAULT_FORGE_STATE
  );
  const mines = useGameStore(
    (s) => (s.gameCache['gold-mines'] as GoldMinesState | undefined) ?? DEFAULT_GOLD_MINES_STATE
  );
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    const releaseBridge = ensureGameStorageBridge();
    void hydrateGameWalletOnce();
    void hydrateGameStateOnce('weapon-forge');
    void hydrateGameStateOnce('gold-mines');
    return () => {
      releaseBridge();
    };
  }, []);

  const flashMsg = useCallback((text: string, isError = false) => {
    setStatusMsg({ text, isError });
  }, []);

  const convertible = getConvertibleMeritPoints(wallet);
  const activeWeaponMeta = getForgeWeapon(forge.weaponId);
  const sellValue = computeForgeSellValue(forge.weaponId, forge.level);
  const currentWfTier = getWoodfishTierMeta(wallet.woodfishLevel);
  const currentMalletTier = getMalletTierMeta(wallet.malletLevel);
  const dailyCanClaim = canClaimDailyFreeBasicTickets(wallet);

  const handleConvertMerit = () => {
    void runWalletTransaction((latest) => {
      const res = convertMeritToPoints(latest);
      if (res.pointsGained <= 0) {
        return { nextWallet: latest, result: 0, shouldPersist: false };
      }
      return { nextWallet: res.nextWallet, result: res.pointsGained };
    }).then(({ result }) => {
      if (result > 0) flashMsg(copy.msgConverted(result));
    });
  };

  const handleDepositChips = (amount: number) => {
    void runWalletTransaction((latestWallet) => {
      const latestMines =
        (useGameStore.getState().gameCache['gold-mines'] as GoldMinesState | undefined) ??
        DEFAULT_GOLD_MINES_STATE;
      const res = depositPointsToChips(latestWallet, latestMines, amount);
      if (!res.ok) {
        return { nextWallet: latestWallet, result: null as number | null, shouldPersist: false };
      }
      scheduleGameStateSave('gold-mines', res.nextMines, { immediate: true });
      return { nextWallet: res.nextWallet, result: res.moved };
    }).then(({ result }) => {
      if (result === null) {
        flashMsg(copy.msgInsufficient, true);
      } else {
        flashMsg(copy.msgDeposited(result));
      }
    });
  };

  const handleWithdrawChips = (amount: number) => {
    void runWalletTransaction((latestWallet) => {
      const latestMines =
        (useGameStore.getState().gameCache['gold-mines'] as GoldMinesState | undefined) ??
        DEFAULT_GOLD_MINES_STATE;
      const res = withdrawChipsToPoints(latestWallet, latestMines, amount);
      if (!res.ok) {
        return { nextWallet: latestWallet, result: null as number | null, shouldPersist: false };
      }
      scheduleGameStateSave('gold-mines', res.nextMines, { immediate: true });
      return { nextWallet: res.nextWallet, result: res.moved };
    }).then(({ result }) => {
      if (result !== null) flashMsg(copy.msgWithdrawn(result));
    });
  };

  const handleRepayDebt = (amount?: number) => {
    void runWalletTransaction((latestWallet) => {
      const latestMines =
        (useGameStore.getState().gameCache['gold-mines'] as GoldMinesState | undefined) ??
        DEFAULT_GOLD_MINES_STATE;
      const res = repayMinesDebt(latestWallet, latestMines, amount);
      if (!res.ok) {
        return { nextWallet: latestWallet, result: null as number | null, shouldPersist: false };
      }
      scheduleGameStateSave('gold-mines', res.nextMines, { immediate: true });
      return { nextWallet: res.nextWallet, result: res.repaid };
    }).then(({ result }) => {
      if (result === null) {
        flashMsg(copy.msgInsufficient, true);
      } else {
        flashMsg(copy.msgRepaid(result));
      }
    });
  };

  const handleBuyWoodfish = (lv: number) => {
    void runWalletTransaction((latest) => {
      const res = buyWoodfishUpgrade(latest, lv);
      if (!res.ok) {
        return { nextWallet: latest, result: res.reason, shouldPersist: false };
      }
      return { nextWallet: res.nextWallet, result: 'ok' as const };
    }).then(({ result }) => {
      if (result === 'ok') {
        flashMsg(copy.msgUpgraded);
      } else if (result === 'insufficient_points') {
        flashMsg(copy.msgInsufficient, true);
      }
    });
  };

  const handleBuyMallet = (lv: number) => {
    void runWalletTransaction((latest) => {
      const res = buyMalletUpgrade(latest, lv);
      if (!res.ok) {
        return { nextWallet: latest, result: res.reason, shouldPersist: false };
      }
      return { nextWallet: res.nextWallet, result: 'ok' as const };
    }).then(({ result }) => {
      if (result === 'ok') {
        flashMsg(copy.msgUpgraded);
      } else if (result === 'insufficient_points') {
        flashMsg(copy.msgInsufficient, true);
      }
    });
  };

  const handleSellWeapon = () => {
    void runWalletTransaction((latestWallet) => {
      const latestForge =
        (useGameStore.getState().gameCache['weapon-forge'] as ForgeState | undefined) ??
        DEFAULT_FORGE_STATE;
      const res = sellForgedWeapon(latestWallet, latestForge);
      if (!res.ok) {
        return { nextWallet: latestWallet, result: 0, shouldPersist: false };
      }
      scheduleGameStateSave('weapon-forge', res.nextForge, { immediate: true });
      return { nextWallet: res.nextWallet, result: res.pointsGained };
    }).then(({ result }) => {
      if (result > 0) flashMsg(copy.msgWeaponSold(result));
    });
  };

  const handleBuyBlank = (weaponId: PaidForgeWeaponId) => {
    void runWalletTransaction((latest) => {
      const res = buyWeaponBlank(latest, weaponId, 1);
      if (!res.ok) {
        return { nextWallet: latest, result: false, shouldPersist: false };
      }
      return { nextWallet: res.nextWallet, result: true };
    }).then(({ result }) => {
      if (!result) {
        flashMsg(copy.msgInsufficient, true);
      } else {
        flashMsg(copy.msgBlankBought(getForgeWeapon(weaponId).names[lang]));
      }
    });
  };

  const handleClaimDailyTickets = () => {
    void runWalletTransaction((latest) => {
      const res = claimDailyFreeBasicTickets(latest);
      if (!res.ok) {
        return { nextWallet: latest, result: 0, shouldPersist: false };
      }
      return { nextWallet: res.nextWallet, result: res.granted };
    }).then(({ result }) => {
      if (result > 0) flashMsg(copy.msgDailyClaimed(result));
    });
  };

  const handleBuyTicket = (tier: ProtectionTicketTier) => {
    void runWalletTransaction((latest) => {
      const res = buyProtectionTicket(latest, tier, 1);
      if (!res.ok) {
        return { nextWallet: latest, result: false, shouldPersist: false };
      }
      return { nextWallet: res.nextWallet, result: true };
    }).then(({ result }) => {
      if (!result) {
        flashMsg(copy.msgInsufficient, true);
      } else {
        flashMsg(copy.msgTicketBought(lang === 'zh' ? TICKET_LABELS[tier].zh : TICKET_LABELS[tier].en));
      }
    });
  };

  const extraSection = GAME_MALL_EXTRA_SECTIONS.find((sec) => sec.id === subTab);

  return (
    <div data-testid="game-mall-view" className="p-3 pb-14 space-y-2.5 min-w-0">
      {/* Unified Assets Summary */}
      <div className="grid grid-cols-3 gap-1.5">
        <div
          className="rounded-lg border px-2 py-2 text-center min-w-0"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
            {copy.pointsLabel}
          </div>
          <div
            data-testid="mall-points-balance"
            className="text-[14px] font-bold tabular-nums leading-tight mt-0.5 truncate"
            style={{ color: '#b45309' }}
          >
            {wallet.points.toLocaleString()}
          </div>
        </div>
        <div
          className="rounded-lg border px-2 py-2 text-center min-w-0"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
            {copy.meritLabel}
          </div>
          <div
            data-testid="mall-merit-balance"
            className="text-[14px] font-bold tabular-nums leading-tight mt-0.5 truncate"
            style={{ color: 'var(--accent)' }}
          >
            {wallet.unconvertedMerit.toLocaleString()}
          </div>
        </div>
        <div
          className="rounded-lg border px-2 py-2 text-center min-w-0"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
            {copy.chipsLabel}
          </div>
          <div
            data-testid="mall-chips-balance"
            className="text-[14px] font-bold tabular-nums leading-tight mt-0.5 truncate"
            style={{ color: mines.chips < 0 ? '#dc2626' : '#059669' }}
          >
            {mines.chips < 0
              ? `-${Math.abs(mines.chips).toLocaleString()} ${copy.debtTag}`
              : mines.chips.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusMsg && (
        <div
          data-testid="mall-status-msg"
          className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium"
          style={{
            background: statusMsg.isError ? 'rgba(220, 38, 38, 0.08)' : 'var(--soft)',
            borderColor: statusMsg.isError ? 'rgba(220, 38, 38, 0.3)' : 'var(--accent)',
            color: statusMsg.isError ? '#dc2626' : 'var(--accent)',
          }}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Sub-Tabs */}
      <div className={GAME_MALL_EXTRA_SECTIONS.length > 0 ? 'flex flex-wrap gap-1.5' : 'grid grid-cols-3 gap-1.5'}>
        {(['exchange', 'woodfish', 'forge'] as GameMallSubTab[]).map((tabId) => {
          const active = subTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              data-testid={`mall-tab-${tabId}`}
              onClick={() => setSubTab(tabId)}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold cursor-pointer transition-colors"
              style={{
                background: active ? '#285a40' : 'var(--paper)',
                borderColor: active ? '#285a40' : 'var(--line)',
                color: active ? '#fffefa' : 'var(--ink)',
              }}
            >
              {tabId === 'exchange' ? (
                <ArrowRightLeft className="h-3 w-3 shrink-0" />
              ) : tabId === 'woodfish' ? (
                <Sparkles className="h-3 w-3 shrink-0" />
              ) : (
                <Hammer className="h-3 w-3 shrink-0" />
              )}
              <span className="truncate">{copy.tabs[tabId]}</span>
            </button>
          );
        })}
        {GAME_MALL_EXTRA_SECTIONS.map((sec) => {
          const active = subTab === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              data-testid={`mall-tab-${sec.id}`}
              onClick={() => setSubTab(sec.id)}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold cursor-pointer transition-colors"
              style={{
                background: active ? '#285a40' : 'var(--paper)',
                borderColor: active ? '#285a40' : 'var(--line)',
                color: active ? '#fffefa' : 'var(--ink)',
              }}
            >
              <Gamepad2 className="h-3 w-3 shrink-0" />
              <span className="truncate">{sec.labels[lang]}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'exchange' && (
        <MallExchangeSection
          copy={copy}
          wallet={wallet}
          mines={mines}
          convertible={convertible}
          onConvertMerit={handleConvertMerit}
          onDepositChips={handleDepositChips}
          onWithdrawChips={handleWithdrawChips}
          onRepayDebt={handleRepayDebt}
          onNavigateGame={onNavigateGame}
        />
      )}

      {subTab === 'woodfish' && (
        <MallWoodfishSection
          lang={lang}
          copy={copy}
          wallet={wallet}
          currentWfTier={currentWfTier}
          currentMalletTier={currentMalletTier}
          onBuyWoodfish={handleBuyWoodfish}
          onBuyMallet={handleBuyMallet}
        />
      )}

      {subTab === 'forge' && (
        <MallForgeSection
          lang={lang}
          copy={copy}
          wallet={wallet}
          forge={forge}
          activeWeaponMeta={activeWeaponMeta}
          sellValue={sellValue}
          dailyCanClaim={dailyCanClaim}
          onSellWeapon={handleSellWeapon}
          onBuyBlank={handleBuyBlank}
          onClaimDailyTickets={handleClaimDailyTickets}
          onBuyTicket={handleBuyTicket}
        />
      )}

      {extraSection &&
        extraSection.render({
          lang,
          wallet,
          mutateWallet: runWalletTransaction,
          onNavigateGame: onNavigateGame ?? (() => undefined),
          flashMsg,
        })}
    </div>
  );
};
