import { create } from 'zustand';
import type { TotpAlgorithm } from './totpEngine';

export interface TotpCalcStoreState {
  rawInput: string;
  digits: 6 | 8;
  period: 30 | 60;
  algorithm: TotpAlgorithm;
  setRawInput: (raw: string) => void;
  setOptions: (patch: { digits?: 6 | 8; period?: 30 | 60; algorithm?: TotpAlgorithm }) => void;
  clearAll: () => void;
}

const INITIAL_STATE = {
  rawInput: '',
  digits: 6 as const,
  period: 30 as const,
  algorithm: 'SHA-1' as TotpAlgorithm,
};

/** Strictly ephemeral in-memory store for 2FA secret calculation (ZERO persistence). */
export const useTotpCalcStore = create<TotpCalcStoreState>()((set) => ({
  ...INITIAL_STATE,
  setRawInput: (rawInput) => set({ rawInput }),
  setOptions: (patch) => set((s) => ({ ...s, ...patch })),
  clearAll: () => set({ ...INITIAL_STATE }),
}));

export function resetTotpCalcStoreForTest(): void {
  useTotpCalcStore.getState().clearAll();
}
