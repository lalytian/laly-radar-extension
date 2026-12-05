import React from 'react';
import { Coins, Flame, Shield, Store, Swords } from 'lucide-react';
import type { Lang, MainTabId } from '../../types/radar';
import { FORGE_WEAPONS } from './forgeEngine';
import { MALLET_TIERS, TICKET_LABELS, TICKET_PRICES, WOODFISH_TIERS } from './gameEconomy';
import { MINES_DEBT_LOCK_THRESHOLD } from './goldMinesEngine';
import type { GameMallCopy } from './GameMallItems';
import type {
  ForgeState,
  ForgeWeaponMeta,
  GameWalletState,
  GoldMinesState,
  PaidForgeWeaponId,
  ProtectionTicketTier,
} from './types';

interface MallExchangeSectionProps {
  copy: GameMallCopy;
  wallet: GameWalletState;
  mines: GoldMinesState;
  convertible: { points: number; remainingMerit: number };
  onConvertMerit: () => void;
  onDepositChips: (amount: number) => void;
  onWithdrawChips: (amount: number) => void;
  onRepayDebt: (amount?: number) => void;
  onNavigateGame?: (tab: MainTabId) => void;
}

export const MallExchangeSection: React.FC<MallExchangeSectionProps> = ({
  copy,
  wallet,
  mines,
  convertible,
  onConvertMerit,
  onDepositChips,
  onWithdrawChips,
  onRepayDebt,
  onNavigateGame,
}) => (
  <div className="space-y-2.5">
    {/* Merit Conversion */}
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
            {copy.meritTitle}
          </div>
          <div className="text-[10.5px]" style={{ color: 'var(--muted)' }}>
            {copy.meritRate}
          </div>
        </div>
        <Coins className="h-4 w-4 shrink-0" style={{ color: '#d97706' }} />
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--line)' }}>
        <span className="text-[11px] tabular-nums" style={{ color: 'var(--ink)' }}>
          {copy.convertiblePrefix}
          <strong style={{ color: 'var(--accent)' }}>+{convertible.points.toLocaleString()}</strong>
          {convertible.remainingMerit > 0 && (
            <span style={{ color: 'var(--muted)' }}> ({convertible.remainingMerit})</span>
          )}
        </span>
        <button
          type="button"
          data-testid="mall-convert-merit-btn"
          disabled={convertible.points <= 0}
          onClick={onConvertMerit}
          className="inline-flex h-7 items-center rounded-md px-2.5 text-[11px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          {copy.convertAllBtn} (+{convertible.points})
        </button>
      </div>
    </div>

    {/* Mines Chips Exchange / Debt Repayment */}
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold" style={{ color: 'var(--ink)' }}>
          {copy.minesTitle}
        </span>
        {onNavigateGame && (
          <button
            type="button"
            onClick={() => onNavigateGame('gold-mines')}
            className="text-[10.5px] font-semibold cursor-pointer hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            {copy.goMinesBtn}
          </button>
        )}
      </div>

      {mines.phase === 'playing' ? (
        <div
          className="rounded-lg border px-2 py-2 text-[11px]"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {copy.minesPlayingNotice}
        </div>
      ) : mines.chips < 0 ? (
        <div className="space-y-2">
          <div
            className="rounded-lg border px-2.5 py-2 text-[11px]"
            style={{
              background: 'rgba(220, 38, 38, 0.08)',
              borderColor: 'rgba(220, 38, 38, 0.3)',
              color: '#dc2626',
            }}
          >
            {copy.debtBanner(Math.abs(mines.chips), MINES_DEBT_LOCK_THRESHOLD)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="mall-repay-debt-btn"
              disabled={wallet.points <= 0}
              onClick={() => onRepayDebt()}
              className="inline-flex h-7 items-center rounded-md px-2.5 text-[11px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ background: '#dc2626', color: '#fffefa' }}
            >
              {copy.repayAllBtn} ({Math.min(wallet.points, Math.abs(mines.chips)).toLocaleString()})
            </button>
            {Math.abs(mines.chips) > 100 && wallet.points >= 100 && (
              <button
                type="button"
                onClick={() => onRepayDebt(100)}
                className="inline-flex h-7 items-center rounded-md border px-2 text-[11px] font-semibold cursor-pointer"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                {copy.repay100Btn}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              {copy.depositLabel}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="mall-deposit-100-btn"
                disabled={wallet.points < 100}
                onClick={() => onDepositChips(100)}
                className="laly-chip"
              >
                +100
              </button>
              <button
                type="button"
                disabled={wallet.points < 500}
                onClick={() => onDepositChips(500)}
                className="laly-chip"
              >
                +500
              </button>
              <button
                type="button"
                data-testid="mall-deposit-chips-btn"
                disabled={wallet.points <= 0}
                onClick={() => onDepositChips(wallet.points)}
                className="laly-chip"
              >
                {copy.allBtn}
              </button>
            </div>
          </div>

          <div
            className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t"
            style={{ borderColor: 'var(--line)' }}
          >
            <span className="text-[11px] font-medium" style={{ color: 'var(--muted)' }}>
              {copy.withdrawLabel}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="mall-withdraw-100-btn"
                disabled={mines.chips < 100}
                onClick={() => onWithdrawChips(100)}
                className="laly-chip"
              >
                +100
              </button>
              <button
                type="button"
                disabled={mines.chips < 500}
                onClick={() => onWithdrawChips(500)}
                className="laly-chip"
              >
                +500
              </button>
              <button
                type="button"
                data-testid="mall-withdraw-chips-btn"
                disabled={mines.chips <= 0}
                onClick={() => onWithdrawChips(mines.chips)}
                className="laly-chip"
              >
                {copy.allBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  </div>
);

interface MallWoodfishSectionProps {
  lang: Lang;
  copy: GameMallCopy;
  wallet: GameWalletState;
  currentWfTier: (typeof WOODFISH_TIERS)[number];
  currentMalletTier: (typeof MALLET_TIERS)[number];
  onBuyWoodfish: (lv: number) => void;
  onBuyMallet: (lv: number) => void;
}

export const MallWoodfishSection: React.FC<MallWoodfishSectionProps> = ({
  lang,
  copy,
  wallet,
  currentWfTier,
  currentMalletTier,
  onBuyWoodfish,
  onBuyMallet,
}) => (
  <div className="space-y-2.5">
    {/* Woodfish Tiers */}
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
          {copy.woodfishWorkshopTitle}
        </span>
        <span className="text-[10.5px] font-semibold" style={{ color: 'var(--accent)' }}>
          Lv.{currentWfTier.level} · {copy.perTap(currentWfTier.meritPerTap)}
        </span>
      </div>
      <div className="space-y-1.5">
        {WOODFISH_TIERS.map((tier) => {
          const owned = tier.level <= wallet.woodfishLevel;
          const isNext = tier.level === wallet.woodfishLevel + 1;
          return (
            <div
              key={tier.level}
              className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--ink)' }}>
                  Lv.{tier.level} {tier.names[lang]}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
                  {copy.perTap(tier.meritPerTap)}
                </div>
              </div>
              {owned ? (
                <span
                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                >
                  {copy.ownedTag}
                </span>
              ) : isNext ? (
                <button
                  type="button"
                  data-testid={`mall-buy-woodfish-${tier.level}`}
                  disabled={wallet.points < tier.price}
                  onClick={() => onBuyWoodfish(tier.level)}
                  className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{ background: '#285a40', color: '#fffefa' }}
                >
                  {copy.upgradeBtn(tier.price)}
                </button>
              ) : (
                <span className="shrink-0 text-[10px]" style={{ color: 'var(--muted)' }}>
                  {copy.lockedPrevTag(tier.level - 1)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>

    {/* Mallet Tiers */}
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
          {copy.malletWorkshopTitle}
        </span>
        <span className="text-[10.5px] font-semibold" style={{ color: '#d97706' }}>
          Lv.{currentMalletTier.level}
        </span>
      </div>
      <div className="space-y-1.5">
        {MALLET_TIERS.map((tier) => {
          const owned = tier.level <= wallet.malletLevel;
          const isNext = tier.level === wallet.malletLevel + 1;
          return (
            <div
              key={tier.level}
              className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--ink)' }}>
                  Lv.{tier.level} {tier.names[lang]}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
                  {copy.critInfo(Math.round(tier.critChance * 100), tier.critMultiplier)}
                </div>
              </div>
              {owned ? (
                <span
                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{ background: 'var(--soft)', color: 'var(--accent)' }}
                >
                  {copy.ownedTag}
                </span>
              ) : isNext ? (
                <button
                  type="button"
                  data-testid={`mall-buy-mallet-${tier.level}`}
                  disabled={wallet.points < tier.price}
                  onClick={() => onBuyMallet(tier.level)}
                  className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{ background: '#285a40', color: '#fffefa' }}
                >
                  {copy.upgradeBtn(tier.price)}
                </button>
              ) : (
                <span className="shrink-0 text-[10px]" style={{ color: 'var(--muted)' }}>
                  {copy.lockedPrevTag(tier.level - 1)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

interface MallForgeSectionProps {
  lang: Lang;
  copy: GameMallCopy;
  wallet: GameWalletState;
  forge: ForgeState;
  activeWeaponMeta: ForgeWeaponMeta;
  sellValue: number;
  dailyCanClaim: boolean;
  onSellWeapon: () => void;
  onBuyBlank: (weaponId: PaidForgeWeaponId) => void;
  onClaimDailyTickets: () => void;
  onBuyTicket: (tier: ProtectionTicketTier) => void;
}

export const MallForgeSection: React.FC<MallForgeSectionProps> = ({
  lang,
  copy,
  wallet,
  forge,
  activeWeaponMeta,
  sellValue,
  dailyCanClaim,
  onSellWeapon,
  onBuyBlank,
  onClaimDailyTickets,
  onBuyTicket,
}) => (
  <div className="space-y-2.5">
    {/* Sell Enhanced Blade */}
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
            {copy.sellTitle}
          </div>
          <div className="text-[10.5px] truncate" style={{ color: 'var(--muted)' }}>
            {activeWeaponMeta.names[lang]} +{forge.level} · {copy.sellMinHint(activeWeaponMeta.minSellLevel)}
          </div>
        </div>
        <Swords className="h-4 w-4 shrink-0" style={{ color: activeWeaponMeta.accentHex }} />
      </div>

      <div className="flex items-center justify-between gap-2 pt-1.5 border-t" style={{ borderColor: 'var(--line)' }}>
        <span
          data-testid="mall-forge-sell-value"
          className="text-[12px] font-bold tabular-nums"
          style={{ color: sellValue > 0 ? '#059669' : 'var(--muted)' }}
        >
          {sellValue > 0 ? `+${sellValue.toLocaleString()} pts` : copy.cannotSellText}
        </span>
        <button
          type="button"
          data-testid="mall-sell-weapon-btn"
          disabled={sellValue <= 0}
          onClick={onSellWeapon}
          className="inline-flex h-7 items-center rounded-md px-2.5 text-[11px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          {copy.sellBtn}
        </button>
      </div>
    </div>

    {/* Weapon Blanks Shop */}
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
        <Store className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
        <span>{copy.blanksTitle}</span>
      </div>
      <div className="space-y-1.5">
        {FORGE_WEAPONS.filter((w) => w.id !== 'wooden-sword').map((item) => {
          const paidId = item.id as PaidForgeWeaponId;
          const stock = wallet.weaponBlanks[paidId] ?? 0;
          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-semibold truncate" style={{ color: 'var(--ink)' }}>
                    {item.names[lang]}
                  </span>
                  <span
                    className="rounded px-1 text-[9.5px] font-bold shrink-0"
                    style={{ background: 'var(--soft)', color: item.accentHex }}
                  >
                    T{item.tier}
                  </span>
                </div>
                <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
                  +{item.minSellLevel}~+15 ×{item.sellMultiplier} · {copy.stockLabel(stock)}
                </div>
              </div>
              <button
                type="button"
                data-testid={`mall-buy-blank-${item.id}`}
                disabled={wallet.points < item.blankPrice}
                onClick={() => onBuyBlank(paidId)}
                className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                {copy.buyBlankBtn(item.blankPrice)}
              </button>
            </div>
          );
        })}
      </div>
    </div>

    {/* Protection Tickets Shop */}
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
          <Shield className="h-3.5 w-3.5" style={{ color: '#d97706' }} />
          <span>{copy.ticketsTitle}</span>
        </div>
        <button
          type="button"
          data-testid="mall-claim-daily-tickets-btn"
          disabled={!dailyCanClaim}
          onClick={onClaimDailyTickets}
          className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{
            background: dailyCanClaim ? 'var(--soft)' : 'var(--bg)',
            borderColor: dailyCanClaim ? 'var(--accent)' : 'var(--line)',
            color: dailyCanClaim ? 'var(--accent)' : 'var(--muted)',
          }}
        >
          <Flame className="h-3 w-3 shrink-0" />
          <span>{dailyCanClaim ? copy.dailyClaimBtn : copy.dailyClaimedBtn}</span>
        </button>
      </div>
      <div className="space-y-1.5">
        {(['basic', 'intermediate', 'advanced'] as ProtectionTicketTier[]).map((tier) => {
          const label = lang === 'zh' ? TICKET_LABELS[tier].zh : TICKET_LABELS[tier].en;
          const desc = lang === 'zh' ? TICKET_LABELS[tier].descZh : TICKET_LABELS[tier].descEn;
          const price = TICKET_PRICES[tier];
          const stock = wallet.tickets[tier] ?? 0;
          return (
            <div
              key={tier}
              className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--ink)' }}>
                  {label} · {copy.stockLabel(stock)}
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>
                  {desc}
                </div>
              </div>
              <button
                type="button"
                data-testid={`mall-buy-ticket-${tier}`}
                disabled={wallet.points < price}
                onClick={() => onBuyTicket(tier)}
                className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{ background: '#285a40', color: '#fffefa' }}
              >
                {copy.buyTicketBtn(price)}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
