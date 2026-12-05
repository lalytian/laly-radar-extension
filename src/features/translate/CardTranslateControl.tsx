import React, { useCallback, useMemo, useState } from 'react';
import { Languages, Loader2 } from 'lucide-react';
import type { Lang } from '../../types/radar';
import { isAlreadyTargetLang, pickSmartCardTargetLang } from './textUtils';
import { requestTranslateBatch } from './translateClient';
import { AUTH_REQUIRED_EN, AUTH_REQUIRED_ZH, type TranslateTargetLang } from './types';

export interface TranslatableField {
  id: string;
  text?: string | null;
}

export interface CardTranslateState {
  active: boolean;
  loading: boolean;
  tgt: TranslateTargetLang;
  translated: Record<string, string>;
  errorMessage: string | null;
  toggle: () => Promise<void>;
}

export function useCardTranslate(fields: TranslatableField[], lang: Lang): CardTranslateState {
  const validFields = useMemo(
    () =>
      fields
        .map((f) => ({ id: f.id, text: String(f.text ?? '').trim() }))
        .filter((f) => f.text.length >= 2),
    [fields]
  );

  const tgt = useMemo(() => pickSmartCardTargetLang(validFields, lang), [validFields, lang]);
  const combinedKey = useMemo(
    () => `${tgt}|${validFields.map((f) => `${f.id}:${f.text}`).join('\n')}`,
    [tgt, validFields]
  );

  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [translated, setTranslated] = useState<Record<string, string>>({});
  const [cachedSourceKey, setCachedSourceKey] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const toggle = useCallback(async () => {
    if (loading || validFields.length === 0) return;

    if (active) {
      setActive(false);
      setErrorMessage(null);
      return;
    }

    if (cachedSourceKey === combinedKey && Object.keys(translated).length > 0) {
      setErrorMessage(null);
      setActive(true);
      return;
    }

    // Only request fields that are not already in target language (e.g. English title + Chinese summary
    // translates the English title accurately into Chinese without wasting quota on the Chinese summary).
    const toSend = validFields.filter((f) => !isAlreadyTargetLang(f.text, tgt));
    const items = toSend.length > 0 ? toSend : validFields;

    setLoading(true);
    setErrorMessage(null);
    const res = await requestTranslateBatch({ src: 'auto', tgt, items });
    setLoading(false);

    if (!res.ok) {
      const msg =
        res.errorCode === 'AUTH_REQUIRED'
          ? lang === 'zh'
            ? AUTH_REQUIRED_ZH
            : AUTH_REQUIRED_EN
          : res.errorMessage || (lang === 'zh' ? '翻译暂不可用' : 'Translation unavailable');
      setErrorMessage(msg);
      return;
    }

    const nextMap: Record<string, string> = {};
    for (const item of res.items) {
      if (item.text) nextMap[item.id] = item.text;
    }
    setTranslated(nextMap);
    setCachedSourceKey(combinedKey);
    setActive(true);
  }, [active, cachedSourceKey, combinedKey, lang, loading, tgt, translated, validFields]);

  return { active, loading, tgt, translated, errorMessage, toggle };
}

interface CardTranslateButtonProps {
  lang: Lang;
  active: boolean;
  loading: boolean;
  onClick: (e: React.MouseEvent) => void;
  testId?: string;
  compact?: boolean;
}

export const CardTranslateButton: React.FC<CardTranslateButtonProps> = ({
  lang,
  active,
  loading,
  onClick,
  testId = 'card-translate-btn',
  compact = true,
}) => {
  const title = active
    ? lang === 'zh'
      ? '显示原文'
      : 'Show original'
    : lang === 'zh'
      ? '一键翻译（中↔英）'
      : 'Translate (ZH↔EN)';

  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      disabled={loading}
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`inline-flex items-center justify-center rounded border cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-50 ${
        compact ? 'h-5 w-5' : 'h-5 gap-1 px-1.5 text-[10px] font-medium'
      }`}
      style={{
        borderColor: active ? 'var(--accent)' : 'var(--line)',
        background: active ? 'var(--soft)' : 'var(--bg)',
        color: active ? 'var(--accent)' : 'var(--muted)',
      }}
    >
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Languages className="h-3 w-3" />}
      {!compact && <span>{active ? (lang === 'zh' ? '原文' : 'Orig') : lang === 'zh' ? '译' : 'TR'}</span>}
    </button>
  );
};

/** Compact translated title line anchored directly beneath card headings. */
export const CardTranslatedTitle: React.FC<{ text?: string; active: boolean }> = ({
  text,
  active,
}) => {
  if (!active || !text || !text.trim()) return null;
  return (
    <div
      data-testid="card-translated-title"
      className="mt-0.5 border-l-2 pl-1.5 text-[12px] font-medium leading-snug break-words"
      style={{ borderLeftColor: 'var(--accent)', color: 'var(--accent)' }}
    >
      {text}
    </div>
  );
};

interface CardTranslateOutputProps {
  lang: Lang;
  active: boolean;
  tgt: TranslateTargetLang;
  lines: Array<{ label?: string; text?: string }>;
  errorMessage: string | null;
}

export const CardTranslateOutput: React.FC<CardTranslateOutputProps> = ({
  lang,
  active,
  tgt,
  lines,
  errorMessage,
}) => {
  if (errorMessage) {
    return (
      <div
        data-testid="card-translate-error"
        className="mt-1.5 rounded-md border px-2 py-1 text-[10.5px] leading-snug"
        style={{
          background: 'var(--warn-bg)',
          borderColor: 'rgba(217, 119, 6, 0.35)',
          color: 'var(--warn-fg)',
        }}
      >
        {errorMessage}
      </div>
    );
  }

  const validLines = lines.filter((l) => Boolean(l.text && l.text.trim()));
  if (!active || validLines.length === 0) return null;

  return (
    <div
      data-testid="card-translate-result"
      className="mt-1.5 space-y-1 rounded-md border-l-2 px-2 py-1 text-[11.5px] leading-relaxed break-words"
      style={{
        background: 'var(--soft)',
        borderLeftColor: 'var(--accent)',
        color: 'var(--ink)',
      }}
    >
      <div className="text-[9.5px] font-semibold opacity-75" style={{ color: 'var(--accent)' }}>
        {tgt === 'en'
          ? lang === 'zh'
            ? '英文译文'
            : 'English'
          : lang === 'zh'
            ? '中文译文'
            : 'Chinese'}
      </div>
      {validLines.map((line, idx) => (
        <p key={idx} className={idx === 0 ? 'font-medium' : 'opacity-90'}>
          {line.label ? <strong className="mr-1">{line.label}</strong> : null}
          {line.text}
        </p>
      ))}
    </div>
  );
};

interface InlineCardTranslateBlockProps {
  lang: Lang;
  fields: TranslatableField[];
  testId?: string;
}

/** Self-contained inline translate trigger + output for list rows rendered inside .map(). */
export const InlineCardTranslateBlock: React.FC<InlineCardTranslateBlockProps> = ({
  lang,
  fields,
  testId,
}) => {
  const tr = useCardTranslate(fields, lang);
  const lines = fields
    .map((f) => ({
      label: f.id === 'title' || f.id === 'headline' ? (lang === 'zh' ? '标题：' : 'Title:') : undefined,
      text: tr.translated[f.id],
    }))
    .filter((l) => Boolean(l.text));

  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex items-center gap-1.5">
        <CardTranslateButton
          lang={lang}
          active={tr.active}
          loading={tr.loading}
          compact={false}
          testId={testId}
          onClick={(e) => {
            e.stopPropagation();
            void tr.toggle();
          }}
        />
        {tr.errorMessage && (
          <span className="text-[10px] truncate" style={{ color: 'var(--warn-fg)' }}>
            {tr.errorMessage}
          </span>
        )}
      </div>
      {!tr.errorMessage && (
        <CardTranslateOutput
          lang={lang}
          active={tr.active}
          tgt={tr.tgt}
          lines={lines}
          errorMessage={null}
        />
      )}
    </div>
  );
};
