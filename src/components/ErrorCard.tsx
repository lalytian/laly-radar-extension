import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { t } from '../lib/i18n';
import type { Lang } from '../types/radar';

interface ErrorCardProps {
  lang: Lang;
  sourceName: string;
  message: string;
  onRetry: () => void;
}

export const ErrorCard: React.FC<ErrorCardProps> = ({ lang, sourceName, message, onRetry }) => {
  return (
    <div
      className="m-3 rounded-xl border p-4 text-center space-y-2.5"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div
        className="mx-auto flex h-9 w-9 items-center justify-center rounded-full"
        style={{ background: 'var(--warn-bg)', color: 'var(--warn-fg)' }}
      >
        <AlertTriangle className="h-4.5 w-4.5" />
      </div>
      <div className="space-y-1">
        <p className="text-[13px] font-semibold">
          {sourceName} {t(lang, 'loadFailedSuffix')}
        </p>
        <p className="text-[11.5px] break-words" style={{ color: 'var(--muted)' }}>
          {message}
        </p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-semibold cursor-pointer"
        style={{
          background: 'var(--soft)',
          borderColor: 'var(--accent)',
          color: 'var(--accent)',
        }}
      >
        <RotateCw className="h-3.5 w-3.5" />
        {t(lang, 'retryLoad')}
      </button>
    </div>
  );
};
