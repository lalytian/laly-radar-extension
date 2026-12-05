import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight, ClipboardPaste, Languages,
  Loader2, LogIn, MousePointerClick, Trash2, X,
} from 'lucide-react';
import type { Lang } from '../../types/radar';
import { PageTranslateBanner, QuickTranslateOutputCard } from './PageTranslateBanner';
import {
  checkPageTranslateHostPermission,
  consumePendingTranslateSelection,
  grabActiveTabSelection,
  queryActivePageTranslationStatus,
  requestPageTranslateHostPermission,
  requestTranslateBatch,
  subscribePageTranslateStatus,
  toggleActivePageTranslation,
} from './translateClient';
import {
  AUTH_REQUIRED_EN, AUTH_REQUIRED_ZH, TRANSLATE_LANG_OPTIONS,
  type PageTranslateMode, type PageTranslateStatus, type TranslateSourceLang, type TranslateTargetLang,
} from './types';

interface QuickTranslateDrawerProps {
  lang: Lang;
  isSignedIn: boolean;
  onOpenAccountDrawer: () => void;
  onClose: () => void;
}

interface QuickHistoryItem {
  src: string;
  out: string;
  tgt: TranslateTargetLang;
}

export const QuickTranslateDrawer: React.FC<QuickTranslateDrawerProps> = ({
  lang,
  isSignedIn,
  onOpenAccountDrawer,
  onClose,
}) => {
  const [srcLang, setSrcLang] = useState<TranslateSourceLang>('auto');
  const [tgtLang, setTgtLang] = useState<TranslateTargetLang>(lang === 'en' ? 'en' : 'zh-CN');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [metaInfo, setMetaInfo] = useState<{ engine?: string; cached?: boolean; elapsedMs?: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<QuickHistoryItem[]>([]);
  const [pageStatus, setPageStatus] = useState<PageTranslateStatus>({
    active: false, mode: 'bilingual', tgt: 'zh-CN', translatedCount: 0, pendingCount: 0, pausedUntil: null,
  });
  const [pageBusy, setPageBusy] = useState(false);
  const reqSeqRef = useRef(0);

  const runTranslate = useCallback(
    async (raw: string, src: TranslateSourceLang, tgt: TranslateTargetLang) => {
      const clean = raw.trim();
      if (!clean) {
        setOutputText('');
        setMetaInfo(null);
        setErrorCode(null);
        setErrorMsg(null);
        return;
      }
      const seq = ++reqSeqRef.current;
      setBusy(true);
      setErrorCode(null);
      setErrorMsg(null);

      const res = await requestTranslateBatch({ src, tgt, items: [{ id: 'quick1', text: clean }] });
      if (seq !== reqSeqRef.current) return;
      setBusy(false);

      if (!res.ok) {
        setErrorCode(res.errorCode ?? 'SERVER');
        setErrorMsg(
          res.errorCode === 'AUTH_REQUIRED'
            ? lang === 'zh' ? AUTH_REQUIRED_ZH : AUTH_REQUIRED_EN
            : res.errorMessage || (lang === 'zh' ? '翻译失败，请稍后重试' : 'Translation failed')
        );
        return;
      }

      const item = res.items[0];
      const translated = item?.text ?? '';
      setOutputText(translated);
      setMetaInfo(item ? { engine: item.engine, cached: item.cached, elapsedMs: item.elapsed_ms } : null);
      if (translated) {
        setHistory((prev) => [
          { src: clean, out: translated, tgt },
          ...prev.filter((h) => h.src !== clean || h.tgt !== tgt),
        ].slice(0, 5));
      }
    },
    [lang]
  );

  useEffect(() => {
    let mounted = true;
    void checkPageTranslateHostPermission();
    void queryActivePageTranslationStatus().then((status) => {
      if (mounted && status) setPageStatus(status);
    });
    void consumePendingTranslateSelection().then((pending) => {
      if (mounted && pending) setInputText(pending);
    });
    const unsub = subscribePageTranslateStatus((next) => {
      if (mounted) setPageStatus(next);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!inputText.trim()) {
      setOutputText('');
      setMetaInfo(null);
      setErrorMsg(null);
      setErrorCode(null);
      return;
    }
    const timer = window.setTimeout(() => void runTranslate(inputText, srcLang, tgtLang), 380);
    return () => window.clearTimeout(timer);
  }, [inputText, srcLang, tgtLang, runTranslate]);

  const handleSwapLangs = () => {
    const nextTgt: TranslateTargetLang = srcLang === 'auto' ? (tgtLang === 'zh-CN' ? 'en' : 'zh-CN') : srcLang;
    setSrcLang(tgtLang);
    setTgtLang(nextTgt);
    if (outputText.trim()) setInputText(outputText);
  };

  const handleTriggerPageMode = async (mode: PageTranslateMode) => {
    if (pageBusy) return;
    setPageBusy(true);
    await requestPageTranslateHostPermission();
    const next = await toggleActivePageTranslation(tgtLang, mode);
    setPageBusy(false);
    setPageStatus(next);
  };

  const handleGrabSelection = async () => {
    if (grabbing) return;
    setGrabbing(true);
    setErrorMsg(null);
    await requestPageTranslateHostPermission();
    const res = await grabActiveTabSelection();
    setGrabbing(false);
    if (res.ok && res.text) setInputText(res.text);
    else if (res.errorMessage) setErrorMsg(res.errorMessage);
  };

  const handlePasteAndTranslate = async () => {
    try {
      const clip = (await navigator.clipboard?.readText?.())?.trim();
      if (clip) setInputText(clip.slice(0, 2000));
    } catch {
      setErrorMsg(lang === 'zh' ? '请使用 Ctrl+V 粘贴文本到输入框' : 'Use Ctrl+V to paste text');
    }
  };

  const handleCopy = async () => {
    if (!outputText) return;
    try {
      await navigator.clipboard?.writeText?.(outputText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      data-testid="quick-translate-drawer"
      className="mt-2 rounded-xl border p-2.5 space-y-2.5 shadow-sm"
      style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Languages className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="text-[12px] font-bold truncate" style={{ color: 'var(--ink)' }}>
            {lang === 'zh' ? 'Laly 快捷翻译 & 网页双语/替换' : 'Laly Translate & Page Mode'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'zh' ? '关闭翻译面板' : 'Close translate panel'}
          className="inline-flex h-5 w-5 items-center justify-center rounded cursor-pointer hover:bg-[var(--soft)]"
          style={{ color: 'var(--muted)' }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <PageTranslateBanner
        lang={lang}
        status={pageStatus}
        busy={pageBusy}
        onTriggerMode={(m) => void handleTriggerPageMode(m)}
      />

      {!isSignedIn && (
        <div
          data-testid="translate-auth-prompt"
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
          style={{ background: 'var(--warn-bg)', borderColor: 'rgba(217, 119, 6, 0.35)', color: 'var(--warn-fg)' }}
        >
          <span className="font-medium">{lang === 'zh' ? AUTH_REQUIRED_ZH : AUTH_REQUIRED_EN}</span>
          <button
            type="button"
            onClick={onOpenAccountDrawer}
            className="inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
            style={{ background: 'var(--paper)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <LogIn className="h-3 w-3" />
            <span>{lang === 'zh' ? '去登录' : 'Sign in'}</span>
          </button>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <select
            aria-label={lang === 'zh' ? '源语言' : 'Source language'}
            value={srcLang}
            onChange={(e) => setSrcLang(e.target.value as TranslateSourceLang)}
            className="flex-1 rounded-md border px-1.5 py-1 text-[11px] outline-none"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <option value="auto">{lang === 'zh' ? '自动检测' : 'Auto detect'}</option>
            {TRANSLATE_LANG_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>{lang === 'zh' ? opt.labelZh : opt.labelEn}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSwapLangs}
            title={lang === 'zh' ? '切换语言方向' : 'Swap languages'}
            aria-label={lang === 'zh' ? '切换语言方向' : 'Swap languages'}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border cursor-pointer hover:border-[var(--accent)]"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--accent)' }}
          >
            <ArrowLeftRight className="h-3 w-3" />
          </button>
          <select
            aria-label={lang === 'zh' ? '目标语言' : 'Target language'}
            value={tgtLang}
            onChange={(e) => setTgtLang(e.target.value as TranslateTargetLang)}
            className="flex-1 rounded-md border px-1.5 py-1 text-[11px] outline-none"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            {TRANSLATE_LANG_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>{lang === 'zh' ? opt.labelZh : opt.labelEn}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="quick-translate-grab-selection"
            disabled={grabbing}
            onClick={() => void handleGrabSelection()}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <MousePointerClick className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
            <span>{lang === 'zh' ? '取网页选中' : 'Grab Selection'}</span>
          </button>
          <button
            type="button"
            data-testid="quick-translate-paste"
            onClick={() => void handlePasteAndTranslate()}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:border-[var(--accent)]"
            style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <ClipboardPaste className="h-2.5 w-2.5" style={{ color: 'var(--accent)' }} />
            <span>{lang === 'zh' ? '粘贴并翻译' : 'Paste & Go'}</span>
          </button>
        </div>

        <textarea
          data-testid="quick-translate-input"
          rows={3}
          maxLength={2000}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              void runTranslate(inputText, srcLang, tgtLang);
            }
          }}
          placeholder={lang === 'zh' ? '输入或粘贴小段文本即刻翻译（最多 2,000 字）…' : 'Type or paste snippet to translate…'}
          className="w-full resize-none rounded-lg border px-2.5 py-1.5 text-[11.5px] leading-relaxed outline-none focus:border-[var(--accent)]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--ink)' }}
        />

        <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--muted)' }}>
          <span className="tabular-nums">{inputText.length}/2000</span>
          <div className="flex items-center gap-1.5">
            {inputText && (
              <button
                type="button"
                onClick={() => { setInputText(''); setOutputText(''); setErrorMsg(null); setMetaInfo(null); }}
                className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 cursor-pointer hover:border-[var(--accent)]"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                <Trash2 className="h-2.5 w-2.5" />
                <span>{lang === 'zh' ? '清空' : 'Clear'}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="quick-translate-submit"
              disabled={busy || !inputText.trim()}
              onClick={() => void runTranslate(inputText, srcLang, tgtLang)}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
            >
              {busy && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
              <span>{lang === 'zh' ? '翻译' : 'Translate'}</span>
            </button>
          </div>
        </div>

        <QuickTranslateOutputCard
          lang={lang}
          busy={busy}
          outputText={outputText}
          errorMsg={errorMsg}
          errorCode={errorCode}
          metaInfo={metaInfo}
          copied={copied}
          onCopy={() => void handleCopy()}
          onOpenAccountDrawer={onOpenAccountDrawer}
        />

        {history.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className="text-[9.5px] font-semibold" style={{ color: 'var(--muted)' }}>
              {lang === 'zh' ? '最近：' : 'Recent:'}
            </span>
            {history.map((h, i) => (
              <button
                key={`${h.tgt}-${i}`}
                type="button"
                onClick={() => { setTgtLang(h.tgt); setInputText(h.src); setOutputText(h.out); }}
                title={`${h.src}\n→ ${h.out}`}
                className="max-w-[145px] truncate rounded border px-1.5 py-0.5 text-[10px] cursor-pointer hover:border-[var(--accent)]"
                style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
              >
                {h.src}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
