import React from 'react';
import { Check, Copy, Globe2, Languages, Loader2, MousePointerClick, Replace, RotateCcw } from 'lucide-react';
import type { Lang } from '../../types/radar';
import type { PageTranslateMode, PageTranslateStatus } from './types';

interface PageTranslateBannerProps {
  lang: Lang;
  status: PageTranslateStatus;
  busy: boolean;
  onTriggerMode: (mode: PageTranslateMode) => void;
}

export const PageTranslateBanner: React.FC<PageTranslateBannerProps> = ({
  lang,
  status,
  busy,
  onTriggerMode,
}) => {
  const btnStyle = (active: boolean) =>
    active
      ? { background: '#285a40', borderColor: '#285a40', color: '#fffefa' }
      : { background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' };

  return (
    <div
      className="rounded-lg border p-2 space-y-1.5"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold"
          style={{ color: 'var(--ink)' }}
        >
          <Globe2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span>{lang === 'zh' ? '当前网页翻译（视口懒加载）' : 'Current Page Translate'}</span>
        </div>
        {status.active && (
          <button
            type="button"
            data-testid="l2-page-translate-restore"
            disabled={busy}
            onClick={() => onTriggerMode(status.mode)}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{ background: 'var(--soft)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>{lang === 'zh' ? '还原原文' : 'Restore'}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          data-testid="l2-page-translate-toggle"
          disabled={busy}
          onClick={() => onTriggerMode('bilingual')}
          className="inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
          style={btnStyle(status.active && status.mode === 'bilingual')}
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Languages className="h-3 w-3" />}
          <span>{lang === 'zh' ? '双语对照' : 'Bilingual'}</span>
        </button>

        <button
          type="button"
          data-testid="l2-page-translate-replace"
          disabled={busy}
          onClick={() => onTriggerMode('replace')}
          className="inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
          style={btnStyle(status.active && status.mode === 'replace')}
        >
          <Replace className="h-3 w-3" />
          <span>{lang === 'zh' ? '整文替换' : 'Replace'}</span>
        </button>

        <button
          type="button"
          data-testid="l2-page-translate-snippet"
          disabled={busy}
          onClick={() => onTriggerMode('snippet')}
          className="inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
          style={btnStyle(status.active && status.mode === 'snippet')}
        >
          <MousePointerClick className="h-3 w-3" />
          <span>{lang === 'zh' ? '小段快译' : 'Snippet'}</span>
        </button>
      </div>

      {status.errorMessage ? (
        <div className="text-[10.5px] leading-snug" style={{ color: 'var(--warn-fg)' }}>
          {status.errorMessage}
        </div>
      ) : status.active ? (
        <div className="text-[10.5px]" style={{ color: 'var(--accent)' }}>
          {status.mode === 'snippet'
            ? lang === 'zh'
              ? '小段点译已开启：直接点击任意正文段落或划词即译（再点还原）'
              : 'Snippet mode: click any paragraph or select text to translate'
            : lang === 'zh'
              ? `${status.mode === 'replace' ? '整文替换' : '双语对照'}进行中（已译 ${status.translatedCount} 段，可秒切模式）`
              : `${status.mode} active (${status.translatedCount} blocks translated)`}
        </div>
      ) : (
        <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
          {lang === 'zh'
            ? '首次从侧边栏触发将弹窗授权网页访问，之后所有标签页一键直译/整文替换/点译'
            : 'Grants optional page access on first click, then 1-click translate on any tab.'}
        </div>
      )}
    </div>
  );
};

export interface QuickTranslateOutputCardProps {
  lang: Lang;
  busy: boolean;
  outputText: string;
  errorMsg: string | null;
  errorCode: string | null;
  metaInfo: { engine?: string; cached?: boolean; elapsedMs?: number } | null;
  copied: boolean;
  onCopy: () => void;
  onOpenAccountDrawer: () => void;
}

export const QuickTranslateOutputCard: React.FC<QuickTranslateOutputCardProps> = ({
  lang,
  busy,
  outputText,
  errorMsg,
  errorCode,
  metaInfo,
  copied,
  onCopy,
  onOpenAccountDrawer,
}) => {
  if (!outputText && !errorMsg && !busy) return null;
  return (
    <div
      data-testid="quick-translate-output"
      className="rounded-lg border p-2 space-y-1.5 text-[11.5px] leading-relaxed"
      style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      {busy && !outputText ? (
        <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--muted)' }}>
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>{lang === 'zh' ? '正在翻译…' : 'Translating…'}</span>
        </div>
      ) : errorMsg ? (
        <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--warn-fg)' }}>
          <span>{errorMsg}</span>
          {errorCode === 'AUTH_REQUIRED' && (
            <button type="button" onClick={onOpenAccountDrawer} className="shrink-0 underline font-semibold cursor-pointer">
              {lang === 'zh' ? '登录' : 'Sign in'}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="whitespace-pre-wrap break-words">{outputText}</div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t text-[10px]" style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}>
            <span>
              {metaInfo?.cached
                ? lang === 'zh' ? '缓存命中' : 'Cached'
                : metaInfo?.engine
                  ? `${metaInfo.engine}${metaInfo.elapsedMs ? ` · ${metaInfo.elapsedMs}ms` : ''}`
                  : 'Laly Translate'}
            </span>
            <button
              type="button"
              data-testid="quick-translate-copy"
              onClick={onCopy}
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium cursor-pointer hover:border-[var(--accent)]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: copied ? 'var(--accent)' : 'var(--ink)' }}
            >
              {copied ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
              <span>{copied ? (lang === 'zh' ? '已复制' : 'Copied') : lang === 'zh' ? '复制' : 'Copy'}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
