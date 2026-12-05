import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeGameAudio,
  playForgeResultSound,
  playForgeStrikeSound,
  playMinesBoomSound,
  playMinesCashoutSound,
  playMinesEventSound,
  playMinesRevealSound,
  playWoodenFishSound,
} from '../src/features/mini-games/sound';
import { ForgeGame } from '../src/features/mini-games/ForgeGame';
import { GameMallView } from '../src/features/mini-games/GameMallView';
import { GoldMinesGame } from '../src/features/mini-games/GoldMinesGame';
import { WoodenFishGame } from '../src/features/mini-games/WoodenFishGame';
import {
  DEFAULT_GAME_WALLET,
  GAME_WALLET_STORAGE_KEY,
  MERIT_PER_POINT,
  addUnconvertedMerit,
  buyMalletUpgrade,
  buyProtectionTicket,
  buyWeaponBlank,
  buyWoodfishUpgrade,
  canClaimDailyFreeBasicTickets,
  claimDailyFreeBasicTickets,
  computeForgeSellValue,
  computeWoodfishTapMerit,
  convertMeritToPoints,
  depositPointsToChips,
  repayMinesDebt,
  sanitizeGameWallet,
  sellForgedWeapon,
  withdrawChipsToPoints,
} from '../src/features/mini-games/gameEconomy';
import {
  DEFAULT_GOLD_MINES_STATE,
  DEFAULT_MINES_CHIPS,
  EMERGENCY_BAILOUT_AMOUNT,
  GOLD_MINES_LEVELS,
  cashOutMinesRound,
  claimMinesBailout,
  computeDebtProfitTax,
  computeFlipDebtInterest,
  computeLevelForChips,
  computeMinesMultiplier,
  computeShallowDecayFactor,
  getMaxGridSizeForWidth,
  getMinesBoardLayout,
  loadGoldMinesState,
  resetGoldMinesState,
  revealMinesTile,
  sanitizeGoldMinesState,
  saveGoldMinesState,
  startMinesRound,
  syncMinesLevelFromChips,
  toggleMinesLevelLock,
  updateMinesConfig,
} from '../src/features/mini-games/goldMinesEngine';
import {
  DEFAULT_FORGE_STATE,
  FORGE_CAST_DURATION_MS,
  FORGE_WEAPONS,
  MAX_FORGE_LEVEL,
  MAX_FORGE_LOGS,
  MAX_PROTECTION_TICKETS,
  attemptFodderForge,
  attemptForge,
  classifyForgeSuccess,
  computeWeaponPower,
  generateForgeFireworkBursts,
  getForgeCastConfig,
  getForgeFireworkQuota,
  getForgeTierRule,
  getForgeVisualTier,
  refillProtectionTickets,
  resetForgeStats,
  sanitizeForgeState,
} from '../src/features/mini-games/forgeEngine';
import {
  DEFAULT_WOODEN_FISH_STATE,
  MAX_WOODEN_FISH_CUSTOM_TEXT_LEN,
  WOODEN_FISH_COMBO_WINDOW_MS,
  WOODEN_FISH_PRESETS,
  applyWoodenFishTap,
  getLocalDateKey,
  getWoodenFishTitle,
  loadWoodenFishState,
  normalizeWoodenFishCustomText,
  resetWoodenFishStats,
  sanitizeWoodenFishState,
  saveWoodenFishState,
  stopWoodenFishAutoInStorage,
} from '../src/features/mini-games/woodenFishEngine';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { isChunkLoadError } from '../src/lib/lazyWithRetry';
import { storageGet, storageRemove, storageSet } from '../src/lib/cache';

describe('woodenFishEngine — standalone tap, combo, midnight rollover & persistence', () => {
  beforeEach(async () => {
    await storageRemove('laly_radar_game_wooden_fish_v1');
  });

  afterEach(async () => {
    await storageRemove('laly_radar_game_wooden_fish_v1');
    vi.unstubAllGlobals();
  });

  it('tracks taps, todayCount, combo streaks, and local midnight rollover cleanly', () => {
    const day1 = new Date('2026-12-01T10:00:00').getTime();
    let state = sanitizeWoodenFishState(DEFAULT_WOODEN_FISH_STATE, getLocalDateKey(day1));

    state = applyWoodenFishTap(state, day1, 0);
    expect(state.totalCount).toBe(1);
    expect(state.todayCount).toBe(1);
    expect(state.comboCount).toBe(1);
    expect(state.bestCombo).toBe(1);

    // Within combo window -> increments combo & bestCombo
    state = applyWoodenFishTap(state, day1 + 300, day1);
    state = applyWoodenFishTap(state, day1 + 600, day1 + 300);
    expect(state.totalCount).toBe(3);
    expect(state.todayCount).toBe(3);
    expect(state.comboCount).toBe(3);
    expect(state.bestCombo).toBe(3);

    // Outside combo window -> resets comboCount to 1 while preserving bestCombo
    const afterPause = day1 + WOODEN_FISH_COMBO_WINDOW_MS + 1000;
    state = applyWoodenFishTap(state, afterPause, day1 + 600);
    expect(state.totalCount).toBe(4);
    expect(state.comboCount).toBe(1);
    expect(state.bestCombo).toBe(3);

    // Next local day -> todayCount resets cleanly while totalCount & bestCombo persist
    const day2 = new Date('2026-12-02T09:00:00').getTime();
    const rolled = sanitizeWoodenFishState(state, getLocalDateKey(day2));
    expect(rolled.todayCount).toBe(0);
    expect(rolled.totalCount).toBe(4);
    expect(rolled.bestCombo).toBe(3);

    const tappedDay2 = applyWoodenFishTap(rolled, day2, afterPause);
    expect(tappedDay2.todayCount).toBe(1);
    expect(tappedDay2.totalCount).toBe(5);
  });

  it('sanitizes corrupt input, clamps custom text length, and saves/loads cleanly', async () => {
    const corrupt = sanitizeWoodenFishState(
      {
        totalCount: -50,
        todayCount: 'bad',
        comboCount: NaN,
        bestCombo: -1,
        customText: 'A'.repeat(40),
        tone: 'unknown-tone',
        skin: 'neon-unknown',
        autoSpeed: 'ludicrous',
        autoEnabled: 'yes',
        muted: 123,
      },
      '2026-12-01'
    );
    expect(corrupt.totalCount).toBe(0);
    expect(corrupt.todayCount).toBe(0);
    expect(corrupt.customText.length).toBe(MAX_WOODEN_FISH_CUSTOM_TEXT_LEN);
    expect(corrupt.tone).toBe('crisp');
    expect(corrupt.skin).toBe('sandalwood');
    expect(corrupt.autoSpeed).toBe('normal');
    expect(corrupt.autoEnabled).toBe(false);
    expect(corrupt.muted).toBe(false);
    expect(normalizeWoodenFishCustomText('   ', 'Merit +1')).toBe('Merit +1');
    expect(WOODEN_FISH_PRESETS.zh.length).toBeGreaterThanOrEqual(4);
    expect(getWoodenFishTitle(0, 'zh')).toBe('初入禅门');
    expect(getWoodenFishTitle(200, 'en')).toBe('Boundless Merit');
    expect(getWoodenFishTitle(5000, 'zh')).toBe('电子佛祖');

    const next = resetWoodenFishStats({ ...corrupt, totalCount: 9, bestCombo: 5, tone: 'cyber', skin: 'cyber' });
    expect(next.totalCount).toBe(0);
    expect(next.bestCombo).toBe(0);
    expect(next.tone).toBe('cyber');
    expect(next.skin).toBe('cyber');

    await saveWoodenFishState(next);
    const loaded = await loadWoodenFishState();
    expect(loaded.tone).toBe('cyber');
    expect(loaded.skin).toBe('cyber');
  });

  it('never persists or auto-resumes autoEnabled across reload or channel disable', async () => {
    const sanitized = sanitizeWoodenFishState(
      { autoEnabled: true, autoSpeed: 'fast', totalCount: 42, tone: 'deep', skin: 'jade' },
      getLocalDateKey()
    );
    expect(sanitized.autoEnabled).toBe(false);
    expect(sanitized.autoSpeed).toBe('fast');
    expect(sanitized.totalCount).toBe(42);
    expect(sanitized.tone).toBe('deep');
    expect(sanitized.skin).toBe('jade');

    await saveWoodenFishState({
      ...DEFAULT_WOODEN_FISH_STATE,
      autoEnabled: true,
      autoSpeed: 'fast',
      totalCount: 15,
    });
    const rawSaved = await storageGet<Record<string, unknown>>('laly_radar_game_wooden_fish_v1');
    expect(rawSaved?.autoEnabled).toBe(false);

    const loaded = await loadWoodenFishState();
    expect(loaded.autoEnabled).toBe(false);
    expect(loaded.autoSpeed).toBe('fast');
    expect(loaded.totalCount).toBe(15);

    // Legacy stored autoEnabled: true is explicitly cleared when channel is disabled
    await storageSet('laly_radar_game_wooden_fish_v1', {
      ...DEFAULT_WOODEN_FISH_STATE,
      autoEnabled: true,
      autoSpeed: 'fast',
      totalCount: 99,
    });
    await stopWoodenFishAutoInStorage();
    const afterStop = await storageGet<Record<string, unknown>>('laly_radar_game_wooden_fish_v1');
    expect(afterStop?.autoEnabled).toBe(false);
    expect(afterStop?.totalCount).toBe(99);
  });
});

describe('forgeEngine — +0..+15 tier rules, protection tickets & fodder isolation', () => {
  it('guarantees +0 -> +6, downgrades on +7..+10 fail, and handles shatter vs protection at +11..+15', () => {
    let state = { ...DEFAULT_FORGE_STATE };
    expect(FORGE_WEAPONS.length).toBe(6);

    // +0..+5 are 100% success even when rng returns 0.999
    for (let i = 0; i < 6; i += 1) {
      expect(getForgeTierRule(i).successRate).toBe(1);
      const res = attemptForge(state, () => 0.999, 1000 + i);
      expect(res.outcome).toBe('success');
      state = res.nextState;
    }
    expect(state.level).toBe(6);
    expect(state.maxLevelEver).toBe(6);

    // +6 -> +7 failure downgrades by 1 level
    const failDowngrade = attemptForge(state, () => 0.95, 2000);
    expect(failDowngrade.outcome).toBe('downgrade');
    expect(failDowngrade.toLevel).toBe(5);

    // +11 fail with protection ON -> consumes 1 ticket and stays safely at +10
    const highWithProtection = { ...state, level: 11, maxLevelEver: 11, protectionTickets: 2, useProtection: true };
    const protectedRes = attemptForge(highWithProtection, () => 0.95, 3000);
    expect(protectedRes.outcome).toBe('protected');
    expect(protectedRes.nextState.level).toBe(10);
    expect(protectedRes.nextState.protectionTickets).toBe(1);
    expect(protectedRes.nextState.protectedCount).toBe(1);
    expect(protectedRes.nextState.shatterCount).toBe(0);

    // +12 fail without protection -> shatters to +0 while keeping maxLevelEver = 12
    const highUnprotected = {
      ...protectedRes.nextState,
      level: 12,
      maxLevelEver: 12,
      useProtection: false,
    };
    const shatteredRes = attemptForge(highUnprotected, () => 0.95, 4000);
    expect(shatteredRes.outcome).toBe('shattered');
    expect(shatteredRes.nextState.level).toBe(0);
    expect(shatteredRes.nextState.maxLevelEver).toBe(12);
    expect(shatteredRes.nextState.shatterCount).toBe(1);
    expect(shatteredRes.nextState.protectionTickets).toBe(1);

    // +15 is capped
    const maxedRes = attemptForge({ ...state, level: MAX_FORGE_LEVEL }, () => 0.0, 5000);
    expect(maxedRes.toLevel).toBe(MAX_FORGE_LEVEL);
    expect(computeWeaponPower(FORGE_WEAPONS[0], 15)).toBeGreaterThan(
      computeWeaponPower(FORGE_WEAPONS[0], 0)
    );
  });

  it('tracks independent fodder streaks, ticket refill caps, log limits & reset cleanly', () => {
    let state = { ...DEFAULT_FORGE_STATE, level: 9, protectionTickets: 18 };
    state = refillProtectionTickets(state, 5);
    expect(state.protectionTickets).toBe(MAX_PROTECTION_TICKETS);

    // Fodder failure increments streak without altering main weapon level or protection tickets
    const fodFail = attemptFodderForge(state, () => 0.99, 6000);
    expect(fodFail.succeeded).toBe(false);
    expect(fodFail.nextState.fodderFailStreak).toBe(1);
    expect(fodFail.nextState.level).toBe(9);
    expect(fodFail.nextState.protectionTickets).toBe(MAX_PROTECTION_TICKETS);

    // Fodder success resets streak back to 0
    const fodOk = attemptFodderForge(fodFail.nextState, () => 0.1, 6100);
    expect(fodOk.succeeded).toBe(true);
    expect(fodOk.nextState.fodderFailStreak).toBe(0);
    expect(fodOk.nextState.fodderTotal).toBe(2);

    // Log cap <= MAX_FORGE_LOGS (12)
    let logged = { ...DEFAULT_FORGE_STATE };
    for (let i = 0; i < 18; i += 1) {
      logged = attemptFodderForge(logged, () => 0.99, 7000 + i).nextState;
    }
    expect(logged.logs).toHaveLength(MAX_FORGE_LOGS);

    const sanitizedCorrupt = sanitizeForgeState({
      weaponId: 'invalid',
      level: 99,
      protectionTickets: 999,
      logs: [{ bad: true }],
    });
    expect(sanitizedCorrupt.weaponId).toBe('wooden-sword');
    expect(sanitizedCorrupt.level).toBe(MAX_FORGE_LEVEL);
    expect(sanitizedCorrupt.protectionTickets).toBe(MAX_PROTECTION_TICKETS);
    expect(sanitizedCorrupt.logs).toEqual([]);

    const reset = resetForgeStats({ ...logged, weaponId: 'frostmourne', fastMode: true });
    expect(reset.level).toBe(0);
    expect(reset.logs).toEqual([]);
    expect(reset.weaponId).toBe('frostmourne');
    expect(reset.fastMode).toBe(true);
  });

  it('scales progressive visual tiers, weapon size, ornament flags, and cast bar duration/color across levels', () => {
    const t0 = getForgeVisualTier(0);
    const t3 = getForgeVisualTier(3);
    const t6 = getForgeVisualTier(6);
    const t9 = getForgeVisualTier(9);
    const t11 = getForgeVisualTier(11);
    const t15 = getForgeVisualTier(15);

    expect(t0.scale).toBeLessThan(t3.scale);
    expect(t3.scale).toBeLessThan(t6.scale);
    expect(t6.scale).toBeLessThan(t9.scale);
    expect(t9.scale).toBeLessThan(t11.scale);
    expect(t11.scale).toBeLessThan(t15.scale);

    expect(t0.showGuardWings).toBe(false);
    expect(t6.showGuardWings).toBe(true);
    expect(t6.showBladeRunes).toBe(false);
    expect(t9.showBladeRunes).toBe(true);
    expect(t9.showFlameFins).toBe(false);
    expect(t11.showFlameFins).toBe(true);
    expect(t11.showDivineHalo).toBe(false);
    expect(t15.showDivineHalo).toBe(true);

    // Cast duration grows strictly monotonically with level & color changes across tiers
    for (let lv = 1; lv < FORGE_CAST_DURATION_MS.length; lv += 1) {
      expect(getForgeCastConfig(lv).durationMs).toBeGreaterThan(
        getForgeCastConfig(lv - 1).durationMs
      );
    }
    const c0 = getForgeCastConfig(0);
    const c4 = getForgeCastConfig(4);
    const c7 = getForgeCastConfig(7);
    const c10 = getForgeCastConfig(10);
    const c12 = getForgeCastConfig(12);
    const c14 = getForgeCastConfig(14);
    expect(c0.durationMs).toBe(320);
    expect(c14.durationMs).toBe(3000);
    expect(new Set([c0.barColor, c4.barColor, c7.barColor, c10.barColor, c12.barColor, c14.barColor]).size).toBe(6);

    // Cumulative progress bar VFX escalation across tiers
    expect(c0.fxLevel).toBe(0);
    expect(c0.hasShimmer).toBe(false);
    expect(c4.fxLevel).toBe(1);
    expect(c4.hasShimmer).toBe(true);
    expect(c4.hasFlicker).toBe(false);
    expect(c7.fxLevel).toBe(2);
    expect(c7.hasFlicker).toBe(true);
    expect(c7.hasTremble).toBe(false);
    expect(c10.fxLevel).toBe(3);
    expect(c10.hasTremble).toBe(true);
    expect(c10.hasSparks).toBe(false);
    expect(c12.fxLevel).toBe(4);
    expect(c12.hasSparks).toBe(true);
    expect(c12.hasFireworks).toBe(false);
    expect(c14.fxLevel).toBe(5);
    expect(c14.hasFireworks).toBe(true);
  });

  it('distinguishes normal vs great success, grants bonus tickets within cap, and preserves log grades', () => {
    // Guaranteed +0..+5 rolls are normal successes with no bonus ticket
    const safeRule = getForgeTierRule(2);
    expect(classifyForgeSuccess(2, 3, safeRule, 0.01)).toBe('normal');
    const lv2Res = attemptForge({ ...DEFAULT_FORGE_STATE, level: 2 }, () => 0.01, 8000);
    expect(lv2Res.outcome).toBe('success');
    expect(lv2Res.successGrade).toBe('normal');
    expect(lv2Res.bonusTicketGranted).toBe(false);
    expect(lv2Res.logEntry.successGrade).toBe('normal');

    // Risky +6 -> +7 lucky crit (roll < 0.8 * 0.35 = 0.28) triggers great success + 1 bonus ticket
    const baseLv6 = { ...DEFAULT_FORGE_STATE, level: 6, maxLevelEver: 6, protectionTickets: 5 };
    const lv6Normal = attemptForge(baseLv6, () => 0.5, 8100);
    expect(lv6Normal.outcome).toBe('success');
    expect(lv6Normal.successGrade).toBe('normal');
    expect(lv6Normal.bonusTicketGranted).toBe(false);
    expect(lv6Normal.nextState.protectionTickets).toBe(5);

    const lv6Great = attemptForge(baseLv6, () => 0.1, 8200);
    expect(lv6Great.outcome).toBe('success');
    expect(lv6Great.successGrade).toBe('great');
    expect(lv6Great.bonusTicketGranted).toBe(true);
    expect(lv6Great.nextState.protectionTickets).toBe(6);
    expect(lv6Great.logEntry.successGrade).toBe('great');

    // Bonus ticket never exceeds MAX_PROTECTION_TICKETS
    const lv9Breakthrough = attemptForge(
      { ...baseLv6, level: 9, maxLevelEver: 9, protectionTickets: MAX_PROTECTION_TICKETS },
      () => 0.45,
      8300
    );
    expect(lv9Breakthrough.outcome).toBe('success');
    expect(lv9Breakthrough.successGrade).toBe('great');
    expect(lv9Breakthrough.bonusTicketGranted).toBe(false);
    expect(lv9Breakthrough.nextState.protectionTickets).toBe(MAX_PROTECTION_TICKETS);

    // +14 -> +15 breakthrough is always great success
    const lv14Win = attemptForge({ ...baseLv6, level: 14, maxLevelEver: 14 }, () => 0.11, 8400);
    expect(lv14Win.outcome).toBe('success');
    expect(lv14Win.successGrade).toBe('great');
    expect(lv14Win.bonusTicketGranted).toBe(true);

    // sanitizeForgeState preserves valid successGrade and tolerates legacy entries without it
    const sanitized = sanitizeForgeState({
      level: 10,
      logs: [
        lv6Great.logEntry,
        {
          id: 'legacy-1',
          ts: 1000,
          isFodder: false,
          weaponId: 'starfall',
          fromLevel: 0,
          toLevel: 1,
          outcome: 'success',
        },
        {
          id: 'bad-grade',
          ts: 1001,
          isFodder: false,
          weaponId: 'starfall',
          fromLevel: 1,
          toLevel: 2,
          outcome: 'success',
          successGrade: 'bogus',
        },
      ],
    });
    expect(sanitized.logs[0].successGrade).toBe('great');
    expect(sanitized.logs[1].successGrade).toBeUndefined();
    expect(sanitized.logs[2].successGrade).toBeUndefined();
  });

  it('enforces per-level large/small firework quotas while randomizing positions and sizes', () => {
    expect(getForgeFireworkQuota(1, 'normal')).toEqual({ largeCount: 0, smallCount: 2 });
    expect(getForgeFireworkQuota(5, 'normal')).toEqual({ largeCount: 1, smallCount: 2 });
    expect(getForgeFireworkQuota(8, 'normal')).toEqual({ largeCount: 1, smallCount: 3 });
    expect(getForgeFireworkQuota(7, 'great')).toEqual({ largeCount: 2, smallCount: 3 });
    expect(getForgeFireworkQuota(10, 'great')).toEqual({ largeCount: 3, smallCount: 4 });
    expect(getForgeFireworkQuota(13, 'great')).toEqual({ largeCount: 4, smallCount: 5 });
    expect(getForgeFireworkQuota(15, 'great')).toEqual({ largeCount: 5, smallCount: 6 });

    const makePrng = (seed0: number) => {
      let s = seed0;
      return () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
      };
    };

    const runA = generateForgeFireworkBursts(10, 'great', makePrng(17));
    const runB = generateForgeFireworkBursts(10, 'great', makePrng(99));

    const largeA = runA.filter((b) => b.size === 'large');
    const smallA = runA.filter((b) => b.size === 'small');
    expect(largeA).toHaveLength(3);
    expect(smallA).toHaveLength(4);
    expect(runA[0].delayMs).toBe(0);

    for (const b of [...runA, ...runB]) {
      expect(b.xRatio).toBeGreaterThanOrEqual(0.14);
      expect(b.xRatio).toBeLessThanOrEqual(0.86);
      expect(b.yRatio).toBeGreaterThanOrEqual(0.1);
      expect(b.yRatio).toBeLessThanOrEqual(0.76);
      if (b.size === 'large') {
        expect(b.radiusPx).toBeGreaterThanOrEqual(62);
        expect(b.radiusPx).toBeLessThanOrEqual(104);
      } else {
        expect(b.radiusPx).toBeGreaterThanOrEqual(30);
        expect(b.radiusPx).toBeLessThanOrEqual(54);
      }
    }

    // Randomized coordinates/radii differ between runs
    expect(runA[0].xRatio).not.toBe(runB[0].xRatio);
    expect(runA[0].radiusPx).not.toBe(runB[0].radiusPx);
  });
});

describe('MiniGames SSR smoke render', () => {
  it('renders WoodenFishGame and ForgeGame cleanly in bilingual SSR', () => {
    const fishHtml = renderToStaticMarkup(React.createElement(WoodenFishGame, { lang: 'en' }));
    expect(fishHtml).toContain('data-testid="fish-stage"');
    expect(fishHtml).toContain('data-mallet-state="resting"');
    expect(fishHtml).toContain('data-mallet-side="right"');
    expect(fishHtml).toContain('data-testid="fish-tap-btn"');
    expect(fishHtml).toContain('data-testid="fish-skin-cyber"');
    expect(fishHtml).toContain('data-testid="fish-rank-badge"');
    expect(fishHtml).toContain('Click woodfish');

    const forgeHtml = renderToStaticMarkup(React.createElement(ForgeGame, { lang: 'zh' }));
    expect(forgeHtml).toContain('data-testid="forge-game"');
    expect(forgeHtml).toContain('data-forge-phase="idle"');
    expect(forgeHtml).toContain('data-sword-anim="idle"');
    expect(forgeHtml).toContain('data-testid="forge-power-value"');
    expect(forgeHtml).toContain('data-testid="forge-enhance-btn"');
    expect(forgeHtml).toContain('data-testid="forge-fodder-btn"');
    expect(forgeHtml).toContain('data-testid="forge-protection-bar"');

    const minesHtml = renderToStaticMarkup(React.createElement(GoldMinesGame, { lang: 'en' }));
    expect(minesHtml).toContain('data-testid="gold-mines-game"');
    expect(minesHtml).toContain('data-testid="mines-board"');
    expect(minesHtml).toContain('data-testid="mines-level-badge"');
    expect(minesHtml).toContain('data-testid="mines-lock-btn"');
    expect(minesHtml).toContain('data-testid="mines-start-btn"');
    expect(minesHtml).not.toContain('data-testid="mines-reset-btn"');
    expect(minesHtml).not.toContain('data-testid="mines-bailout-btn"');

    const mallZh = renderToStaticMarkup(React.createElement(GameMallView, { lang: 'zh' }));
    expect(mallZh).toContain('data-testid="game-mall-view"');
    expect(mallZh).toContain('data-testid="mall-points-balance"');
    expect(mallZh).toContain('data-testid="mall-convert-merit-btn"');

    const mallEn = renderToStaticMarkup(React.createElement(GameMallView, { lang: 'en' }));
    expect(mallEn).toContain('Convert Woodfish Merit');
  });
});

describe('gameEconomy — unified points, woodfish/mallet, forge blanks/tickets, mines chips & debt', () => {
  afterEach(async () => {
    await storageRemove(GAME_WALLET_STORAGE_KEY);
  });

  it('computes woodfish + mallet crit merit and converts uncapped 100:1 with remainder kept', () => {
    expect(computeWoodfishTapMerit(1, 1, () => 0)).toEqual({
      merit: 1,
      isCrit: false,
      baseMerit: 1,
      multiplier: 1,
    });
    expect(computeWoodfishTapMerit(5, 5, () => 0.05)).toEqual({
      merit: 64,
      isCrit: true,
      baseMerit: 16,
      multiplier: 4,
    });
    expect(computeWoodfishTapMerit(5, 5, () => 0.99)).toEqual({
      merit: 16,
      isCrit: false,
      baseMerit: 16,
      multiplier: 1,
    });

    const withMerit = addUnconvertedMerit({ ...DEFAULT_GAME_WALLET }, 555 + MERIT_PER_POINT * 20);
    const conv = convertMeritToPoints(withMerit);
    expect(conv.pointsGained).toBe(25);
    expect(conv.consumedMerit).toBe(2500);
    expect(conv.nextWallet.points).toBe(25);
    expect(conv.nextWallet.unconvertedMerit).toBe(55);
  });

  it('enforces sequential woodfish/mallet upgrades and insufficient points guards', () => {
    const poor = { ...DEFAULT_GAME_WALLET, points: 250 };
    expect(buyWoodfishUpgrade(poor, 2).ok).toBe(false);
    expect(buyMalletUpgrade(poor, 3).reason).toBe('require_sequential_upgrade');

    const m2 = buyMalletUpgrade(poor, 2);
    expect(m2.ok).toBe(true);
    expect(m2.nextWallet.malletLevel).toBe(2);
    expect(m2.nextWallet.points).toBe(50);

    const richWf = buyWoodfishUpgrade({ ...m2.nextWallet, points: 300 }, 2);
    expect(richWf.ok).toBe(true);
    expect(richWf.nextWallet.woodfishLevel).toBe(2);
    expect(richWf.nextWallet.points).toBe(0);
  });

  it('appraises wooden-sword (+10) vs paid blanks (+9), resets anvil on sale, and gates daily free basic tickets', () => {
    // Starter wooden-sword blocks +0..+9, yields 36 at +10
    expect(computeForgeSellValue('wooden-sword', 9)).toBe(0);
    expect(computeForgeSellValue('wooden-sword', 10)).toBe(36);
    // Paid blanks block +6/+8 farming, pay from +9 upward
    expect(computeForgeSellValue('starfall', 8)).toBe(0);
    expect(computeForgeSellValue('starfall', 9)).toBe(160);
    expect(computeForgeSellValue('frostmourne', 10)).toBe(11520);

    let wallet = sanitizeGameWallet({ points: 1000, dailyBasicClaimDate: '' });
    const bought = buyWeaponBlank(wallet, 'starfall', 1);
    expect(bought.ok).toBe(true);
    expect(bought.nextWallet.points).toBe(850);
    expect(bought.nextWallet.weaponBlanks.starfall).toBe(1);

    const sold = sellForgedWeapon(bought.nextWallet, {
      ...DEFAULT_FORGE_STATE,
      weaponId: 'starfall',
      level: 10,
    });
    expect(sold.ok).toBe(true);
    expect(sold.pointsGained).toBe(240);
    expect(sold.nextWallet.points).toBe(1090);
    expect(sold.nextForge.weaponId).toBe('wooden-sword');
    expect(sold.nextForge.level).toBe(0);

    // Daily +2 free basic tickets claim idempotency across local date
    expect(canClaimDailyFreeBasicTickets(sold.nextWallet, '2026-12-02')).toBe(true);
    const claim1 = claimDailyFreeBasicTickets(sold.nextWallet, '2026-12-02');
    expect(claim1.ok).toBe(true);
    expect(claim1.granted).toBe(2);
    expect(claim1.nextWallet.tickets.basic).toBe(4);
    expect(canClaimDailyFreeBasicTickets(claim1.nextWallet, '2026-12-02')).toBe(false);
    expect(claimDailyFreeBasicTickets(claim1.nextWallet, '2026-12-03').granted).toBe(2);

    const advTicket = buyProtectionTicket(claim1.nextWallet, 'advanced', 1);
    expect(advTicket.ok).toBe(false);
    const advTicketOk = buyProtectionTicket({ ...claim1.nextWallet, points: 2000 }, 'advanced', 1);
    expect(advTicketOk.ok).toBe(true);
    expect(advTicketOk.nextWallet.tickets.advanced).toBe(1);
    expect(advTicketOk.nextWallet.points).toBe(500);
  });

  it('handles Mines 1:1 deposit/withdraw, locks withdrawal in debt, repays 1:1, and locks start at -2000', () => {
    const baseMines = { ...DEFAULT_GOLD_MINES_STATE, chips: 1000, phase: 'idle' as const };
    const w0 = { ...DEFAULT_GAME_WALLET, points: 500 };

    // Deposit + withdraw in positive state
    const dep = depositPointsToChips(w0, baseMines, 500);
    expect(dep.ok).toBe(true);
    expect(dep.nextWallet.points).toBe(0);
    expect(dep.nextMines.chips).toBe(1500);
    expect(dep.nextMines.level).toBe(2);

    const wd = withdrawChipsToPoints(dep.nextWallet, dep.nextMines, 500);
    expect(wd.ok).toBe(true);
    expect(wd.nextWallet.points).toBe(500);
    expect(wd.nextMines.chips).toBe(1000);

    // Debt state locks withdrawal & deposit, supports 1:1 repay
    const debtMines = { ...DEFAULT_GOLD_MINES_STATE, chips: -600, phase: 'idle' as const };
    expect(withdrawChipsToPoints(w0, debtMines, 100).ok).toBe(false);
    expect(depositPointsToChips(w0, debtMines, 100).ok).toBe(false);

    const rep = repayMinesDebt(w0, debtMines, 500);
    expect(rep.ok).toBe(true);
    expect(rep.repaid).toBe(500);
    expect(rep.nextWallet.points).toBe(0);
    expect(rep.nextMines.chips).toBe(-100);

    // Credit-limit lock at <= -2000 prevents starting rounds
    const maxDebtMines = { ...DEFAULT_GOLD_MINES_STATE, chips: -2000, phase: 'idle' as const };
    const blocked = startMinesRound(maxDebtMines, 360);
    expect(blocked).toBe(maxDebtMines);
  });
});

describe('goldMinesEngine — levels, width cap, lock, 6 events, penalty mines & negative debt', () => {
  afterEach(async () => {
    await storageRemove('laly_radar_game_gold_mines_v1');
  });

  it('auto-upgrades levels with chips, scales starting multipliers & wagers, and caps grids to panel width', () => {
    expect(computeLevelForChips(-500)).toBe(1);
    expect(computeLevelForChips(1500)).toBe(2);
    expect(computeLevelForChips(10000)).toBe(4);
    expect(computeLevelForChips(150000)).toBe(7);

    // Width -> max NxN grid calculation (up to 10x10 = 100 tiles)
    expect(getMaxGridSizeForWidth(300)).toBe(6);
    expect(getMaxGridSizeForWidth(360)).toBe(7);
    expect(getMaxGridSizeForWidth(420)).toBe(8);
    expect(getMaxGridSizeForWidth(480)).toBe(9);
    expect(getMaxGridSizeForWidth(540)).toBe(10);

    // Lv.7 wants 10x10: at 360px capped to 7x7 with widthCapped=true; at 540px full 10x10
    const narrowLayout = getMinesBoardLayout(7, 360);
    expect(narrowLayout.targetGrid).toBe(10);
    expect(narrowLayout.effectiveGrid).toBe(7);
    expect(narrowLayout.widthCapped).toBe(true);
    expect(narrowLayout.requiredWidthPx).toBe(520);

    const wideLayout = getMinesBoardLayout(7, 540);
    expect(wideLayout.effectiveGrid).toBe(10);
    expect(wideLayout.totalTiles).toBe(100);
    expect(wideLayout.widthCapped).toBe(false);

    // Level scaling raises multiplier efficiency while starting unflipped multiplier stays 0
    expect(computeMinesMultiplier(16, 3, 0, { baseMultiplier: 1.0 })).toBe(0);
    const mLv1At3 = computeMinesMultiplier(49, 10, 3, { baseMultiplier: 1.0 });
    const mLv4At3 = computeMinesMultiplier(49, 10, 3, { baseMultiplier: 1.03 });
    expect(mLv1At3).toBeGreaterThan(1.0);
    expect(mLv4At3).toBeGreaterThan(mLv1At3);

    const upgraded = syncMinesLevelFromChips({ ...DEFAULT_GOLD_MINES_STATE, chips: 12000 });
    expect(upgraded.level).toBe(4);
    expect(upgraded.gridSize).toBe(7);
    expect(upgraded.bet).toBeGreaterThanOrEqual(100);

    // Manual level lock preserves Lv.4 map & base multiplier even if chips go negative
    const locked = toggleMinesLevelLock(upgraded);
    expect(locked.levelLocked).toBe(true);
    const syncedNegative = syncMinesLevelFromChips({ ...locked, chips: -800 });
    expect(syncedNegative.level).toBe(4);
    expect(syncedNegative.gridSize).toBe(7);

    // Unlocking reverts to chips-based Lv.1
    const unlocked = toggleMinesLevelLock(syncedNegative);
    expect(unlocked.levelLocked).toBe(false);
    expect(unlocked.level).toBe(1);
    expect(unlocked.gridSize).toBe(4);
  });

  it('resolves all 6 event tiles (CRUD + super lucky/unlucky) and shield absorption cleanly', () => {
    const basePlaying = {
      ...DEFAULT_GOLD_MINES_STATE,
      level: 4,
      gridSize: 6 as const,
      mineCount: 5,
      bet: 100,
      phase: 'playing' as const,
      mineIndices: [30, 31, 32, 33, 34],
      penaltyMineIndices: [30],
      eventTiles: [
        { index: 0, kind: 'inspect' as const, triggered: false },
        { index: 1, kind: 'remove_mine' as const, triggered: false },
        { index: 2, kind: 'add_bonus' as const, triggered: false },
        { index: 3, kind: 'mutate_board' as const, triggered: false },
        { index: 4, kind: 'super_lucky' as const, triggered: false },
        { index: 5, kind: 'super_unlucky' as const, triggered: false },
      ],
    };

    const rInspect = revealMinesTile(basePlaying, 0, () => 0.1);
    expect(rInspect.triggeredEvent).toBe('inspect');
    expect(rInspect.nextState.flaggedMineIndices.length).toBeGreaterThanOrEqual(1);

    const rRemove = revealMinesTile(rInspect.nextState, 1, () => 0.1);
    expect(rRemove.triggeredEvent).toBe('remove_mine');
    expect(rRemove.nextState.defusedMineIndices).toHaveLength(1);
    expect(rRemove.nextState.mineIndices).toHaveLength(4);

    // add_bonus grants +0.25x and 1-step Shield that blocks hitting an unflagged mine!
    const rBonus = revealMinesTile(rRemove.nextState, 2, () => 0.1);
    expect(rBonus.triggeredEvent).toBe('add_bonus');
    expect(rBonus.nextState.activeBuffs.some((b) => b.kind === 'shield' && b.remainingSteps === 1)).toBe(true);

    const hiddenMine = rBonus.nextState.mineIndices.find(
      (m) => !rBonus.nextState.flaggedMineIndices.includes(m)
    )!;
    const blockedHit = revealMinesTile(rBonus.nextState, hiddenMine, () => 0.1);
    expect(blockedHit.hitMine).toBe(false);
    expect(blockedHit.shieldBlocked).toBe(true);
    expect(blockedHit.nextState.phase).toBe('playing');

    const rMutate = revealMinesTile(blockedHit.nextState, 3, () => 0.2);
    expect(rMutate.triggeredEvent).toBe('mutate_board');
    expect(rMutate.nextState.activeBuffs.some((b) => b.kind === 'mutate_boost')).toBe(true);

    const rLucky = revealMinesTile(rMutate.nextState, 4, () => 0.1);
    expect(rLucky.triggeredEvent).toBe('super_lucky');
    expect(rLucky.nextState.bonusMultiplierFactor).toBeGreaterThan(1.3);
    expect(rLucky.nextState.chips).toBeGreaterThan(rMutate.nextState.chips);

    // super_unlucky deducts penalty and adds an extra hidden mine
    const rUnlucky = revealMinesTile(basePlaying, 5, () => 0.2);
    expect(rUnlucky.triggeredEvent).toBe('super_unlucky');
    expect(rUnlucky.penaltyDeducted).toBe(120);
    expect(rUnlucky.nextState.mineIndices).toHaveLength(6);
  });

  it('supports negative debt, per-flip interest, penalty mine super-payout, 25% profit skim & bailout', async () => {
    expect(computeFlipDebtInterest(100)).toBe(0);
    expect(computeFlipDebtInterest(-500)).toBe(15);
    expect(computeDebtProfitTax(100, 500)).toBe(0);
    expect(computeDebtProfitTax(-200, 400)).toBe(100);

    // Starting in negative debt -> per-flip interest deducted, immediate 1-flip cashout skims 25% & advances shallow streak
    const inDebt = {
      ...DEFAULT_GOLD_MINES_STATE,
      chips: -400,
      roundStartChips: -300,
      roundSpent: 100,
      bet: 100,
      level: 1,
      gridSize: 4 as const,
      mineCount: 3,
      phase: 'playing' as const,
      mineIndices: [10, 11, 12],
      penaltyMineIndices: [10],
    };

    const safeFlip1 = revealMinesTile(inDebt, 0);
    expect(safeFlip1.interestDeducted).toBe(12);
    expect(safeFlip1.nextState.chips).toBe(-400 - safeFlip1.interestDeducted);
    expect(safeFlip1.nextState.totalInterestPaid).toBe(safeFlip1.interestDeducted);

    const cashed = cashOutMinesRound(safeFlip1.nextState);
    expect(cashed.cashed).toBe(true);
    expect(cashed.nextState.shallowCashoutStreak).toBe(0);
    expect(cashed.interestTaxPaid).toBeGreaterThan(0);
    expect(cashed.payout).toBe(cashed.grossPayout - cashed.interestTaxPaid);
    expect(cashed.netProfit).toBe(cashed.nextState.chips - (-300));

    // Hitting a Penalty Mine triggers extra 1.5x super penalty even driving chips further negative
    const penaltyHit = revealMinesTile(inDebt, 10);
    expect(penaltyHit.hitMine).toBe(true);
    expect(penaltyHit.penaltyDeducted).toBe(150);
    expect(penaltyHit.nextState.chips).toBeLessThan(-400);
    expect(penaltyHit.nextState.lastNetProfit).toBe(penaltyHit.nextState.chips - (-300));
    expect(penaltyHit.nextState.shallowCashoutStreak).toBe(0);

    // Emergency bailout only unlocks when chips <= -2000
    expect(claimMinesBailout({ ...DEFAULT_GOLD_MINES_STATE, chips: -500 }).chips).toBe(-500);
    expect(claimMinesBailout({ ...DEFAULT_GOLD_MINES_STATE, chips: -2200 }).chips).toBe(
      -2200 + EMERGENCY_BAILOUT_AMOUNT
    );

    // Config, full round start & storage persistence
    const cfg = updateMinesConfig(DEFAULT_GOLD_MINES_STATE, { mineCount: 5, bet: 100 });
    const round = startMinesRound(cfg, 360, () => 0.42);
    expect(round.phase).toBe('playing');
    expect(round.mineIndices).toHaveLength(5);
    expect(round.roundStartChips).toBe(DEFAULT_MINES_CHIPS);
    expect(round.chips).toBe(DEFAULT_MINES_CHIPS - 100);
    expect(round.roundSpent).toBe(100);

    await saveGoldMinesState(cashed.nextState);
    const loaded = await loadGoldMinesState();
    expect(loaded.wins).toBe(1);
    expect(loaded.shallowCashoutStreak).toBe(0);
    expect(sanitizeGoldMinesState({ chips: -77, levelLocked: true, lockedLevel: 5 }).level).toBe(5);
    expect(resetGoldMinesState({ ...loaded, muted: true }).chips).toBe(DEFAULT_MINES_CHIPS);
  });

  it('allows Lv.1 1-tile farming freely while gating stealth fee, decay & lossStreak protection to Lv.2+', () => {
    // Lv.1 (chips < 1500): classic 1.21x payout repeats freely without stealth cut or decay
    let lv1Sim = { ...DEFAULT_GOLD_MINES_STATE, chips: 1000, bet: 25 };
    for (let r = 0; r < 4; r += 1) {
      const st = startMinesRound(lv1Sim, 360, () => 0.3);
      const safeTile = Array.from({ length: 16 }, (_, i) => i).find(
        (i) => !st.mineIndices.includes(i)
      )!;
      const cash = cashOutMinesRound(revealMinesTile(st, safeTile).nextState);
      expect(cash.cashed).toBe(true);
      expect(cash.multiplier).toBe(1.21);
      expect(cash.payout).toBe(30);
      expect(cash.netProfit).toBe(5);
      expect(cash.nextState.shallowCashoutStreak).toBe(0);
      expect(cash.nextState.lossStreak).toBe(0);
      lv1Sim = cash.nextState;
    }

    // Exhaustive EV verification for Lv.2..Lv.7: strictly negative EV across all presets & depths
    for (const tier of GOLD_MINES_LEVELS.filter((t) => t.level >= 2)) {
      const N = tier.targetGrid;
      const totalTiles = N * N;
      for (const mines of tier.minePresets) {
        const safeTotal = totalTiles - mines;

        for (const bet of tier.betPresets) {
          let prob = 1;
          for (let k = 1; k <= Math.min(12, safeTotal); k += 1) {
            prob *= (totalTiles - mines - (k - 1)) / (totalTiles - (k - 1));
            const mult = computeMinesMultiplier(totalTiles, mines, k, {
              level: tier.level,
              baseMultiplier: tier.baseMultiplier,
              shallowCashoutStreak: 0,
            });
            const expectedReturn = prob * Math.floor(bet * mult);
            expect(expectedReturn).toBeLessThan(bet);
          }
        }
      }
    }

    // Decay curve unit sanity
    expect(computeShallowDecayFactor(0)).toBe(1);
    expect(computeShallowDecayFactor(1)).toBe(0.88);
    expect(computeShallowDecayFactor(10)).toBe(0.35);

    // Lv.2+ consecutive 1-tile cashouts: yield strictly drops round by round until deeply negative
    let sim = {
      ...syncMinesLevelFromChips({ ...DEFAULT_GOLD_MINES_STATE, chips: 2000 }),
      mineCount: 5,
      bet: 50,
    };
    const payouts: number[] = [];
    const nets: number[] = [];
    for (let r = 0; r < 6; r += 1) {
      const started = startMinesRound(sim, 360, () => 0.3);
      expect(started.level).toBe(2);
      expect(started.chips).toBe(sim.chips - 50);
      const eventSet = new Set(started.eventTiles.map((e) => e.index));
      const safeTile = Array.from({ length: 25 }, (_, i) => i).find(
        (i) => !started.mineIndices.includes(i) && !eventSet.has(i)
      )!;
      const rev = revealMinesTile(started, safeTile);
      expect(rev.nextState.chips).toBe(started.chips);
      const cashed = cashOutMinesRound(rev.nextState);
      expect(cashed.cashed).toBe(true);
      payouts.push(cashed.payout);
      nets.push(cashed.netProfit);
      expect(cashed.netProfit).toBe(cashed.nextState.chips - sim.chips);
      sim = cashed.nextState;
    }
    expect(payouts).toEqual([56, 49, 42, 35, 28, 22]);
    expect(sim.shallowCashoutStreak).toBe(6);
    expect(nets[1]).toBeLessThan(0);
    expect(nets[5]).toBeLessThan(nets[1]);

    // Revealing 2+ safe tiles recovers full multiplier & resets shallowCashoutStreak to 0
    const deepStart = startMinesRound(sim, 360, () => 0.3);
    const deepEvents = new Set(deepStart.eventTiles.map((e) => e.index));
    const deepSafe = Array.from({ length: 25 }, (_, i) => i).filter(
      (i) => !deepStart.mineIndices.includes(i) && !deepEvents.has(i)
    );
    const d1 = revealMinesTile(deepStart, deepSafe[0]).nextState;
    const d2 = revealMinesTile(d1, deepSafe[1]).nextState;
    const deepCash = cashOutMinesRound(d2);
    expect(deepCash.cashed).toBe(true);
    expect(deepCash.nextState.shallowCashoutStreak).toBe(0);
    expect(deepCash.netProfit).toBeGreaterThan(0);

    // Busting also resets any accumulated shallowCashoutStreak & adds lossStreak at Lv.2+
    const preBustStart = startMinesRound(deepCash.nextState, 360, () => 0.3);
    const pbEvents = new Set(preBustStart.eventTiles.map((e) => e.index));
    const preBustSafe = Array.from({ length: 25 }, (_, i) => i).find(
      (i) => !preBustStart.mineIndices.includes(i) && !pbEvents.has(i)
    )!;
    const streakBeforeBust = cashOutMinesRound(
      revealMinesTile(preBustStart, preBustSafe).nextState
    ).nextState;
    expect(streakBeforeBust.shallowCashoutStreak).toBe(1);
    const bustRound = startMinesRound(streakBeforeBust, 360, () => 0.3);
    const busted = revealMinesTile(bustRound, bustRound.mineIndices[0]);
    expect(busted.hitMine).toBe(true);
    expect(busted.nextState.shallowCashoutStreak).toBe(0);
    expect(busted.nextState.lossStreak).toBe(1);

    // Consecutive failures protect Lv.2+ player: 2 consecutive busts grant 2 full un-decayed 1-tile recoveries
    let protState = {
      ...syncMinesLevelFromChips({ ...DEFAULT_GOLD_MINES_STATE, chips: 2000 }),
      mineCount: 5,
      bet: 50,
    };
    for (let b = 0; b < 2; b += 1) {
      const r = startMinesRound(protState, 360, () => 0.3);
      const hit = revealMinesTile(r, r.mineIndices[0]);
      expect(hit.hitMine).toBe(true);
      protState = hit.nextState;
    }
    expect(protState.lossStreak).toBe(2);
    expect(protState.shallowCashoutStreak).toBe(0);

    // Recovery round 1 -> full 1.12x payout (56, net +6), shallowCashoutStreak stays 0, lossStreak -> 1
    const recStart1 = startMinesRound(protState, 360, () => 0.3);
    const rEv1 = new Set(recStart1.eventTiles.map((e) => e.index));
    const recSafe1 = Array.from({ length: 25 }, (_, i) => i).find(
      (i) => !recStart1.mineIndices.includes(i) && !rEv1.has(i)
    )!;
    const recCash1 = cashOutMinesRound(revealMinesTile(recStart1, recSafe1).nextState);
    expect(recCash1.payout).toBe(56);
    expect(recCash1.netProfit).toBe(6);
    expect(recCash1.nextState.lossStreak).toBe(1);
    expect(recCash1.nextState.shallowCashoutStreak).toBe(0);

    // Recovery round 2 -> ALSO full 1.12x payout (56, net +6), shallowCashoutStreak stays 0, lossStreak -> 0
    const recStart2 = startMinesRound(recCash1.nextState, 360, () => 0.3);
    const rEv2 = new Set(recStart2.eventTiles.map((e) => e.index));
    const recSafe2 = Array.from({ length: 25 }, (_, i) => i).find(
      (i) => !recStart2.mineIndices.includes(i) && !rEv2.has(i)
    )!;
    const recCash2 = cashOutMinesRound(revealMinesTile(recStart2, recSafe2).nextState);
    expect(recCash2.payout).toBe(56);
    expect(recCash2.netProfit).toBe(6);
    expect(recCash2.nextState.lossStreak).toBe(0);
    expect(recCash2.nextState.shallowCashoutStreak).toBe(0);

    // Post-recovery 1st profitable 1-tile cashout starts shallow streak (=1), next round decays to 49
    const post1 = startMinesRound(recCash2.nextState, 360, () => 0.3);
    const pEv1 = new Set(post1.eventTiles.map((e) => e.index));
    const postSafe1 = Array.from({ length: 25 }, (_, i) => i).find(
      (i) => !post1.mineIndices.includes(i) && !pEv1.has(i)
    )!;
    const postCash1 = cashOutMinesRound(revealMinesTile(post1, postSafe1).nextState);
    expect(postCash1.payout).toBe(56);
    expect(postCash1.nextState.shallowCashoutStreak).toBe(1);

    const post2 = startMinesRound(postCash1.nextState, 360, () => 0.3);
    const pEv2 = new Set(post2.eventTiles.map((e) => e.index));
    const postSafe2 = Array.from({ length: 25 }, (_, i) => i).find(
      (i) => !post2.mineIndices.includes(i) && !pEv2.has(i)
    )!;
    const postCash2 = cashOutMinesRound(revealMinesTile(post2, postSafe2).nextState);
    expect(postCash2.payout).toBe(49);
    expect(postCash2.netProfit).toBe(-1);

    // Non-profitable 1-tile cashout at streak 0 (Lv.2 2-mine bet=50 -> payout 48, net -2) does not advance streak
    const nonProfitRound = startMinesRound(
      {
        ...DEFAULT_GOLD_MINES_STATE,
        chips: 2000,
        level: 2,
        gridSize: 5 as const,
        mineCount: 2,
        bet: 50,
      },
      360,
      () => 0.3
    );
    const npEv = new Set(nonProfitRound.eventTiles.map((e) => e.index));
    const npSafe = Array.from({ length: 25 }, (_, i) => i).find(
      (i) => !nonProfitRound.mineIndices.includes(i) && !npEv.has(i)
    )!;
    const npCash = cashOutMinesRound(revealMinesTile(nonProfitRound, npSafe).nextState);
    expect(npCash.netProfit).toBeLessThanOrEqual(0);
    expect(npCash.nextState.shallowCashoutStreak).toBe(0);
  });
});

describe('sound.ts — modal acoustic wooden fish synthesis & cleanup', () => {
  afterEach(() => {
    closeGameAudio();
    vi.unstubAllGlobals();
  });

  function installFakeAudioContext() {
    const contexts: FakeAudioContext[] = [];

    class FakeAudioContext {
      state = 'running';
      currentTime = 1.0;
      sampleRate = 48000;
      destination = {};
      closed = false;
      buffersCreated = 0;
      delaysCreated = 0;
      gainsCreated = 0;
      oscs: Array<{ setAt: number; rampTo: number; type: string; stopAt: number }> = [];
      filters: Array<{ type: string; freq: number }> = [];
      bufferStops: number[] = [];
      createdNodes: Array<{ disconnect: ReturnType<typeof vi.fn> }> = [];
      transientSources: Array<{ onended: (() => void) | null }> = [];

      constructor() {
        contexts.push(this);
      }
      private track<T extends object>(node: T): T & { disconnect: ReturnType<typeof vi.fn> } {
        const tracked = Object.assign(node, { disconnect: vi.fn() });
        this.createdNodes.push(tracked);
        return tracked;
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        this.closed = true;
        this.state = 'closed';
        return Promise.resolve();
      }
      createBuffer(_ch: number, length: number, _rate: number) {
        this.buffersCreated += 1;
        const arr = new Float32Array(length);
        return {
          duration: length / this.sampleRate,
          getChannelData: () => arr,
        };
      }
      createGain() {
        this.gainsCreated += 1;
        return this.track({
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        });
      }
      createBiquadFilter() {
        const rec = { type: 'lowpass', freq: 0 };
        this.filters.push(rec);
        const node = this.track({
          get type() {
            return rec.type;
          },
          set type(val: string) {
            rec.type = val;
          },
          frequency: {
            setValueAtTime: (v: number) => {
              rec.freq = v;
            },
          },
          Q: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
        });
        return node;
      }
      createDelay() {
        this.delaysCreated += 1;
        return this.track({
          delayTime: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
        });
      }
      createOscillator() {
        const rec = { setAt: 0, rampTo: 0, type: 'sine', stopAt: 0 };
        this.oscs.push(rec);
        const node = this.track({
          onended: null as (() => void) | null,
          get type() {
            return rec.type;
          },
          set type(v: string) {
            rec.type = v;
          },
          frequency: {
            setValueAtTime: (v: number) => {
              rec.setAt = v;
            },
            exponentialRampToValueAtTime: (v: number) => {
              rec.rampTo = v;
            },
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: (when = 0) => {
            rec.stopAt = when;
          },
        });
        this.transientSources.push(node);
        return node;
      }
      createBufferSource() {
        const stops = this.bufferStops;
        const node = this.track({
          onended: null as (() => void) | null,
          buffer: null as unknown,
          connect: vi.fn(),
          start: vi.fn(),
          stop: (when = 0) => {
            stops.push(when);
          },
        });
        this.transientSources.push(node);
        return node;
      }
    }

    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('window', {
      ...(typeof window !== 'undefined' ? window : {}),
      AudioContext: FakeAudioContext,
    });
    return contexts;
  }

  it('synthesizes 3 rigid modal tones cleanly, caches noise buffer, and cleans up on unmount', () => {
    const contexts = installFakeAudioContext();

    playWoodenFishSound('crisp', { offsetRatio: 0.25 });
    playWoodenFishSound('deep', { offsetRatio: 0 });
    playWoodenFishSound('cyber', { offsetRatio: 0.9 });

    expect(contexts).toHaveLength(1);
    const ctx = contexts[0];
    // Noise buffer created once and reused across all 3 strikes
    expect(ctx.buffersCreated).toBe(1);
    // 3 modal partials per strike * 3 tones = 9 oscillators, none sweeping more than 8%
    expect(ctx.oscs).toHaveLength(9);
    for (const osc of ctx.oscs) {
      const ratio = osc.setAt / osc.rampTo;
      expect(ratio).toBeGreaterThan(0.99);
      expect(ratio).toBeLessThan(1.08);
    }
    // Bandpass mallet exciters + lowpass warmth/reflection filters + early-reflection delays present
    expect(ctx.filters.some((f) => f.type === 'bandpass')).toBe(true);
    expect(ctx.filters.some((f) => f.type === 'lowpass')).toBe(true);
    expect(ctx.delaysCreated).toBe(3);

    closeGameAudio();
    expect(ctx.closed).toBe(true);

    // Subsequent strike cleanly spins up a fresh AudioContext & cached buffer
    playWoodenFishSound('crisp');
    expect(contexts).toHaveLength(2);
    expect(contexts[1].buffersCreated).toBe(1);
    closeGameAudio();
  });

  it('reuses O(1) output bus across 50 strikes and disconnects all transient & bus nodes on finish/close', () => {
    const contexts = installFakeAudioContext();

    for (let i = 0; i < 50; i += 1) {
      playWoodenFishSound('crisp', { offsetRatio: 0.2 });
    }

    expect(contexts).toHaveLength(1);
    const ctx = contexts[0];
    // Output bus (1 strikeBus + 2 lowpass filters + 1 delay + 1 reflGain) created ONCE across 50 strikes
    expect(ctx.delaysCreated).toBe(1);
    expect(ctx.filters.filter((f) => f.type === 'lowpass')).toHaveLength(2);

    // Triggering onended on every transient source disconnects all transient oscillators/buffers/gains/bandpasses
    for (const src of ctx.transientSources) {
      expect(typeof src.onended).toBe('function');
      src.onended?.();
    }
    closeGameAudio();
    expect(ctx.closed).toBe(true);
    for (const node of ctx.createdNodes) {
      expect(node.disconnect).toHaveBeenCalledTimes(1);
    }
  });

  it('scales forge success pitch across consecutive streaks & level thresholds, and keeps shatter short', () => {
    const contexts = installFakeAudioContext();

    // Streak 1, 2, 3 at low level climbs pentatonically
    playForgeResultSound('success', { level: 2, streak: 1 });
    const ctx = contexts[0];
    const oscS1 = ctx.oscs[0].setAt;

    const beforeS2 = ctx.oscs.length;
    playForgeResultSound('success', { level: 2, streak: 2 });
    const oscS2 = ctx.oscs[beforeS2].setAt;

    const beforeS3 = ctx.oscs.length;
    playForgeResultSound('success', { level: 2, streak: 3 });
    const oscS3 = ctx.oscs[beforeS3].setAt;
    expect(oscS2).toBeGreaterThan(oscS1);
    expect(oscS3).toBeGreaterThan(oscS2);

    // Crossing +10 and +13 jumps octave/register & adds chord voices
    const beforeLv10 = ctx.oscs.length;
    playForgeResultSound('success', { level: 10, streak: 1 });
    const oscLv10 = ctx.oscs[beforeLv10].setAt;
    expect(oscLv10).toBeGreaterThan(oscS1 * 1.9);

    const beforeLv14 = ctx.oscs.length;
    playForgeResultSound('success', { level: 14, streak: 1 });
    const oscLv14 = ctx.oscs[beforeLv14].setAt;
    expect(oscLv14).toBeGreaterThan(oscLv10);
    const lv14OscCount = ctx.oscs.length - beforeLv14;
    expect(lv14OscCount).toBe(4);

    // Great success layers high-octave sparkle tones + firework pop noise crackles
    const beforeGreatOsc = ctx.oscs.length;
    const beforeGreatBuf = ctx.bufferStops.length;
    playForgeResultSound('success', { level: 10, streak: 2, isGreat: true });
    expect(ctx.oscs.length - beforeGreatOsc).toBeGreaterThan(lv14OscCount);
    expect(ctx.bufferStops.length - beforeGreatBuf).toBe(2);

    // Strike sound & short crisp shatter (<= 140ms from currentTime = 1.0)
    playForgeStrikeSound(12);
    const beforeShatterOsc = ctx.oscs.length;
    const beforeShatterBuf = ctx.bufferStops.length;
    playForgeResultSound('shattered');
    const shatterOscs = ctx.oscs.slice(beforeShatterOsc);
    const shatterBufs = ctx.bufferStops.slice(beforeShatterBuf);
    expect(shatterOscs.length).toBeGreaterThanOrEqual(3);
    expect(shatterBufs.length).toBe(1);
    for (const o of shatterOscs) {
      expect(o.stopAt - ctx.currentTime).toBeLessThanOrEqual(0.14);
    }
    expect(shatterBufs[0] - ctx.currentTime).toBeLessThanOrEqual(0.14);

    // Gold Mines audio synthesis
    const beforeMines = ctx.oscs.length;
    playMinesRevealSound(3);
    playMinesEventSound('lucky');
    playMinesEventSound('unlucky');
    playMinesEventSound('utility');
    playMinesCashoutSound(2.5);
    playMinesBoomSound();
    expect(ctx.oscs.length).toBeGreaterThan(beforeMines + 10);
  });

  it('skips creating AudioContext or oscillators for auto-taps when context is missing or suspended', () => {
    const contexts = installFakeAudioContext();

    // Auto-tap before any user gesture must not allocate an AudioContext or oscillators
    playWoodenFishSound('crisp', { isAuto: true });
    expect(contexts).toHaveLength(0);

    // Unlock via gesture, then simulate suspended context -> still skips scheduling nodes
    playWoodenFishSound('crisp', { isAuto: false });
    expect(contexts).toHaveLength(1);
    const ctx = contexts[0];
    const oscBefore = ctx.oscs.length;

    ctx.state = 'suspended';
    playWoodenFishSound('crisp', { isAuto: true });
    playWoodenFishSound('crisp', { isAuto: false });
    expect(ctx.oscs.length).toBe(oscBefore);
  });
});

describe('ErrorBoundary & lazyWithRetry — zero blank-screen recovery', () => {
  it('detects dynamic chunk load errors and renders recoverable fallback UI', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: assets/GoldMinesGame-123.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Normal runtime bug'))).toBe(false);

    const err = new TypeError('Failed to fetch dynamically imported module');
    const derived = ErrorBoundary.getDerivedStateFromError(err);
    expect(derived.hasError).toBe(true);
    expect(derived.error).toBe(err);

    const boundary = new ErrorBoundary({
      lang: 'zh',
      scope: 'view',
      resetKey: 'gold-mines',
      children: React.createElement('div', null, 'OK'),
    });
    boundary.state = derived;
    const html = renderToStaticMarkup(boundary.render() as React.ReactElement);
    expect(html).toContain('data-testid="error-boundary-fallback"');
    expect(html).toContain('data-testid="error-boundary-retry"');
    expect(html).toContain('data-testid="error-boundary-reload"');
    expect(html).toContain('当前视图加载异常');
  });
});
