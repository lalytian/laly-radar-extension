import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import type { Lang } from '../../types/radar';
import { evaluateAiEnvAudit } from './envAuditEngine';
import { collectBrowserEnvSnapshot } from './envFingerprintProbes';
import { evaluateEnvFingerprintReport } from './envScoreEngine';
import { fetchIpCheck, isPrivateOrLoopbackIp } from './ipCheckClient';
import { IP_CHECK_COPY } from './ipCheckCopy';
import { enrichIpCheckData } from './ipCheckEnrich';
import {
  loadCustomIpSources,
  runAiConnectivityProbes,
  runSplitRouteProbes,
  runWebRtcLeakProbe,
} from './ipCheckProbes';
import { loadIpCheckSites } from './ipCheckSitesStore';
import { IpCheckActionBar } from './IpCheckActionBar';
import { IpCheckEnvPanel } from './IpCheckEnvPanel';
import { IpCheckProbesSection } from './IpCheckProbesSection';
import { IpCheckRiskSection } from './IpCheckRiskSection';
import { IpCheckSitesPanel } from './IpCheckSitesPanel';
import { IpCheckSummaryCard } from './IpCheckSummaryCard';
import { IpSourcesModal } from './IpSourcesModal';
import type { IpCheckSubTab } from './types';
import { useIpCheckStore } from './useIpCheckStore';

export interface IpCheckViewProps {
  lang: Lang;
  signedIn: boolean;
  getAccessToken: () => Promise<string | undefined>;
  onLogin?: () => void;
}

export const IpCheckView: React.FC<IpCheckViewProps> = ({
  lang,
  signedIn,
  getAccessToken,
  onLogin,
}) => {
  const copy = IP_CHECK_COPY[lang];
  const {
    activeSubTab,
    lastResult,
    lastMeta,
    lastError,
    loadingBasic,
    loadingDeep,
    rateLimitUntilMs,
    targetIpDraft,
    webrtc,
    aiPings,
    splitRoutes,
    echoHeaders,
    loadingFrontendProbes,
    envReport,
    loadingEnv,
    builtinSplitEnabled,
    customSources,
    customSourcesLoaded,
    sites,
    sitesLoaded,
    setActiveSubTab,
    setLastResult,
    setLastError,
    setLoadingBasic,
    setLoadingDeep,
    setRateLimitUntilMs,
    setTargetIpDraft,
    setFrontendProbeResults,
    setEnvReport,
    setLoadingEnv,
    setBuiltinSplitEnabled,
    setCustomSources,
    setSites,
  } = useIpCheckStore(
    useShallow((s) => ({
      activeSubTab: s.activeSubTab, lastResult: s.lastResult, lastMeta: s.lastMeta,
      lastError: s.lastError, loadingBasic: s.loadingBasic, loadingDeep: s.loadingDeep,
      rateLimitUntilMs: s.rateLimitUntilMs, targetIpDraft: s.targetIpDraft, webrtc: s.webrtc,
      aiPings: s.aiPings, splitRoutes: s.splitRoutes, echoHeaders: s.echoHeaders,
      loadingFrontendProbes: s.loadingFrontendProbes, envReport: s.envReport, loadingEnv: s.loadingEnv,
      builtinSplitEnabled: s.builtinSplitEnabled, customSources: s.customSources,
      customSourcesLoaded: s.customSourcesLoaded, sites: s.sites, sitesLoaded: s.sitesLoaded,
      setActiveSubTab: s.setActiveSubTab, setLastResult: s.setLastResult, setLastError: s.setLastError,
      setLoadingBasic: s.setLoadingBasic, setLoadingDeep: s.setLoadingDeep,
      setRateLimitUntilMs: s.setRateLimitUntilMs, setTargetIpDraft: s.setTargetIpDraft,
      setFrontendProbeResults: s.setFrontendProbeResults, setEnvReport: s.setEnvReport,
      setLoadingEnv: s.setLoadingEnv, setBuiltinSplitEnabled: s.setBuiltinSplitEnabled,
      setCustomSources: s.setCustomSources, setSites: s.setSites,
    }))
  );

  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [countdownSec, setCountdownSec] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (rateLimitUntilMs <= Date.now()) {
      setCountdownSec(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((rateLimitUntilMs - Date.now()) / 1000));
      setCountdownSec(rem);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [rateLimitUntilMs]);

  const runFrontendProbes = useCallback(
    async (exitIp: string | null, signal: AbortSignal, sources = customSources) => {
      setFrontendProbeResults({ loadingFrontendProbes: true });
      const [rtcRes, pingRes, splitRes] = await Promise.all([
        runWebRtcLeakProbe(exitIp, signal),
        runAiConnectivityProbes(signal),
        runSplitRouteProbes({ lang, enabledBuiltins: builtinSplitEnabled, customSources: sources, signal }),
      ]);
      if (signal.aborted) return;
      const echoHeadersFromProbe =
        splitRes.find((r) => r.id === 'laly-echo' && r.echoHeaders)?.echoHeaders ?? echoHeaders;
      setFrontendProbeResults({
        webrtc: rtcRes,
        aiPings: pingRes,
        splitRoutes: splitRes,
        echoHeaders: echoHeadersFromProbe,
        loadingFrontendProbes: false,
      });
    },
    [builtinSplitEnabled, customSources, echoHeaders, lang, setFrontendProbeResults]
  );

  const runBackendCheck = useCallback(
    async (mode: 'basic' | 'deep', targetIp?: string) => {
      abortRef.current?.abort('superseded');
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (targetIp && isPrivateOrLoopbackIp(targetIp)) {
        setLastError({ code: 'INVALID_IP_TARGET', message: copy.invalidIpHint });
        return;
      }

      if (mode === 'basic') setLoadingBasic(true);
      else setLoadingDeep(true);
      setLastError(null);

      try {
        const token = await getAccessToken().catch(() => undefined);
        const parsed = await fetchIpCheck({ mode, ip: targetIp, accessToken: token, signal: ctrl.signal });
        if (ctrl.signal.aborted) return;
        if (parsed.ok) {
          setLastResult(parsed.data, parsed.meta);
          if (mode === 'basic' || !targetIp) {
            void runFrontendProbes(parsed.data.ip, ctrl.signal);
          }
        } else {
          setLastError(parsed.error);
          if (parsed.error.code === 'RATE_LIMITED' && parsed.error.retry_after) {
            setRateLimitUntilMs(Date.now() + parsed.error.retry_after * 1000);
          }
          if (mode === 'basic') {
            void runFrontendProbes(lastResult?.ip ?? null, ctrl.signal);
          }
        }
      } catch {
        // Ignore aborts
      } finally {
        if (!ctrl.signal.aborted) {
          setLoadingBasic(false);
          setLoadingDeep(false);
        }
      }
    },
    [
      copy.invalidIpHint,
      getAccessToken,
      lastResult?.ip,
      runFrontendProbes,
      setLastError,
      setLastResult,
      setLoadingBasic,
      setLoadingDeep,
      setRateLimitUntilMs,
      signedIn,
    ]
  );

  useEffect(() => {
    let alive = true;
    const init = async () => {
      const loadedSources = customSourcesLoaded ? customSources : await loadCustomIpSources();
      if (!alive) return;
      if (!customSourcesLoaded) {
        setCustomSources(loadedSources, true);
      }
      if (!useIpCheckStore.getState().lastResult) {
        void runBackendCheck('basic');
      }
    };
    void init();
    return () => {
      alive = false;
      abortRef.current?.abort('unmount');
      setLoadingBasic(false);
      setLoadingDeep(false);
    };
    // Run only once on channel mount; memory store preserves cached data across tab switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data: displayResult, enrichedBy } = useMemo(
    () => enrichIpCheckData(lastResult, splitRoutes),
    [lastResult, splitRoutes]
  );

  const runEnvCheck = useCallback(async () => {
    setLoadingEnv(true);
    try {
      const st = useIpCheckStore.getState();
      const snapshot = await collectBrowserEnvSnapshot();
      const { data: curDisplay } = enrichIpCheckData(st.lastResult, st.splitRoutes);
      setEnvReport(evaluateEnvFingerprintReport(snapshot, curDisplay, st.webrtc, st.splitRoutes, st.echoHeaders));
    } finally {
      setLoadingEnv(false);
    }
  }, [setEnvReport, setLoadingEnv]);

  useEffect(() => {
    if (activeSubTab === 'env' && !envReport && !loadingEnv) {
      void runEnvCheck();
    }
    if (activeSubTab === 'sites' && !sitesLoaded) {
      void loadIpCheckSites().then((loaded) => setSites(loaded, true));
    }
  }, [activeSubTab, envReport, loadingEnv, runEnvCheck, setSites, sitesLoaded]);

  const auditReport = useMemo(
    () => evaluateAiEnvAudit(displayResult, webrtc, splitRoutes),
    [displayResult, webrtc, splitRoutes]
  );

  const errorBanner = useMemo(() => {
    if (!lastError) return null;
    if (lastError.code === 'QUOTA_EXCEEDED') {
      return { text: copy.guestQuotaHint, showLogin: !signedIn };
    }
    if (lastError.code === 'UNAUTHORIZED') {
      return { text: copy.guestTargetBlockedHint, showLogin: !signedIn };
    }
    if (lastError.code === 'INVALID_IP_TARGET') {
      return { text: copy.invalidIpHint, showLogin: false };
    }
    if (lastError.code === 'RATE_LIMITED') {
      const sec = countdownSec > 0 ? countdownSec : (lastError.retry_after ?? 30);
      return { text: copy.rateLimitHint(sec), showLogin: false };
    }
    return { text: lastError.message, showLogin: false };
  }, [copy, countdownSec, lastError, signedIn]);

  const busy = loadingBasic || loadingDeep;

  return (
    <div data-testid="ip-check-view" className="p-3 pb-14 space-y-2.5 min-w-0 overflow-x-hidden">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex-1 min-w-0">
          <h2 className="text-[13.5px] font-bold leading-tight truncate" style={{ color: 'var(--ink)' }}>
            {copy.title}
          </h2>
          <p className="text-[10.5px] mt-0.5 break-words leading-snug" style={{ color: 'var(--muted)' }}>
            {copy.subtitle}
          </p>
        </div>
        <button
          type="button"
          data-testid="ip-check-sources-btn"
          onClick={() => setSourcesOpen((v) => !v)}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium cursor-pointer whitespace-nowrap"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <Settings2 className="h-3 w-3" />
          <span>{copy.sourcesBtn}</span>
        </button>
      </div>

      {/* 3 Sub-Tabs: IP & Routes / Env Audit / Check Sites */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border p-1" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
        {(['network', 'env', 'sites'] as const).map((tab: IpCheckSubTab) => {
          const active = activeSubTab === tab;
          return (
            <button
              key={tab}
              type="button"
              data-testid={`ip-check-subtab-${tab}`}
              onClick={() => setActiveSubTab(tab)}
              className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer truncate px-1 ${active ? 'border shadow-xs' : ''}`}
              style={{
                background: active ? 'var(--paper)' : 'transparent',
                borderColor: active ? 'var(--line)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--muted)',
              }}
            >
              {copy.subTabs[tab]}
            </button>
          );
        })}
      </div>

      {sourcesOpen && activeSubTab === 'network' && (
        <IpSourcesModal
          lang={lang}
          copy={copy}
          builtinSplitEnabled={builtinSplitEnabled}
          customSources={customSources}
          onToggleBuiltin={setBuiltinSplitEnabled}
          onUpdateCustomSources={(next) => setCustomSources(next, true)}
          onClose={() => setSourcesOpen(false)}
        />
      )}

      {activeSubTab === 'network' && (
        <div className="space-y-2.5">
          <IpCheckActionBar
            copy={copy}
            signedIn={signedIn}
            busy={busy}
            loadingBasic={loadingBasic}
            loadingDeep={loadingDeep}
            currentMode={displayResult?.mode ?? null}
            countdownSec={countdownSec}
            targetIpDraft={targetIpDraft}
            errorBanner={errorBanner}
            onChangeDraft={setTargetIpDraft}
            onRefreshBasic={() => void runBackendCheck('basic')}
            onRunDeep={() => void runBackendCheck('deep')}
            onQueryTarget={() => void runBackendCheck('deep', targetIpDraft)}
            onLogin={onLogin}
          />
          {displayResult && (
            <IpCheckSummaryCard lang={lang} copy={copy} data={displayResult} enrichedBy={enrichedBy} />
          )}
          {displayResult && (
            <IpCheckRiskSection
              lang={lang}
              signedIn={signedIn}
              copy={copy}
              data={displayResult}
              meta={lastMeta}
              loadingDeep={loadingDeep}
              onRunDeep={() => void runBackendCheck('deep')}
            />
          )}
          <IpCheckProbesSection
            lang={lang}
            copy={copy}
            audit={auditReport}
            webrtc={webrtc}
            aiPings={aiPings}
            splitRoutes={splitRoutes}
            loadingProbes={loadingFrontendProbes}
          />
        </div>
      )}

      {activeSubTab === 'env' && (
        <IpCheckEnvPanel
          lang={lang}
          copy={copy}
          report={envReport}
          loading={loadingEnv}
          onRecheck={() => void runEnvCheck()}
        />
      )}

      {activeSubTab === 'sites' && (
        <IpCheckSitesPanel
          lang={lang}
          copy={copy}
          sites={sites}
          onUpdateSites={(next) => setSites(next, true)}
        />
      )}
    </div>
  );
};
