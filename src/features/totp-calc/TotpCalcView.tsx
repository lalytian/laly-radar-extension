import React, { useEffect, useMemo, useState } from 'react';
import { Clipboard, ImagePlus, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import type { Lang } from '../../types/radar';
import { decodeQrFromFileOrBlob } from '../qr-shortlink/qrCodec';
import { TOTP_COPY } from './totpCopy';
import {
  computeTotpCode,
  parseTotpInputLines,
  type TotpAlgorithm,
  type TotpComputedResult,
} from './totpEngine';
import { useTotpCalcStore } from './useTotpCalcStore';

export interface TotpCalcViewProps {
  lang: Lang;
}

function formatOtpCode(code: string): string {
  if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
  return code;
}

export const TotpCalcView: React.FC<TotpCalcViewProps> = ({ lang }) => {
  const copy = TOTP_COPY[lang];
  const { rawInput, digits, period, algorithm, setRawInput, setOptions, clearAll } =
    useTotpCalcStore(
      useShallow((s) => ({
        rawInput: s.rawInput,
        digits: s.digits,
        period: s.period,
        algorithm: s.algorithm,
        setRawInput: s.setRawInput,
        setOptions: s.setOptions,
        clearAll: s.clearAll,
      }))
    );

  const [tickNowMs, setTickNowMs] = useState(() => Date.now());
  const [results, setResults] = useState<TotpComputedResult[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrErr, setQrErr] = useState('');

  useEffect(() => () => useTotpCalcStore.getState().clearAll(), []);

  const specs = useMemo(
    () => parseTotpInputLines(rawInput, { digits, period, algorithm }),
    [algorithm, digits, period, rawInput]
  );

  useEffect(() => {
    if (specs.length === 0) return;
    const id = setInterval(() => setTickNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [specs.length]);

  useEffect(() => {
    let alive = true;
    if (specs.length === 0) {
      setResults([]);
      return;
    }
    void Promise.all(specs.map((s) => computeTotpCode(s, tickNowMs))).then((res) => {
      if (alive) setResults(res);
    });
    return () => {
      alive = false;
    };
  }, [specs, tickNowMs]);

  const handleQrBlob = async (blob: Blob) => {
    setQrErr('');
    const text = await decodeQrFromFileOrBlob(blob);
    if (!text) {
      setQrErr(copy.qrDecodeFailHint);
      return;
    }
    setRawInput(rawInput.trim() ? `${rawInput.trim()}\n${text}` : text);
    setTickNowMs(Date.now());
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((i) => i.type.startsWith('image/'));
    const file = imgItem?.getAsFile();
    if (file) {
      e.preventDefault();
      void handleQrBlob(file);
    }
  };

  const handleCopy = (id: string, code: string) => {
    if (!code) return;
    void navigator.clipboard?.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1300);
  };

  return (
    <div data-testid="totp-calc-view" className="p-3 pb-14 space-y-2.5 min-w-0 overflow-x-hidden" onPaste={handlePaste}>
      <div className="min-w-0">
        <h2 className="text-[13.5px] font-bold leading-tight truncate" style={{ color: 'var(--ink)' }}>
          {copy.title}
        </h2>
        <p className="text-[10.5px] mt-0.5 break-words leading-snug" style={{ color: 'var(--muted)' }}>
          {copy.subtitle}
        </p>
      </div>

      <div
        data-testid="totp-zero-storage-banner"
        className="flex items-start gap-1.5 rounded-xl border px-2.5 py-2 text-[10.5px]"
        style={{ background: 'rgba(5, 150, 105, 0.08)', borderColor: '#10b981', color: '#047857' }}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5" />
        <span className="leading-snug">{copy.zeroPersistNotice}</span>
      </div>

      <section className="rounded-xl border p-2.5 space-y-2" style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold" style={{ color: 'var(--ink)' }}>
            <KeyRound className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{copy.inputLabel}</span>
          </span>
          <div className="flex items-center gap-1.5">
            <label
              className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              <ImagePlus className="h-3 w-3" />
              <span>{copy.pasteOrUploadBtn}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleQrBlob(file);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              data-testid="totp-clear-btn"
              onClick={clearAll}
              disabled={!rawInput}
              className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer disabled:opacity-40"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: '#dc2626' }}
            >
              <Trash2 className="h-3 w-3" />
              <span>{copy.clearBtn}</span>
            </button>
          </div>
        </div>

        <textarea
          data-testid="totp-secret-input"
          rows={3}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder={copy.inputPlaceholder}
          className="w-full rounded-lg border p-2 text-[11px] font-mono outline-none resize-y"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <div className="flex items-center gap-1">
            <span style={{ color: 'var(--muted)' }}>{copy.digitsLabel}:</span>
            {([6, 8] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setOptions({ digits: d })}
                className="rounded border px-1.5 py-0.5 font-semibold cursor-pointer"
                style={{
                  background: digits === d ? '#285a40' : 'var(--bg)',
                  borderColor: digits === d ? '#285a40' : 'var(--line)',
                  color: digits === d ? '#fffefa' : 'var(--muted)',
                }}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <span style={{ color: 'var(--muted)' }}>{copy.periodLabel}:</span>
            {([30, 60] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setOptions({ period: p })}
                className="rounded border px-1.5 py-0.5 font-semibold cursor-pointer"
                style={{
                  background: period === p ? '#285a40' : 'var(--bg)',
                  borderColor: period === p ? '#285a40' : 'var(--line)',
                  color: period === p ? '#fffefa' : 'var(--muted)',
                }}
              >
                {p}s
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <span style={{ color: 'var(--muted)' }}>{copy.algoLabel}:</span>
            {(['SHA-1', 'SHA-256', 'SHA-512'] as TotpAlgorithm[]).map((alg) => (
              <button
                key={alg}
                type="button"
                onClick={() => setOptions({ algorithm: alg })}
                className="rounded border px-1.5 py-0.5 font-semibold cursor-pointer"
                style={{
                  background: algorithm === alg ? '#285a40' : 'var(--bg)',
                  borderColor: algorithm === alg ? '#285a40' : 'var(--line)',
                  color: algorithm === alg ? '#fffefa' : 'var(--muted)',
                }}
              >
                {alg}
              </button>
            ))}
          </div>
        </div>

        {qrErr && <div className="text-[10.5px] text-[#dc2626]">{qrErr}</div>}
      </section>

      {specs.length === 0 ? (
        <div className="rounded-xl border p-4 text-center text-[11px]" style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}>
          {copy.emptyHint}
        </div>
      ) : (
        <div className="space-y-2">
          {results.map((item) => {
            const pct = Math.max(0, Math.min(100, Math.round((item.remainingSec / item.spec.period) * 100)));
            const urgent = item.remainingSec <= 5;
            return (
              <section
                key={item.spec.id}
                data-testid="totp-code-card"
                className="rounded-xl border p-2.5 space-y-1.5"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                    {item.spec.label}
                  </span>
                  <span className="rounded px-1.5 py-0.5 text-[9.5px] font-medium shrink-0" style={{ background: 'var(--soft)', color: 'var(--muted)' }}>
                    {item.spec.digits} · {item.spec.period}s · {item.spec.algorithm}
                  </span>
                </div>

                {item.error ? (
                  <div className="text-[10.5px] text-[#dc2626]">
                    {item.error === 'UNSUPPORTED_OTP' ? copy.unsupportedOtpHint : copy.invalidBase32Hint}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        data-testid="totp-copy-code-btn"
                        onClick={() => handleCopy(item.spec.id, item.code)}
                        className="inline-flex items-center gap-2 text-[24px] font-extrabold tabular-nums tracking-wider cursor-pointer"
                        style={{ color: urgent ? '#dc2626' : 'var(--accent)' }}
                      >
                        <span>{formatOtpCode(item.code)}</span>
                        <Clipboard className="h-3.5 w-3.5 opacity-75" />
                      </button>

                      <div className="text-right tabular-nums">
                        <div className="text-[12px] font-bold" style={{ color: urgent ? '#dc2626' : 'var(--ink)' }}>
                          {item.remainingSec}s
                        </div>
                        <div className="text-[9.5px]" style={{ color: 'var(--muted)' }}>
                          {copiedId === item.spec.id ? copy.copiedHint : `${copy.nextCodeLabel}: ${formatOtpCode(item.nextCode)}`}
                        </div>
                      </div>
                    </div>

                    <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg)' }}>
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${pct}%`, background: urgent ? '#dc2626' : '#285a40' }}
                      />
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
