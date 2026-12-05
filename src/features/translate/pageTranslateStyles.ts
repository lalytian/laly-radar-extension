// CSS stylesheet and lossless bilingual/replace DOM mutators for L2 translation.
// Exclusively imported by pageTranslateDom/Popover/Script so Rollup bundles it inline into page-translate.js.

export const LALY_TRANS_CLASS = 'laly-bi-trans';
export const LALY_ORIG_CLASS = 'laly-bi-orig';
export const LALY_HOVER_CLASS = 'laly-tr-hover';
export const LALY_TRANS_ATTR = 'data-laly-bi-translated';
export const LALY_MODE_ATTR = 'data-laly-trans-mode';
export const LALY_UI_ATTR = 'data-laly-translate-ui';
export const LALY_STYLE_ID = 'laly-bi-trans-style';

function normalizeClean(raw: string): string {
  return String(raw ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Wraps direct text nodes inside `el` with `.laly-bi-orig` so Replace mode can hide original text losslessly. */
function wrapOriginalTextNodes(el: Element, doc: Document): void {
  const snapshot = Array.from(el.childNodes);
  for (const node of snapshot) {
    if (node.nodeType === 3 && (node.nodeValue ?? '').trim().length > 0) {
      const wrapper = doc.createElement('span');
      wrapper.className = LALY_ORIG_CLASS;
      wrapper.setAttribute('data-laly-orig-wrap', '1');
      if (typeof el.insertBefore === 'function') {
        el.insertBefore(wrapper, node);
      } else {
        el.appendChild(wrapper);
      }
      wrapper.appendChild(node);
    }
  }
}

export function insertBilingualTranslation(el: Element, translatedText: string): HTMLElement | null {
  const clean = normalizeClean(translatedText);
  if (!clean) return null;
  const doc = el.ownerDocument;
  if (!doc) return null;

  let span: HTMLElement | null = null;
  for (let i = 0; i < el.children.length; i += 1) {
    const child = el.children[i];
    if (child.classList?.contains(LALY_TRANS_CLASS)) {
      span = child as HTMLElement;
      break;
    }
  }
  if (!span) {
    wrapOriginalTextNodes(el, doc);
    span = doc.createElement('span');
    span.className = LALY_TRANS_CLASS;
    span.setAttribute('data-laly-bi-node', '1');
    span.setAttribute('translate', 'no');
    el.appendChild(span);
  }
  span.textContent = clean;
  el.setAttribute(LALY_TRANS_ATTR, '1');
  return span;
}

export function removeSingleBilingualTranslation(el: Element): boolean {
  if (el.getAttribute(LALY_TRANS_ATTR) !== '1') return false;
  for (const child of Array.from(el.children)) {
    if (child.classList?.contains(LALY_TRANS_CLASS)) {
      el.removeChild(child);
    } else if (child.classList?.contains(LALY_ORIG_CLASS)) {
      while (child.childNodes.length > 0) {
        const inner = child.childNodes[0];
        if (typeof el.insertBefore === 'function') el.insertBefore(inner, child);
        else el.appendChild(inner);
      }
      el.removeChild(child);
    }
  }
  el.removeAttribute(LALY_TRANS_ATTR);
  return true;
}

export function removeAllBilingualTranslations(root: ParentNode): number {
  const nodes = Array.from(root.querySelectorAll(`.${LALY_TRANS_CLASS}`));
  for (const node of nodes) {
    node.parentNode?.removeChild(node);
  }
  const origWraps = Array.from(root.querySelectorAll(`.${LALY_ORIG_CLASS}`));
  for (const wrap of origWraps) {
    const parent = wrap.parentNode;
    if (!parent) continue;
    while (wrap.childNodes.length > 0) {
      const child = wrap.childNodes[0];
      if (typeof parent.insertBefore === 'function') {
        parent.insertBefore(child, wrap);
      } else {
        parent.appendChild(child);
      }
    }
    parent.removeChild(wrap);
  }
  const marked = Array.from(root.querySelectorAll(`[${LALY_TRANS_ATTR}]`));
  for (const el of marked) {
    el.removeAttribute(LALY_TRANS_ATTR);
  }
  return nodes.length;
}

export function setPageTranslateModeAttr(doc: Document, mode: 'bilingual' | 'replace' | 'snippet' | null): void {
  if (!doc.documentElement) return;
  if (!mode) {
    doc.documentElement.removeAttribute(LALY_MODE_ATTR);
  } else {
    doc.documentElement.setAttribute(LALY_MODE_ATTR, mode);
  }
}

export function ensurePageTranslateStyles(doc: Document): void {
  if (doc.getElementById(LALY_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = LALY_STYLE_ID;
  style.textContent = `
.${LALY_ORIG_CLASS} { display: contents; }
.${LALY_HOVER_CLASS} {
  outline: 1.5px dashed rgba(40, 90, 64, 0.58) !important; outline-offset: 2px;
  border-radius: 4px; cursor: pointer !important;
}
.${LALY_TRANS_CLASS} {
  display: block; margin-top: 0.26em; padding-left: 0.55em;
  border-left: 2px solid rgba(40, 90, 64, 0.52);
  font-size: 0.94em; line-height: 1.55; font-weight: 400; opacity: 0.88; word-break: break-word;
}
[${LALY_MODE_ATTR}="bilingual"] [${LALY_TRANS_ATTR}="1"] {
  -webkit-line-clamp: unset !important; max-height: none !important; overflow: visible !important; white-space: normal !important;
}
[${LALY_MODE_ATTR}="replace"] [${LALY_TRANS_ATTR}="1"] > :not(.${LALY_TRANS_CLASS}) {
  display: none !important;
}
[${LALY_MODE_ATTR}="replace"] [${LALY_TRANS_ATTR}="1"] > .${LALY_TRANS_CLASS} {
  display: inline; margin: 0; padding: 0; border-left: none;
  font-size: inherit; line-height: inherit; font-weight: inherit; opacity: 1; color: inherit;
}
.laly-tr-pill {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483646;
  display: inline-flex; align-items: center; gap: 5px; padding: 5px 9px; border-radius: 999px;
  background: rgba(24, 34, 28, 0.94); color: #f4f7f2; border: 1px solid rgba(143, 196, 160, 0.35);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  font: 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
}
.laly-tr-pill button {
  all: unset; cursor: pointer; padding: 2px 7px; border-radius: 999px;
  background: rgba(143, 196, 160, 0.16); color: #cdebd7; font-weight: 600;
}
.laly-tr-pill button[data-active="1"] { background: #285a40; color: #fffefa; }
.laly-tr-pill button:hover { background: rgba(143, 196, 160, 0.32); }
.laly-tr-sel-btn {
  position: fixed; z-index: 2147483647; cursor: pointer;
  padding: 3px 9px; border-radius: 999px; border: 1px solid rgba(143, 196, 160, 0.55);
  background: #285a40; color: #fffefa; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.24);
  font: 600 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
}
.laly-tr-popover {
  position: fixed; z-index: 2147483647; width: min(360px, calc(100vw - 24px));
  max-height: 300px; overflow: auto; padding: 10px 12px; border-radius: 12px;
  background: #ffffff; color: #1e2721; border: 1px solid #d5ddd6; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
  font: 13px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
}
@media (prefers-color-scheme: dark) {
  .laly-tr-popover { background: #1a231d; color: #edf0e9; border-color: #364439; }
}`;
  (doc.head || doc.documentElement).appendChild(style);
}

export function removePageTranslateStyles(doc: Document): void {
  const el = doc.getElementById(LALY_STYLE_ID);
  el?.parentNode?.removeChild(el);
}
