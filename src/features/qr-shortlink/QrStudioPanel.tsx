import React, { useEffect, useState } from 'react';
import { Clipboard, Download, ExternalLink, ImagePlus, KeyRound, Link2, QrCode } from 'lucide-react';
import {
  decodeQrFromFileOrBlob,
  generateQrDataUrl,
  generateQrSvg,
  readActiveTabUrl,
  type QrErrorLevel,
} from './qrCodec';
import type { QrShortlinkCopy } from './qrShortlinkCopy';

interface QrStudioPanelProps {
  copy: QrShortlinkCopy;
  seedText: string | null;
  onConsumeSeed: () => void;
  onImportOtpAuth: (uri: string) => void;
}

const ECC_LEVELS: readonly QrErrorLevel[] = ['L', 'M', 'Q', 'H'];

export const QrStudioPanel: React.FC<QrStudioPanelProps> = ({
  copy,
  seedText,
  onConsumeSeed,
  onImportOtpAuth,
}) => {
  const [input, setInput] = useState('https://lalyvip.com/');
  const [ecc, setEcc] = useState<QrErrorLevel>('M');
  const [pngUrl, setPngUrl] = useState('');
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [decodedText, setDecodedText] = useState('');
  const [decodeErr, setDecodeErr] = useState('');

  useEffect(() => {
    if (seedText) {
      setInput(seedText);
      onConsumeSeed();
    }
  }, [onConsumeSeed, seedText]);

  useEffect(() => {
    let alive = true;
    if (!input.trim()) {
      setPngUrl('');
      return;
    }
    void generateQrDataUrl(input, ecc).then((url) => {
      if (alive) setPngUrl(url);
    });
    return () => {
      alive = false;
    };
  }, [ecc, input]);

  const handleDecodeBlob = async (blob: Blob) => {
    setDecodeErr('');
    const result = await decodeQrFromFileOrBlob(blob);
    if (result) setDecodedText(result);
    else setDecodeErr(copy.decodeFailHint);
  };

  const handlePasteImage = (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((i) => i.type.startsWith('image/'));
    const file = imgItem?.getAsFile();
    if (file) {
      e.preventDefault();
      void handleDecodeBlob(file);
    }
  };

  const handleCopyPng = async () => {
    if (!pngUrl) return;
    try {
      const blob = await (await fetch(pngUrl)).blob();
      const ClipboardItemCtor = (globalThis as unknown as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
      if (ClipboardItemCtor && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })]);
        setCopiedFlag(true);
        setTimeout(() => setCopiedFlag(false), 1500);
      }
    } catch {
      // Clipboard write unavailable in headless/unfocused contexts
    }
  };

  const triggerDownload = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.click();
  };

  const handleDownloadSvg = async () => {
    const svg = await generateQrSvg(input, ecc);
    if (!svg) return;
    const blobUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    triggerDownload(blobUrl, 'laly-qr.svg');
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  };

  const isOtpAuth = /^otpauth:\/\//i.test(decodedText.trim());
  const isHttpUrl = /^https?:\/\//i.test(decodedText.trim());

  return (
    <div data-testid="qr-studio-panel" className="space-y-2.5" onPaste={handlePasteImage}>
      {/* Generator Card */}
      <section className="rounded-xl border p-2.5 space-y-2" style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
            <QrCode className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{copy.genTitle}</span>
          </span>
          <button
            type="button"
            data-testid="qr-use-tab-url"
            onClick={() => void readActiveTabUrl().then((u) => { if (u) setInput(u); })}
            className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            <Link2 className="h-3 w-3" />
            <span>{copy.useActiveTabBtn}</span>
          </button>
        </div>

        <textarea
          data-testid="qr-text-input"
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={copy.genPlaceholder}
          className="w-full rounded-lg border p-2 text-[11px] outline-none resize-y"
          style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 text-[10px]">
            <span style={{ color: 'var(--muted)' }}>{copy.eccLabel}:</span>
            {ECC_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setEcc(lvl)}
                className="rounded border px-1.5 py-0.5 font-semibold cursor-pointer"
                style={{
                  background: ecc === lvl ? '#285a40' : 'var(--bg)',
                  borderColor: ecc === lvl ? '#285a40' : 'var(--line)',
                  color: ecc === lvl ? '#fffefa' : 'var(--muted)',
                }}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleCopyPng()}
              disabled={!pngUrl}
              className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <Clipboard className="h-3 w-3" />
              <span>{copiedFlag ? copy.copiedHint : copy.copyPngBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => { if (pngUrl) triggerDownload(pngUrl, 'laly-qr.png'); }}
              disabled={!pngUrl}
              className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <Download className="h-3 w-3" />
              <span>{copy.downloadPngBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadSvg()}
              disabled={!input.trim()}
              className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <Download className="h-3 w-3" />
              <span>{copy.downloadSvgBtn}</span>
            </button>
          </div>
        </div>

        {pngUrl && (
          <div className="flex justify-center rounded-lg border py-2.5 bg-white" style={{ borderColor: 'var(--line)' }}>
            <img data-testid="qr-preview-img" src={pngUrl} alt="QR Code" className="h-36 w-36 object-contain" />
          </div>
        )}
      </section>

      {/* Decoder Card */}
      <section
        className="rounded-xl border p-2.5 space-y-2"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer?.files?.[0];
          if (file) void handleDecodeBlob(file);
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
            <ImagePlus className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{copy.decodeTitle}</span>
          </span>
          <label
            className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            <span>{copy.chooseFileBtn}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleDecodeBlob(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <p className="text-[10.5px]" style={{ color: 'var(--muted)' }}>{copy.decodeHint}</p>
        {decodeErr && <div className="text-[10.5px] text-[#dc2626]">{decodeErr}</div>}

        {decodedText && (
          <div data-testid="qr-decoded-box" className="rounded-lg border p-2 space-y-1.5" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
            <div className="text-[10px] font-semibold" style={{ color: 'var(--muted)' }}>{copy.decodedLabel}</div>
            <div className="text-[11px] font-mono break-all" style={{ color: 'var(--ink)' }}>{decodedText}</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(decodedText)}
                className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-medium cursor-pointer"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <Clipboard className="h-3 w-3" />
                <span>{copy.copyTextBtn}</span>
              </button>
              {isHttpUrl && (
                <a
                  href={decodedText}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-medium"
                  style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>{copy.openUrlBtn}</span>
                </a>
              )}
              {isOtpAuth && (
                <button
                  type="button"
                  data-testid="qr-send-to-totp"
                  onClick={() => onImportOtpAuth(decodedText)}
                  className="inline-flex h-6 items-center gap-1 rounded px-2 text-[10px] font-semibold cursor-pointer"
                  style={{ background: '#285a40', color: '#fffefa' }}
                >
                  <KeyRound className="h-3 w-3" />
                  <span>{copy.sendToTotpBtn}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
