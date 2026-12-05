import React, { useEffect, useState } from 'react';
import { Clipboard, ExternalLink, Flame, Link2, QrCode, Trash2 } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { readActiveTabUrl } from './qrCodec';
import type { QrShortlinkCopy } from './qrShortlinkCopy';
import {
  createEphemeralShortlink,
  deleteEphemeralShortlink,
  loadShortlinkHistory,
  saveShortlinkHistory,
  validateShortlinkTarget,
  type ShortlinkItem,
} from './shortlinkClient';

interface ShortlinkPanelProps {
  lang: Lang;
  signedIn: boolean;
  copy: QrShortlinkCopy;
  getAccessToken: () => Promise<string | undefined>;
  onLogin?: () => void;
  onSendToQr: (url: string) => void;
}

const PRESETS: readonly { id: string; zh: string; en: string; ttlSec: number; maxClicks: number }[] = [
  { id: 'burn', zh: '阅后即焚 (1次)', en: 'Burn (1x)', ttlSec: 3600, maxClicks: 1 },
  { id: '5m', zh: '5 分钟', en: '5m', ttlSec: 300, maxClicks: 0 },
  { id: '30m', zh: '30 分钟', en: '30m', ttlSec: 1800, maxClicks: 0 },
  { id: '2h', zh: '2 小时', en: '2h', ttlSec: 7200, maxClicks: 0 },
  { id: '24h', zh: '24 小时', en: '24h', ttlSec: 86400, maxClicks: 0 },
];

export const ShortlinkPanel: React.FC<ShortlinkPanelProps> = ({
  lang,
  signedIn,
  copy,
  getAccessToken,
  onLogin,
  onSendToQr,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [presetId, setPresetId] = useState('burn');
  const [creating, setCreating] = useState(false);
  const [backendPending, setBackendPending] = useState(false);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [rateLimitUntilMs, setRateLimitUntilMs] = useState(0);
  const [countdownSec, setCountdownSec] = useState(0);
  const [errMsg, setErrMsg] = useState('');
  const [history, setHistory] = useState<ShortlinkItem[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    void loadShortlinkHistory().then(setHistory);
  }, []);

  useEffect(() => {
    if (signedIn) setAuthPromptOpen(false);
  }, [signedIn]);

  useEffect(() => {
    if (rateLimitUntilMs <= Date.now()) {
      setCountdownSec(0);
      return;
    }
    const update = () => setCountdownSec(Math.max(0, Math.ceil((rateLimitUntilMs - Date.now()) / 1000)));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [rateLimitUntilMs]);

  const selected = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setBackendPending(false);
    const check = validateShortlinkTarget(urlInput);
    if (!check.ok) {
      setErrMsg(
        check.reason === 'self_domain'
          ? copy.selfDomainHint
          : check.reason === 'private_host'
            ? copy.privateHostHint
            : copy.invalidTargetHint
      );
      return;
    }

    setCreating(true);
    try {
      const token = await getAccessToken().catch(() => undefined);
      const res = await createEphemeralShortlink({
        url: check.url,
        ttlSec: selected.ttlSec,
        maxClicks: selected.maxClicks,
        accessToken: token,
      });
      if (res.ok) {
        const next = await saveShortlinkHistory([res.item, ...history.filter((h) => h.code !== res.item.code)]);
        setHistory(next);
        setUrlInput('');
        setAuthPromptOpen(false);
      } else if (res.code === 'BACKEND_NOT_READY') {
        setBackendPending(true);
      } else if (res.code === 'UNAUTHORIZED') {
        setAuthPromptOpen(true);
      } else if (res.code === 'RATE_LIMITED') {
        const sec = res.retryAfter ?? 30;
        setRateLimitUntilMs(Date.now() + sec * 1000);
      } else {
        setErrMsg(res.message);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (code: string) => {
    const next = await saveShortlinkHistory(history.filter((h) => h.code !== code));
    setHistory(next);
    const token = await getAccessToken().catch(() => undefined);
    void deleteEphemeralShortlink(code, token);
  };

  const handleCopy = (code: string, url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1400);
  };

  return (
    <div data-testid="shortlink-panel" className="space-y-2.5">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl border p-2.5 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
            <Flame className="h-3.5 w-3.5 text-[#d97706]" />
            <span>{copy.shortTitle}</span>
          </span>
          <button
            type="button"
            onClick={() => void readActiveTabUrl().then((u) => { if (u) setUrlInput(u); })}
            className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            <Link2 className="h-3 w-3" />
            <span>{copy.useActiveTabBtn}</span>
          </button>
        </div>

        <input
          type="text"
          data-testid="shortlink-url-input"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder={copy.shortPlaceholder}
          className="w-full h-8 rounded-lg border px-2.5 text-[11px] outline-none"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />

        <div className="space-y-1">
          <div className="text-[10px]" style={{ color: 'var(--muted)' }}>{copy.ttlLabel}</div>
          <div className="flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPresetId(p.id)}
                className="rounded-md border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
                style={{
                  background: presetId === p.id ? '#285a40' : 'var(--bg)',
                  borderColor: presetId === p.id ? '#285a40' : 'var(--line)',
                  color: presetId === p.id ? '#fffefa' : 'var(--muted)',
                }}
              >
                {p[lang]}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          data-testid="shortlink-create-btn"
          disabled={creating || countdownSec > 0 || !urlInput.trim()}
          className="w-full h-8 rounded-lg text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
          style={{ background: '#285a40', color: '#fffefa' }}
        >
          {creating
            ? copy.creatingBtn
            : countdownSec > 0
              ? copy.rateLimitCountdown(countdownSec)
              : copy.createShortBtn}
        </button>

        {countdownSec > 0 && (
          <div data-testid="shortlink-ratelimit-banner" className="text-[10.5px] text-[#b45309]">
            {copy.rateLimitCountdown(countdownSec)}
          </div>
        )}
        {errMsg && <div className="text-[10.5px] text-[#dc2626]">{errMsg}</div>}
      </form>

      {(!signedIn || authPromptOpen) && (
        <div
          data-testid="shortlink-login-banner"
          className="rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-[10.5px]"
          style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        >
          <span className="min-w-0 leading-snug">{copy.loginRequiredHint}</span>
          {onLogin && (
            <button
              type="button"
              data-testid="shortlink-login-cta"
              onClick={onLogin}
              className="shrink-0 rounded-md px-2 py-1 text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
              style={{ background: '#285a40', color: '#fffefa' }}
            >
              {copy.loginCta}
            </button>
          )}
        </div>
      )}

      {backendPending && (
        <div
          data-testid="shortlink-backend-notice"
          className="rounded-xl border p-2.5 space-y-1 text-[10.5px]"
          style={{ background: 'rgba(217, 119, 6, 0.12)', borderColor: '#f59e0b', color: '#92400e' }}
        >
          <div className="font-bold">{copy.backendPendingTitle}</div>
          <div className="leading-snug">{copy.backendPendingBody}</div>
        </div>
      )}

      <section className="rounded-xl border p-2.5 space-y-1.5" style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}>
        <div className="text-[11px] font-bold" style={{ color: 'var(--ink)' }}>{copy.historyTitle}</div>
        {history.length === 0 ? (
          <div className="text-[10.5px] py-2 text-center" style={{ color: 'var(--muted)' }}>{copy.noHistoryHint}</div>
        ) : (
          <div className="space-y-1.5">
            {history.map((item) => {
              const expired = Date.parse(item.expiresAt) <= Date.now();
              return (
                <div key={item.code} className="rounded-lg border p-2 space-y-1 text-[10.5px]" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold font-mono truncate" style={{ color: 'var(--accent)' }}>{item.shortUrl}</span>
                    <span className="rounded px-1.5 py-0.5 text-[9.5px] shrink-0" style={{ background: 'var(--soft)', color: expired ? '#dc2626' : 'var(--muted)' }}>
                      {expired ? copy.expiredLabel : item.maxClicks === 1 ? copy.burnOnceLabel : `${Math.round(item.ttlSec / 60)}m`}
                    </span>
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--muted)' }}>{item.targetUrl}</div>
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <button type="button" onClick={() => handleCopy(item.code, item.shortUrl)} className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] cursor-pointer" style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}>
                      <Clipboard className="h-3 w-3" />
                      <span>{copiedCode === item.code ? copy.copiedHint : copy.copyTextBtn}</span>
                    </button>
                    <button type="button" onClick={() => onSendToQr(item.shortUrl)} className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] cursor-pointer" style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}>
                      <QrCode className="h-3 w-3" />
                      <span>{copy.toQrBtn}</span>
                    </button>
                    <a href={item.shortUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px]" style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button type="button" aria-label="Delete" onClick={() => void handleDelete(item.code)} className="ml-auto p-1 text-[#dc2626] cursor-pointer">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
