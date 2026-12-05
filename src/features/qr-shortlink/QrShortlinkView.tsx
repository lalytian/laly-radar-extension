import React, { useState } from 'react';
import type { Lang } from '../../types/radar';
import { useTotpCalcStore } from '../totp-calc/useTotpCalcStore';
import { QrStudioPanel } from './QrStudioPanel';
import { QR_SHORTLINK_COPY } from './qrShortlinkCopy';
import { ShortlinkPanel } from './ShortlinkPanel';

export interface QrShortlinkViewProps {
  lang: Lang;
  signedIn: boolean;
  getAccessToken: () => Promise<string | undefined>;
  onLogin?: () => void;
  onOpenTotpTab: () => void;
}

export const QrShortlinkView: React.FC<QrShortlinkViewProps> = ({
  lang,
  signedIn,
  getAccessToken,
  onLogin,
  onOpenTotpTab,
}) => {
  const copy = QR_SHORTLINK_COPY[lang];
  const [subTab, setSubTab] = useState<'qr' | 'shortlink'>('qr');
  const [qrSeed, setQrSeed] = useState<string | null>(null);

  const handleImportOtpAuth = (uri: string) => {
    useTotpCalcStore.getState().setRawInput(uri);
    onOpenTotpTab();
  };

  return (
    <div data-testid="qr-shortlink-view" className="p-3 pb-14 space-y-2.5 min-w-0 overflow-x-hidden">
      <div className="min-w-0">
        <h2 className="text-[13.5px] font-bold leading-tight truncate" style={{ color: 'var(--ink)' }}>
          {copy.title}
        </h2>
        <p className="text-[10.5px] mt-0.5 break-words leading-snug" style={{ color: 'var(--muted)' }}>
          {copy.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl border p-1" style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}>
        {(['qr', 'shortlink'] as const).map((tab) => {
          const active = subTab === tab;
          return (
            <button
              key={tab}
              type="button"
              data-testid={`qr-shortlink-subtab-${tab}`}
              onClick={() => setSubTab(tab)}
              className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer truncate px-1 ${active ? 'border shadow-xs' : ''}`}
              style={{
                background: active ? 'var(--paper)' : 'transparent',
                borderColor: active ? 'var(--line)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--muted)',
              }}
            >
              {copy.tabs[tab]}
            </button>
          );
        })}
      </div>

      {subTab === 'qr' ? (
        <QrStudioPanel
          copy={copy}
          seedText={qrSeed}
          onConsumeSeed={() => setQrSeed(null)}
          onImportOtpAuth={handleImportOtpAuth}
        />
      ) : (
        <ShortlinkPanel
          lang={lang}
          signedIn={signedIn}
          copy={copy}
          getAccessToken={getAccessToken}
          onLogin={onLogin}
          onSendToQr={(shortUrl) => {
            setQrSeed(shortUrl);
            setSubTab('qr');
          }}
        />
      )}
    </div>
  );
};
