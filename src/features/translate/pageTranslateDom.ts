// Self-contained DOM helpers exclusively bundled into dist/page-translate.js
// (zero imports from sidepanel/background modules so Rollup emits a classic-script bundle).
import {
  LALY_MODE_ATTR,
  LALY_ORIG_CLASS,
  LALY_STYLE_ID,
  LALY_TRANS_ATTR,
  LALY_TRANS_CLASS,
  LALY_UI_ATTR,
  ensurePageTranslateStyles,
  insertBilingualTranslation,
  removeAllBilingualTranslations,
  removePageTranslateStyles,
  setPageTranslateModeAttr,
} from './pageTranslateStyles';

export {
  LALY_MODE_ATTR,
  LALY_ORIG_CLASS,
  LALY_STYLE_ID,
  LALY_TRANS_ATTR,
  LALY_TRANS_CLASS,
  LALY_UI_ATTR,
  ensurePageTranslateStyles,
  insertBilingualTranslation,
  removeAllBilingualTranslations,
  removePageTranslateStyles,
  setPageTranslateModeAttr,
};

export const VIEWPORT_BATCH_MAX_ITEMS = 15;
export const VIEWPORT_BATCH_MAX_CHARS = 4000;
export const VIEWPORT_ITEM_MAX_CHARS = 2000;

export const SKIP_TAG_NAMES = new Set([
  'PRE', 'KBD', 'SAMP', 'VAR', 'SCRIPT', 'STYLE', 'NOSCRIPT',
  'SVG', 'MATH', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
  'IFRAME', 'CANVAS', 'AUDIO', 'VIDEO', 'TEMPLATE', 'HEAD', 'TIME',
]);

export const HEADING_TAG_NAMES = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
export const BLOCK_TAG_NAMES = new Set([
  'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE',
  'DD', 'DT', 'FIGCAPTION', 'TD', 'TH', 'SUMMARY', 'CAPTION',
  'LEGEND', 'DIV', 'ARTICLE', 'SECTION', 'HEADER',
]);

const HEADING_SELECTOR = 'h1,h2,h3,h4,h5,h6';
const LEAF_BLOCK_SELECTOR =
  'h1,h2,h3,h4,h5,h6,p,li,blockquote,dd,dt,figcaption,td,th,summary,caption,legend,label,a,button,span,div,article,section,header';
const INLINE_BREAK_TAGS = new Set(['BR', 'HR', 'DIV', 'P', 'LI', 'TR', 'TD', 'TH', 'DT', 'DD']);
const BLOCK_DISPLAY_RE = /^(?:block|flex|grid|table|list-item|inline-block|inline-flex|inline-grid|table-cell)$/i;
const FLEX_OR_GRID_RE = /(?:flex|grid)/i;

const HAN_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/g;
const KANA_RE = /[\u3040-\u30ff\u31f0-\u31ff]/g;
const HANGUL_RE = /[\uac00-\ud7af\u1100-\u11ff]/g;
const LATIN_RE = /[A-Za-z]/g;
const LETTER_RE = /[\p{L}]/u;
const NUM_SYM_ONLY_RE = /^[\d\s.,:%$€£¥₹+\-*/=<>()[\]{}|\\/~`!@#$^&*_?;:'"·•—–…]+$/;
const URL_ONLY_RE = /^(?:https?:\/\/|www\.|mailto:|ftp:\/\/)\S+$/i;
const EMAIL_ONLY_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VERSION_ONLY_RE = /^(?:v?\d+(?:\.\d+){1,4}(?:[-+][a-z0-9.]+)?|#[0-9a-f]{3,8}|0x[0-9a-f]+)$/i;

export interface ViewportQueueEntry {
  id: string;
  el: Element;
  text: string;
}

function countRe(text: string, re: RegExp): number {
  const m = text.match(re);
  return m ? m.length : 0;
}

export function normalizeDomText(raw: string): string {
  return String(raw ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function shouldSkipDomText(raw: string, tgt: string): boolean {
  const text = normalizeDomText(raw);
  if (text.length < 2) return true;
  if (!LETTER_RE.test(text)) return true;
  if (NUM_SYM_ONLY_RE.test(text)) return true;
  if (URL_ONLY_RE.test(text)) return true;
  if (EMAIL_ONLY_RE.test(text)) return true;
  if (VERSION_ONLY_RE.test(text)) return true;

  const han = countRe(text, HAN_RE);
  const kana = countRe(text, KANA_RE);
  const hangul = countRe(text, HANGUL_RE);
  const latin = countRe(text, LATIN_RE);
  if (han + kana + hangul + latin === 0) return true;
  if (han === 0 && kana === 0 && hangul === 0 && latin < 2) return true;

  if (tgt === 'zh-CN' || tgt.startsWith('zh')) {
    if (kana < 2 && hangul < 2 && han > 0) {
      const ratio = han / (han + latin);
      if (latin >= 18 && ratio < 0.25) return false;
      if ((han >= 4 && ratio >= 0.25) || ratio >= 0.4) return true;
    }
  } else if (tgt === 'en') {
    const nonSpace = text.replace(/\s+/g, '').length;
    if (han === 0 && kana === 0 && hangul === 0 && latin >= 3 && nonSpace > 0 && latin / nonSpace >= 0.6) {
      return true;
    }
  } else if (tgt === 'ja') {
    if (kana >= 2) return true;
  } else if (tgt === 'ko') {
    if (hangul >= 2) return true;
  }
  return false;
}

export function hasSkippedAncestorOrSelf(el: Element): boolean {
  let cur: Element | null = el;
  while (cur) {
    const tag = cur.tagName?.toUpperCase?.() ?? '';
    if (SKIP_TAG_NAMES.has(tag)) return true;
    if (tag === 'CODE' && cur === el) return true;
    if (cur.classList?.contains(LALY_TRANS_CLASS)) return true;
    if (cur.classList?.contains('notranslate')) return true;
    if (cur.getAttribute?.(LALY_UI_ATTR) === '1') return true;
    if (cur.getAttribute?.('translate') === 'no') return true;
    if (cur.getAttribute?.('contenteditable') === 'true') return true;
    if (cur.getAttribute?.('aria-hidden') === 'true') return true;
    cur = cur.parentElement;
  }
  return false;
}

function getSafeDisplay(el: Element | null): string {
  if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return '';
  try {
    return window.getComputedStyle(el).display || '';
  } catch {
    return '';
  }
}

function isHiddenElement(el: Element): boolean {
  if ((el as HTMLElement).hidden) return true;
  const styleAttr = el.getAttribute?.('style') ?? '';
  if (/display\s*:\s*none/i.test(styleAttr) || /visibility\s*:\s*hidden/i.test(styleAttr)) return true;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return true;
    } catch {
      // Ignore in detached/mock DOM
    }
  }
  return false;
}

const NUMERIC_BADGE_RE = /^(?:#?\d+(?:\.\d+)?[kKmM+]?|\d+[smhdw]|·|•)$/;

function isPureNumericHeadingBadge(el: Element, parentIsHeading: boolean): boolean {
  if (!parentIsHeading) return false;
  const tag = el.tagName?.toUpperCase?.() ?? '';
  const txt = normalizeDomText(el.textContent ?? '');
  if (!txt) return true;
  // Strip pure counters / timestamps (e.g. "#42", "2h") inside headings,
  // while keeping punctuation spans (`'`, `-`) and readable English words intact.
  if ((tag === 'SMALL' || tag === 'SUP' || tag === 'SUB' || tag === 'SPAN') && NUMERIC_BADGE_RE.test(txt)) {
    return true;
  }
  return false;
}

function pushTextPart(out: string[], raw: string, forceSpaceBefore: boolean): void {
  if (!raw) return;
  if (out.length > 0) {
    const prev = out[out.length - 1];
    const prevEnd = prev[prev.length - 1] ?? '';
    const nextStart = raw[0] ?? '';
    const alreadySpaced = /\s/.test(prevEnd) || /\s/.test(nextStart);
    if (!alreadySpaced) {
      // Insert space when crossing block/flex element boundaries OR camel-joined sibling tags
      // (`<span>Build</span><span>Better</span>`), while keeping `Don't` and `GPT-5` intact.
      const isCamelWordJoin = /[a-z0-9]/.test(prevEnd) && /[A-Z]/.test(nextStart);
      if (forceSpaceBefore || isCamelWordJoin) {
        out.push(' ');
      }
    }
  }
  out.push(raw);
}

function collectCleanTextFromNode(
  node: Node,
  out: string[],
  parentIsHeading: boolean,
  parentIsFlexOrGrid: boolean
): void {
  if (node.nodeType === 3) {
    const val = node.nodeValue ?? '';
    if (val) pushTextPart(out, val, false);
    return;
  }
  if (node.nodeType !== 1) return;
  const el = node as Element;
  const tag = el.tagName?.toUpperCase?.() ?? '';
  if (SKIP_TAG_NAMES.has(tag)) return;
  if (el.classList?.contains(LALY_TRANS_CLASS) || el.classList?.contains('notranslate')) return;
  if (el.getAttribute?.(LALY_UI_ATTR) === '1') return;
  if (el.getAttribute?.('aria-hidden') === 'true') return;
  if (el.getAttribute?.('translate') === 'no') return;
  if (isPureNumericHeadingBadge(el, parentIsHeading)) return;

  // Preserve short inline <code> tokens as sentence context so prose translates grammatically
  // (multi-line or <pre><code> blocks remain strictly excluded).
  if (tag === 'CODE') {
    const codeText = normalizeDomText(el.textContent ?? '');
    if (codeText && codeText.length <= 80 && !(el.textContent ?? '').includes('\n')) {
      pushTextPart(out, codeText, true);
      out.push(' ');
    }
    return;
  }

  const display = getSafeDisplay(el);
  const needsBoundarySpace =
    INLINE_BREAK_TAGS.has(tag) || parentIsFlexOrGrid || BLOCK_DISPLAY_RE.test(display);
  const childFlexOrGrid = FLEX_OR_GRID_RE.test(display);
  if (needsBoundarySpace && out.length > 0) out.push(' ');
  for (let i = 0; i < el.childNodes.length; i += 1) {
    collectCleanTextFromNode(el.childNodes[i], out, parentIsHeading, childFlexOrGrid);
  }
  if (needsBoundarySpace && out.length > 0) out.push(' ');
}

/**
 * Extracts exact clean text: preserves inline `Don't`/`GPT-5` & inline `<code>` prose context,
 * inserts spaces across flex/block/split-word sibling spans, and skips `<pre>` / numeric noise.
 */
export function extractElementText(el: Element): string {
  const tag = el.tagName?.toUpperCase?.() ?? '';
  const isHeading = HEADING_TAG_NAMES.has(tag);
  const parentFlex = FLEX_OR_GRID_RE.test(getSafeDisplay(el));
  const parts: string[] = [];
  for (let i = 0; i < el.childNodes.length; i += 1) {
    collectCleanTextFromNode(el.childNodes[i], parts, isHeading, parentFlex);
  }
  return normalizeDomText(parts.join(''));
}

/**
 * Targets inner `<a>` ONLY when the parent wraps a single `<a>` carrying 100% of its visible
 * text (e.g. `<h2><a href>Title</a></h2>`), keeping links clickable without leaving sibling text behind.
 */
export function resolveTranslationTarget(el: Element): Element {
  const tag = el.tagName?.toUpperCase?.() ?? '';
  if (!HEADING_TAG_NAMES.has(tag) && tag !== 'LI' && tag !== 'DIV' && tag !== 'P') return el;
  const fullText = extractElementText(el);
  if (!fullText) return el;
  let primaryLink: Element | null = null;
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i];
    if (child.tagName?.toUpperCase?.() === 'A') {
      if (primaryLink) return el;
      primaryLink = child;
    }
  }
  if (primaryLink && extractElementText(primaryLink) === fullText) {
    return primaryLink;
  }
  return el;
}

function hasNestedBlockWithText(el: Element): boolean {
  const children = el.children;
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const tag = child.tagName?.toUpperCase?.() ?? '';
    if (SKIP_TAG_NAMES.has(tag) || child.classList?.contains(LALY_TRANS_CLASS)) continue;
    if (BLOCK_TAG_NAMES.has(tag) || tag === 'UL' || tag === 'OL' || tag === 'TABLE' || tag === 'DL') {
      if (extractElementText(child).length >= 2) return true;
    }
    if (hasNestedBlockWithText(child)) return true;
  }
  return false;
}

function hasNestedInlineTranslatableChild(el: Element): boolean {
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i];
    const tag = child.tagName?.toUpperCase?.() ?? '';
    if (tag === 'A' || tag === 'BUTTON' || BLOCK_TAG_NAMES.has(tag)) {
      if (extractElementText(child).length >= 2) return true;
    }
  }
  return false;
}

export function collectTranslatableBlocks(root: ParentNode, tgt: string): Element[] {
  const headings = Array.from(root.querySelectorAll(HEADING_SELECTOR));
  const others = Array.from(root.querySelectorAll(LEAF_BLOCK_SELECTOR));
  const orderedCandidates = [...headings, ...others];
  const seenCandidates = new Set<Element>();
  const accepted: Element[] = [];
  const acceptedSet = new Set<Element>();

  for (const rawEl of orderedCandidates) {
    if (seenCandidates.has(rawEl)) continue;
    seenCandidates.add(rawEl);
    if (hasSkippedAncestorOrSelf(rawEl) || isHiddenElement(rawEl)) continue;

    const tag = rawEl.tagName?.toUpperCase?.() ?? '';
    const isHeading = HEADING_TAG_NAMES.has(tag);

    if (!isHeading && tag !== 'A' && tag !== 'BUTTON' && hasNestedBlockWithText(rawEl)) continue;
    if (tag === 'SPAN' && (hasNestedBlockWithText(rawEl) || hasNestedInlineTranslatableChild(rawEl))) {
      continue;
    }

    const target = resolveTranslationTarget(rawEl);
    if (acceptedSet.has(target) || target.getAttribute(LALY_TRANS_ATTR) === '1') continue;

    let overlap = false;
    let p = target.parentElement;
    while (p) {
      if (acceptedSet.has(p)) {
        overlap = true;
        break;
      }
      p = p.parentElement;
    }
    if (overlap) continue;
    for (const existing of accepted) {
      let cur = existing.parentElement;
      while (cur) {
        if (cur === target) {
          overlap = true;
          break;
        }
        cur = cur.parentElement;
      }
      if (overlap) break;
    }
    if (overlap) continue;

    const text = extractElementText(target);
    if (shouldSkipDomText(text, tgt)) continue;

    acceptedSet.add(target);
    accepted.push(target);
  }
  return accepted;
}

export function findNearestTranslatableBlock(startEl: Element | null, tgt: string): Element | null {
  let cur: Element | null = startEl;
  while (cur && cur.tagName?.toUpperCase?.() !== 'BODY') {
    const tag = cur.tagName?.toUpperCase?.() ?? '';
    if (HEADING_TAG_NAMES.has(tag) || BLOCK_TAG_NAMES.has(tag) || tag === 'A' || tag === 'BUTTON' || tag === 'SPAN') {
      if (!hasSkippedAncestorOrSelf(cur)) {
        const target = resolveTranslationTarget(cur);
        const text = extractElementText(target);
        if (!shouldSkipDomText(text, tgt)) return target;
      }
    }
    cur = cur.parentElement;
  }
  return null;
}

export function clampViewportText(raw: string, maxChars = VIEWPORT_ITEM_MAX_CHARS): string {
  const text = normalizeDomText(raw);
  return text.length <= maxChars ? text : text.slice(0, maxChars).trim();
}

export function sliceViewportBatch(
  entries: ViewportQueueEntry[],
  maxItems = VIEWPORT_BATCH_MAX_ITEMS,
  maxTotalChars = VIEWPORT_BATCH_MAX_CHARS,
  maxItemChars = VIEWPORT_ITEM_MAX_CHARS
): { batch: ViewportQueueEntry[]; rest: ViewportQueueEntry[] } {
  const batch: ViewportQueueEntry[] = [];
  let chars = 0;
  let idx = 0;
  while (idx < entries.length) {
    const entry = entries[idx];
    const clamped = clampViewportText(entry.text, maxItemChars);
    if (!clamped) {
      idx += 1;
      continue;
    }
    if (batch.length >= maxItems) break;
    if (batch.length > 0 && chars + clamped.length > maxTotalChars) break;
    batch.push({ ...entry, text: clamped });
    chars += clamped.length;
    idx += 1;
  }
  return { batch, rest: entries.slice(idx) };
}
