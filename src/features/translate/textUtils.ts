import {
  TRANSLATE_API_LIMITS,
  type TranslateInputItem,
  type TranslateLimits,
  type TranslateTargetLang,
} from './types';

const HAN_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/g;
const KANA_RE = /[\u3040-\u30ff\u31f0-\u31ff]/g;
const HANGUL_RE = /[\uac00-\ud7af\u1100-\u11ff]/g;
const LATIN_RE = /[A-Za-z]/g;
const LETTER_OR_CJK_RE = /[\p{L}]/u;
const URL_ONLY_RE = /^(?:https?:\/\/|www\.|mailto:|ftp:\/\/)\S+$/i;
const EMAIL_ONLY_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NUMERIC_SYMBOL_ONLY_RE = /^[\d\s.,:%$€£¥₹+\-*/=<>()[\]{}|\\/~`!@#$^&*_?;:'"·•—–…]+$/;
const VERSION_OR_ID_RE = /^(?:v?\d+(?:\.\d+){1,4}(?:[-+][a-z0-9.]+)?|#[0-9a-f]{3,8}|0x[0-9a-f]+)$/i;
const CLI_OR_PATH_RE = /^(?:--?[a-z0-9][a-z0-9-_]*|(?:\/|\.\.?\/|[A-Za-z]:\\)\S+)$/i;

export function countMatches(text: string, re: RegExp): number {
  const matches = text.match(re);
  return matches ? matches.length : 0;
}

export function normalizeTranslateText(raw: string): string {
  return String(raw ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isNoiseOrUntranslatable(raw: string): boolean {
  const text = normalizeTranslateText(raw);
  if (text.length < 2) return true;
  if (!LETTER_OR_CJK_RE.test(text)) return true;
  if (NUMERIC_SYMBOL_ONLY_RE.test(text)) return true;
  if (URL_ONLY_RE.test(text)) return true;
  if (EMAIL_ONLY_RE.test(text)) return true;
  if (VERSION_OR_ID_RE.test(text)) return true;
  if (CLI_OR_PATH_RE.test(text)) return true;

  const han = countMatches(text, HAN_RE);
  const kana = countMatches(text, KANA_RE);
  const hangul = countMatches(text, HANGUL_RE);
  const latin = countMatches(text, LATIN_RE);
  const alphaTotal = han + kana + hangul + latin;
  if (alphaTotal === 0) return true;
  if (han === 0 && kana === 0 && hangul === 0 && latin < 2) return true;
  return false;
}

export function isMostlyChinese(raw: string): boolean {
  const text = normalizeTranslateText(raw);
  if (!text) return false;
  const han = countMatches(text, HAN_RE);
  const kana = countMatches(text, KANA_RE);
  const hangul = countMatches(text, HANGUL_RE);
  if (han === 0 || kana >= 2 || hangul >= 2) return false;
  const latin = countMatches(text, LATIN_RE);
  const total = han + latin;
  if (total === 0) return false;
  // Mixed titles like "[快讯] OpenAI launches GPT-5 Pro with 2M context" have a short Chinese tag
  // prefix but a long English core — do NOT classify them as already Chinese.
  if (latin >= 18 && han / total < 0.25) return false;
  if (han >= 4 && han / total >= 0.25) return true;
  return han / total >= 0.4;
}

export function isAlreadyTargetLang(raw: string, tgt: TranslateTargetLang): boolean {
  const text = normalizeTranslateText(raw);
  if (!text) return true;

  const han = countMatches(text, HAN_RE);
  const kana = countMatches(text, KANA_RE);
  const hangul = countMatches(text, HANGUL_RE);
  const latin = countMatches(text, LATIN_RE);
  const nonSpace = text.replace(/\s+/g, '').length;

  if (tgt === 'zh-CN') {
    if (kana >= 2 || hangul >= 2) return false;
    return isMostlyChinese(text);
  }
  if (tgt === 'en') {
    if (han > 0 || kana > 0 || hangul > 0) return false;
    if (latin < 3) return false;
    return nonSpace > 0 && latin / nonSpace >= 0.6;
  }
  if (tgt === 'ja') {
    return kana >= 2;
  }
  if (tgt === 'ko') {
    return hangul >= 2;
  }
  return false;
}

/** Picks opposite language for L1 one-click 中↔英 card translation. */
export function pickToggleTargetLang(text: string): TranslateTargetLang {
  return isMostlyChinese(text) ? 'en' : 'zh-CN';
}

/**
 * Picks target language for multi-field cards (title + summary) without letting a long Chinese
 * summary drown out an untranslated English title (or vice versa).
 */
export function pickSmartCardTargetLang(
  fields: Array<{ id: string; text: string }>,
  uiLang: 'zh' | 'en'
): TranslateTargetLang {
  const preferred: TranslateTargetLang = uiLang === 'zh' ? 'zh-CN' : 'en';
  const opposite: TranslateTargetLang = preferred === 'zh-CN' ? 'en' : 'zh-CN';
  const nonEmpty = fields.map((f) => normalizeTranslateText(f.text)).filter((t) => t.length >= 2);
  if (nonEmpty.length === 0) return preferred;

  // If any field (especially the title) is NOT yet in the user's preferred UI language,
  // translate into the preferred UI language so foreign titles are accurately translated.
  const hasForeignField = nonEmpty.some((text) => !isAlreadyTargetLang(text, preferred));
  return hasForeignField ? preferred : opposite;
}

/** Clamps a single text segment to maxItemChars on a clean boundary when possible. */
export function clampSegmentText(raw: string, maxItemChars = TRANSLATE_API_LIMITS.maxItemChars): string {
  const text = normalizeTranslateText(raw);
  if (text.length <= maxItemChars) return text;
  const slice = text.slice(0, maxItemChars);
  const lastBreak = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf('。'), slice.lastIndexOf('.'));
  if (lastBreak > Math.floor(maxItemChars * 0.7)) {
    return slice.slice(0, lastBreak + 1).trim();
  }
  return slice.trim();
}

/**
 * Splits translation items into batches respecting:
 * - maxItems per batch
 * - maxTotalChars per batch
 * - maxItemChars per individual item
 */
export function chunkTranslateItems(
  items: TranslateInputItem[],
  limits: TranslateLimits = TRANSLATE_API_LIMITS
): TranslateInputItem[][] {
  const batches: TranslateInputItem[][] = [];
  let current: TranslateInputItem[] = [];
  let currentChars = 0;

  for (const rawItem of items) {
    const id = String(rawItem.id ?? '').trim();
    const text = clampSegmentText(rawItem.text, limits.maxItemChars);
    if (!id || !text) continue;

    const exceedsItems = current.length >= limits.maxItems;
    const exceedsChars = current.length > 0 && currentChars + text.length > limits.maxTotalChars;

    if (exceedsItems || exceedsChars) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }

    current.push({ id, text });
    currentChars += text.length;
  }

  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

export function buildTranslateCacheKey(src: string, tgt: string, text: string): string {
  return `${src}|${tgt}|${normalizeTranslateText(text)}`;
}
