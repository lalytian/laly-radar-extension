import { create } from 'zustand';
import type { IpCheckStoreState } from './types';

function createInitialIpCheckData() {
  return {
    activeSubTab: 'network' as const,
    lastResult: null,
    lastMeta: null,
    lastError: null,
    loadingBasic: false,
    loadingDeep: false,
    rateLimitUntilMs: 0,
    targetIpDraft: '',
    webrtc: null,
    aiPings: [],
    splitRoutes: [],
    echoHeaders: null,
    loadingFrontendProbes: false,
    envReport: null,
    loadingEnv: false,
    builtinSplitEnabled: {
      'laly-echo': true,
      'ipify-v4': true,
      'ipify-v64': true,
      ipwho: true,
      ipsb: true,
      ipinfo: true,
      geojs: true,
      'ipip-cn': true,
    },
    customSources: [],
    customSourcesLoaded: false,
    sites: [],
    sitesLoaded: false,
  };
}

/** Ephemeral in-memory Store for ip-check results (zero persist, survives channel switches cleanly). */
export const useIpCheckStore = create<IpCheckStoreState>()((set) => ({
  ...createInitialIpCheckData(),
  setActiveSubTab: (activeSubTab) => set({ activeSubTab }),
  setLastResult: (data, meta) =>
    set({
      lastResult: data,
      lastMeta: meta,
      lastError: null,
    }),
  setLastError: (err) => set({ lastError: err }),
  setLoadingBasic: (loading) =>
    set((s) => (s.loadingBasic === loading ? s : { loadingBasic: loading })),
  setLoadingDeep: (loading) =>
    set((s) => (s.loadingDeep === loading ? s : { loadingDeep: loading })),
  setRateLimitUntilMs: (untilMs) => set({ rateLimitUntilMs: untilMs }),
  setTargetIpDraft: (draft) => set({ targetIpDraft: draft }),
  setFrontendProbeResults: (patch) => set((s) => ({ ...s, ...patch })),
  setEchoHeaders: (echoHeaders) => set({ echoHeaders }),
  setEnvReport: (envReport) => set({ envReport }),
  setLoadingEnv: (loadingEnv) =>
    set((s) => (s.loadingEnv === loadingEnv ? s : { loadingEnv })),
  setBuiltinSplitEnabled: (id, enabled) =>
    set((s) => ({
      builtinSplitEnabled: { ...s.builtinSplitEnabled, [id]: enabled },
    })),
  setCustomSources: (sources, loaded = true) =>
    set({ customSources: sources, customSourcesLoaded: loaded }),
  setSites: (sites, loaded = true) => set({ sites, sitesLoaded: loaded }),
  reset: () => set(createInitialIpCheckData()),
}));

export function resetIpCheckStoreForTest(): void {
  useIpCheckStore.getState().reset();
}
