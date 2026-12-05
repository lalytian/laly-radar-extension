import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEEP_ALIVE_TAB_IDS } from '../src/store/workspaceSlice';
import {
  GAME_MALL_EXTRA_SECTIONS,
  GAME_MANIFESTS,
  GAME_PLAYABLE_IDS,
  GAME_TAB_IDS,
  buildGamePetCues,
  ensureGameStorageBridge,
  flushGameStateSave,
  getGameManifest,
  hydrateGameStateOnce,
  hydrateGameWalletOnce,
  isAnyGameTab,
  isPlayableGameTab,
  resetGameBridgeForTest,
  resetGameStoreForTest,
  resetWalletQueueForTest,
  runWalletTransaction,
  scheduleGameStateSave,
  useGameStore,
} from '../src/features/game-platform';
import { addUnconvertedMerit, DEFAULT_GAME_WALLET } from '../src/features/mini-games/gameEconomy';
import { DEFAULT_GOLD_MINES_STATE } from '../src/features/mini-games/goldMinesEngine';

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const PLATFORM_DIR = path.join(SRC_DIR, 'features', 'game-platform');

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function setupMockChromeEnv() {
  const storageMap: Record<string, unknown> = {};
  const storageListeners = new Set<
    (changes: Record<string, chrome.storage.StorageChange>, area: string) => void
  >();
  let addListenerCalls = 0;

  const setSpy = vi.fn(async (items: Record<string, unknown>) => {
    const changes: Record<string, chrome.storage.StorageChange> = {};
    for (const [k, v] of Object.entries(items)) {
      const oldValue = storageMap[k];
      storageMap[k] = structuredClone(v);
      changes[k] = { oldValue, newValue: structuredClone(v) };
    }
    for (const fn of storageListeners) {
      fn(changes, 'local');
    }
  });

  const getSpy = vi.fn(async (keys: string | string[]) => {
    const list = Array.isArray(keys) ? keys : [keys];
    const result: Record<string, unknown> = {};
    for (const k of list) {
      if (k in storageMap) result[k] = structuredClone(storageMap[k]);
    }
    return result;
  });

  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: getSpy,
        set: setSpy,
      },
      onChanged: {
        addListener: (fn: (changes: Record<string, chrome.storage.StorageChange>, area: string) => void) => {
          addListenerCalls += 1;
          storageListeners.add(fn);
        },
        removeListener: (
          fn: (changes: Record<string, chrome.storage.StorageChange>, area: string) => void
        ) => {
          storageListeners.delete(fn);
        },
      },
    },
  });

  return {
    storageMap,
    storageListeners,
    setSpy,
    getSpy,
    getAddListenerCalls: () => addListenerCalls,
  };
}

describe('Game Platform static architecture guardrails', () => {
  it('forbids bare useGameStore() calls without a selector across src/', () => {
    const files = walkFiles(SRC_DIR, ['.ts', '.tsx']);
    const violations: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      if (/\buseGameStore\s*\(\s*\)/.test(text)) {
        violations.push(path.relative(ROOT_DIR, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it('forbids zustand/middleware or persist inside src/features/game-platform/', () => {
    const files = walkFiles(PLATFORM_DIR, ['.ts', '.tsx']);
    expect(files.length).toBeGreaterThanOrEqual(8);
    const violations: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      if (/zustand\/middleware/.test(text) || /\bpersist\s*\(/.test(text)) {
        violations.push(path.relative(ROOT_DIR, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps every file in src/features/game-platform/ strictly under 250 lines', () => {
    const files = walkFiles(PLATFORM_DIR, ['.ts', '.tsx']);
    const oversized: Array<{ file: string; lines: number }> = [];
    for (const file of files) {
      const lineCount = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
      if (lineCount >= 250) {
        oversized.push({ file: path.relative(ROOT_DIR, file), lines: lineCount });
      }
    }
    expect(oversized).toEqual([]);
  });

  it('keeps background entry isolated from game-platform and keeps mini-games out of Keep-Alive', () => {
    const bgText = fs.readFileSync(path.join(SRC_DIR, 'background.ts'), 'utf8');
    expect(/\bzustand\b/.test(bgText)).toBe(false);
    expect(/game-platform/.test(bgText)).toBe(false);

    const keepAliveSet = new Set<string>(KEEP_ALIVE_TAB_IDS);
    for (const id of GAME_TAB_IDS) {
      expect(keepAliveSet.has(id)).toBe(false);
    }
  });
});

describe('Game Platform registry, serialized wallet tx, storage bridge & debounce', () => {
  beforeEach(() => {
    resetGameBridgeForTest();
    resetWalletQueueForTest();
    resetGameStoreForTest();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetGameBridgeForTest();
    resetWalletQueueForTest();
    resetGameStoreForTest();
    vi.unstubAllGlobals();
  });

  it('exposes consistent metadata, manifests, type guards, and pet cues', () => {
    expect([...GAME_PLAYABLE_IDS]).toEqual(['wooden-fish', 'weapon-forge', 'gold-mines']);
    expect([...GAME_TAB_IDS]).toEqual(['wooden-fish', 'weapon-forge', 'gold-mines', 'game-mall']);
    expect(Array.isArray(GAME_MALL_EXTRA_SECTIONS)).toBe(true);

    expect(isPlayableGameTab('wooden-fish')).toBe(true);
    expect(isPlayableGameTab('game-mall')).toBe(false);
    expect(isAnyGameTab('game-mall')).toBe(true);
    expect(isAnyGameTab('deals')).toBe(false);

    for (const id of GAME_PLAYABLE_IDS) {
      const manifest = getGameManifest(id);
      expect(manifest).toBe(GAME_MANIFESTS[id]);
      expect(manifest.storageKey.length).toBeGreaterThan(5);
      expect(manifest.defaultState()).toBeTruthy();
    }

    const cues = buildGamePetCues();
    expect(Object.keys(cues).sort()).toEqual([...GAME_TAB_IDS].sort());
  });

  it('serializes 20 concurrent wallet mutations with zero lost updates', async () => {
    const { storageMap } = setupMockChromeEnv();
    storageMap.laly_radar_game_wallet_v1 = {
      ...DEFAULT_GAME_WALLET,
      points: 100,
      unconvertedMerit: 0,
    };

    await hydrateGameWalletOnce(true);

    const ops = Array.from({ length: 20 }, (_, idx) =>
      runWalletTransaction((latest) => ({
        nextWallet:
          idx % 2 === 0
            ? { ...latest, points: latest.points + 15 }
            : addUnconvertedMerit(latest, 10),
        result: idx,
      }))
    );

    await Promise.all(ops);

    const finalWallet = useGameStore.getState().wallet;
    // 10 additions of +15 points = +150 -> 250; 10 additions of +10 merit = 100 -> 1 auto-converted? No,
    // addUnconvertedMerit keeps unconvertedMerit raw until convertMeritToPoints runs.
    expect(finalWallet.points).toBe(250);
    expect(finalWallet.unconvertedMerit).toBe(100);
    expect((storageMap.laly_radar_game_wallet_v1 as { points: number; unconvertedMerit: number }).points).toBe(
      250
    );
    expect(
      (storageMap.laly_radar_game_wallet_v1 as { points: number; unconvertedMerit: number }).unconvertedMerit
    ).toBe(100);
  });

  it('coalesces rapid gold-mines saves via debounce and flushes immediately on demand', async () => {
    vi.useFakeTimers();
    const { setSpy } = setupMockChromeEnv();

    for (let i = 1; i <= 5; i++) {
      scheduleGameStateSave('gold-mines', {
        ...DEFAULT_GOLD_MINES_STATE,
        chips: 1000 + i * 100,
      });
    }

    // Immediate in-memory cache availability without hitting chrome.storage yet
    expect((useGameStore.getState().gameCache['gold-mines'] as { chips: number }).chips).toBe(1500);
    expect(setSpy).not.toHaveBeenCalled();

    // Advance past gold-mines 250ms debounce -> single coalesced write
    await vi.advanceTimersByTimeAsync(260);
    expect(setSpy).toHaveBeenCalledTimes(1);

    // Queue another write then force immediate flush (simulating unmount/pagehide)
    scheduleGameStateSave('gold-mines', {
      ...DEFAULT_GOLD_MINES_STATE,
      chips: 2200,
    });
    expect(setSpy).toHaveBeenCalledTimes(1);
    flushGameStateSave('gold-mines');
    expect(setSpy).toHaveBeenCalledTimes(2);
    expect((useGameStore.getState().gameCache['gold-mines'] as { chips: number }).chips).toBe(2200);
  });

  it('maintains a single ref-counted storage listener across callers and syncs external changes', async () => {
    const env = setupMockChromeEnv();

    const release1 = ensureGameStorageBridge();
    const release2 = ensureGameStorageBridge();

    expect(env.getAddListenerCalls()).toBe(1);
    expect(env.storageListeners.size).toBe(1);

    await hydrateGameStateOnce('gold-mines', true);

    // Simulate external storage update from another view / SW
    await env.setSpy({
      laly_radar_game_wallet_v1: { ...DEFAULT_GAME_WALLET, points: 999 },
      laly_radar_game_gold_mines_v1: { ...DEFAULT_GOLD_MINES_STATE, chips: 7777 },
    });

    expect(useGameStore.getState().wallet.points).toBe(999);
    expect((useGameStore.getState().gameCache['gold-mines'] as { chips: number }).chips).toBe(7777);

    release1();
    expect(env.storageListeners.size).toBe(1);
    release2();
    expect(env.storageListeners.size).toBe(0);
  });
});
