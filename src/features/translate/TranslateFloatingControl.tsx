import React, { useEffect, useState } from 'react';
import { Languages, Loader2, Replace, RotateCcw } from 'lucide-react';
import type { Lang } from '../../types/radar';
import {
  checkPageTranslateHostPermission,
  queryActivePageTranslationStatus,
  requestPageTranslateHostPermission,
  subscribePageTranslateStatus,
  toggleActivePageTranslation,
} from './translateClient';
import type { PageTranslateMode, PageTranslateStatus } from './types';

interface TranslateFloatingControlProps {
  lang: Lang;
  onOpenQuickTranslate: () => void;
}

export const TranslateFloatingControl: React.FC<TranslateFloatingControlProps> = ({
  lang,
  onOpenQuickTranslate,
}) => {
  const [status, setStatus] = useState<PageTranslateStatus>({
    active: false,
    mode: 'bilingual',
    tgt: 'zh-CN',
    translatedCount: 0,
    pendingCount: 0,
    pausedUntil: null,
  });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void checkPageTranslateHostPermission();
    void queryActivePageTranslationStatus().then((res) => {
      if (mounted && res) setStatus(res);
    });
    const unsub = subscribePageTranslateStatus((next) => {
      if (mounted) setStatus(next);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleTriggerMode = async (mode: PageTranslateMode) => {
    if (busy) return;
    setBusy(true);
    // Request optional_host_permissions directly inside the click user-gesture so sidebar clicks
    // can translate/replace any tab immediately without requiring right-click activeTab.
    await requestPageTranslateHostPermission();
    const res = await toggleActivePageTranslation(lang === 'en' ? 'en' : 'zh-CN', mode);
    setBusy(false);
    setStatus(res);
    if (res.errorMessage) setToast(res.errorMessage);
  };

  const isBilingualActive = status.active && status.mode === 'bilingual';
  const isReplaceActive = status.active && status.mode === 'replace';

  return (
    <div
      data-testid="translate-floating-bar"
      className="pointer-events-none fixed right-3 bottom-3 z-30 flex flex-col items-end gap-1.5"
    >
      {toast && (
        <div
          className="pointer-events-auto max-w-[260px] rounded-lg border px-2.5 py-1.5 text-[10.5px] leading-snug shadow-md"
          style={{
            background: 'var(--paper)',
            borderColor: 'rgba(217, 119, 6, 0.45)',
            color: 'var(--warn-fg)',
          }}
        >
          {toast}
        </div>
      )}
      <div
        className="pointer-events-auto inline-flex items-center overflow-hidden rounded-full border shadow-md"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
      >
        <button
          type="button"
          data-testid="floating-page-translate-btn"
          disabled={busy}
          onClick={() => void handleTriggerMode('bilingual')}
          title={
            isBilingualActive
              ? lang === 'zh' ? '关闭双语翻译并还原原文' : 'Restore original'
              : lang === 'zh' ? '双语对照翻译当前页' : 'Bilingual translate page'
          }
          className="inline-flex h-7 items-center gap-1 px-2 text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-60"
          style={isBilingualActive ? { background: '#285a40', color: '#fffefa' } : undefined}
        >
          {busy ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : isBilingualActive ? (
            <RotateCcw className="h-3 w-3" />
          ) : (
            <Languages className="h-3 w-3" style={{ color: 'var(--accent)' }} />
          )}
          <span>{isBilingualActive ? (lang === 'zh' ? '还原' : 'Off') : lang === 'zh' ? '双语' : 'Bi'}</span>
        </button>

        <button
          type="button"
          data-testid="floating-page-replace-btn"
          disabled={busy}
          onClick={() => void handleTriggerMode('replace')}
          title={
            isReplaceActive
              ? lang === 'zh' ? '关闭整文替换并还原原文' : 'Restore original'
              : lang === 'zh' ? '整文替换翻译当前页' : 'Replace page text'
          }
          className="inline-flex h-7 items-center gap-1 border-l px-2 text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-60"
          style={
            isReplaceActive
              ? { borderColor: 'rgba(255,255,255,0.2)', background: '#285a40', color: '#fffefa' }
              : { borderColor: 'var(--line)', color: 'var(--ink)' }
          }
        >
          <Replace className="h-3 w-3" style={{ color: isReplaceActive ? '#fffefa' : 'var(--accent)' }} />
          <span>{isReplaceActive ? (lang === 'zh' ? '还原' : 'Off') : lang === 'zh' ? '替换' : 'Rep'}</span>
        </button>

        <button
          type="button"
          data-testid="floating-quick-translate-btn"
          onClick={onOpenQuickTranslate}
          title={lang === 'zh' ? '打开小段快捷翻译面板' : 'Open Quick Translate'}
          aria-label={lang === 'zh' ? '打开小段快捷翻译面板' : 'Open Quick Translate'}
          className="inline-flex h-7 items-center justify-center border-l px-2 text-[10.5px] font-bold cursor-pointer hover:opacity-90"
          style={{ borderColor: 'var(--line)', color: 'var(--accent)' }}
        >
          {lang === 'zh' ? '快译' : 'TR'}
        </button>
      </div>
    </div>
  );
};
