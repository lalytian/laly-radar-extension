// Floating selection popover, selection quick-trigger badge & page status pill.
// Exclusively imported by pageTranslateScript.ts.
import {
  LALY_HOVER_CLASS,
  LALY_TRANS_ATTR,
  LALY_UI_ATTR,
  ensurePageTranslateStyles,
  removeSingleBilingualTranslation,
} from './pageTranslateStyles';

const PILL_ID = 'laly-bi-trans-pill';
const POPOVER_ID = 'laly-bi-trans-popover';
const SEL_BTN_ID = 'laly-bi-trans-sel-btn';

let dismissListenersBound = false;

export function updatePageStatusPill(
  doc: Document,
  state: {
    text: string;
    mode: 'bilingual' | 'replace' | 'snippet';
    isError?: boolean;
    onSwitchMode: (mode: 'bilingual' | 'replace') => void;
    onStop: () => void;
  }
): void {
  ensurePageTranslateStyles(doc);
  let pill = doc.getElementById(PILL_ID);
  if (!pill) {
    pill = doc.createElement('div');
    pill.id = PILL_ID;
    pill.className = 'laly-tr-pill';
    pill.setAttribute(LALY_UI_ATTR, '1');
    pill.setAttribute('translate', 'no');
    doc.body?.appendChild(pill);
  }
  pill.textContent = '';

  const label = doc.createElement('span');
  label.textContent = state.text;
  if (state.isError) label.style.color = '#fcd34d';
  pill.appendChild(label);

  const biBtn = doc.createElement('button');
  biBtn.type = 'button';
  biBtn.textContent = '双语';
  biBtn.setAttribute('data-active', state.mode === 'bilingual' ? '1' : '0');
  biBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    state.onSwitchMode('bilingual');
  });
  pill.appendChild(biBtn);

  const repBtn = doc.createElement('button');
  repBtn.type = 'button';
  repBtn.textContent = '整文替换';
  repBtn.setAttribute('data-active', state.mode === 'replace' ? '1' : '0');
  repBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    state.onSwitchMode('replace');
  });
  pill.appendChild(repBtn);

  const stopBtn = doc.createElement('button');
  stopBtn.type = 'button';
  stopBtn.textContent = '还原';
  stopBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    state.onStop();
  });
  pill.appendChild(stopBtn);
}

export function removePageStatusPill(doc: Document): void {
  const pill = doc.getElementById(PILL_ID);
  pill?.parentNode?.removeChild(pill);
}

export function showSelectionQuickTrigger(
  doc: Document,
  rect: { left: number; bottom: number; top: number },
  onClick: () => void
): void {
  ensurePageTranslateStyles(doc);
  removeSelectionQuickTrigger(doc);
  const btn = doc.createElement('button');
  btn.id = SEL_BTN_ID;
  btn.type = 'button';
  btn.className = 'laly-tr-sel-btn';
  btn.setAttribute(LALY_UI_ATTR, '1');
  btn.setAttribute('translate', 'no');
  btn.textContent = '译';
  btn.title = 'Laly 快速翻译选中文本';
  const left = Math.max(8, Math.min(window.innerWidth - 52, Math.round(rect.left)));
  const top = Math.max(8, Math.min(window.innerHeight - 36, Math.round(rect.bottom + 6)));
  btn.style.left = `${left}px`;
  btn.style.top = `${top}px`;
  btn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    removeSelectionQuickTrigger(doc);
    onClick();
  });
  doc.body?.appendChild(btn);
}

export function removeSelectionQuickTrigger(doc: Document): void {
  const btn = doc.getElementById(SEL_BTN_ID);
  btn?.parentNode?.removeChild(btn);
}

export function removeSelectionPopover(doc: Document): void {
  const pop = doc.getElementById(POPOVER_ID);
  pop?.parentNode?.removeChild(pop);
}

function getSelectionAnchorRect(): { top: number; left: number; bottom: number } {
  try {
    const sel = window.getSelection?.();
    if (sel && sel.rangeCount > 0) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (rect && (rect.width > 0 || rect.height > 0)) {
        return { top: rect.top, left: rect.left, bottom: rect.bottom };
      }
    }
  } catch {
    // Fallback coordinates
  }
  return { top: 48, left: Math.max(16, window.innerWidth - 380), bottom: 64 };
}

export interface SelectionPopoverPayload {
  sourceText: string;
  translatedText?: string;
  loading?: boolean;
  errorMessage?: string;
  tgt: string;
  engine?: string;
  cached?: boolean;
  onSwitchTarget: (nextTgt: 'zh-CN' | 'en') => void;
  onApplyInline?: () => void;
}

export function showSelectionPopover(doc: Document, payload: SelectionPopoverPayload): void {
  ensurePageTranslateStyles(doc);
  removeSelectionQuickTrigger(doc);
  let pop = doc.getElementById(POPOVER_ID);
  if (!pop) {
    pop = doc.createElement('div');
    pop.id = POPOVER_ID;
    pop.className = 'laly-tr-popover';
    pop.setAttribute(LALY_UI_ATTR, '1');
    pop.setAttribute('translate', 'no');
    doc.body?.appendChild(pop);
  }

  const rect = getSelectionAnchorRect();
  const maxLeft = Math.max(12, window.innerWidth - 376);
  const left = Math.max(12, Math.min(maxLeft, Math.round(rect.left)));
  const preferTop = rect.bottom + 10;
  const top =
    preferTop + 190 > window.innerHeight
      ? Math.max(12, Math.round(rect.top - 170))
      : Math.max(12, Math.round(preferTop));

  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  pop.textContent = '';

  const header = doc.createElement('div');
  header.style.cssText =
    'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid rgba(128,128,128,0.22);';

  const title = doc.createElement('strong');
  title.textContent = 'Laly 小段快译';
  title.style.cssText = 'font-size:12px;color:#285a40;';
  header.appendChild(title);

  const actions = doc.createElement('div');
  actions.style.cssText = 'display:inline-flex;align-items:center;gap:5px;';

  const mkBtn = (label: string, onClick: () => void) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText =
      'cursor:pointer;border:1px solid rgba(40,90,64,0.35);background:transparent;color:inherit;border-radius:6px;padding:1px 6px;font-size:11px;';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  };

  const nextTgt: 'zh-CN' | 'en' = payload.tgt === 'en' ? 'zh-CN' : 'en';
  actions.appendChild(mkBtn(payload.tgt === 'en' ? '切中文' : 'To EN', () => payload.onSwitchTarget(nextTgt)));

  if (payload.translatedText && payload.onApplyInline) {
    actions.appendChild(mkBtn('写入该段', payload.onApplyInline));
  }

  if (payload.translatedText) {
    const copyBtn = mkBtn('复制', () => {
      void navigator.clipboard?.writeText?.(payload.translatedText ?? '').then(() => {
        copyBtn.textContent = '已复制';
        setTimeout(() => {
          copyBtn.textContent = '复制';
        }, 1200);
      });
    });
    actions.appendChild(copyBtn);
  }

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '✕';
  closeBtn.setAttribute('aria-label', '关闭');
  closeBtn.style.cssText =
    'cursor:pointer;border:none;background:transparent;color:inherit;font-size:13px;padding:0 4px;opacity:0.75;';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    removeSelectionPopover(doc);
  });
  actions.appendChild(closeBtn);
  header.appendChild(actions);
  pop.appendChild(header);

  const srcBox = doc.createElement('div');
  srcBox.textContent =
    payload.sourceText.length > 180 ? `${payload.sourceText.slice(0, 180)}…` : payload.sourceText;
  srcBox.style.cssText = 'font-size:11.5px;opacity:0.72;margin-bottom:6px;word-break:break-word;';
  pop.appendChild(srcBox);

  const body = doc.createElement('div');
  if (payload.loading) {
    body.textContent = '正在翻译…';
    body.style.opacity = '0.75';
  } else if (payload.errorMessage) {
    body.textContent = payload.errorMessage;
    body.style.color = '#b45309';
    body.style.fontWeight = '600';
  } else {
    body.textContent = payload.translatedText ?? '';
    body.style.fontWeight = '500';
    body.style.wordBreak = 'break-word';
  }
  pop.appendChild(body);

  if (!payload.loading && !payload.errorMessage && (payload.engine || payload.cached)) {
    const meta = doc.createElement('div');
    meta.style.cssText = 'margin-top:6px;font-size:10.5px;opacity:0.6;';
    meta.textContent = payload.cached ? '缓存命中 · Laly Translate' : `引擎：${payload.engine || 'laly'}`;
    pop.appendChild(meta);
  }

  if (!dismissListenersBound) {
    dismissListenersBound = true;
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        removeSelectionPopover(doc);
        removeSelectionQuickTrigger(doc);
      }
    });
    doc.addEventListener('mousedown', (e) => {
      const current = doc.getElementById(POPOVER_ID);
      if (current && e.target instanceof Node && !current.contains(e.target)) {
        removeSelectionPopover(doc);
      }
      const selBtn = doc.getElementById(SEL_BTN_ID);
      if (selBtn && e.target instanceof Node && !selBtn.contains(e.target)) {
        removeSelectionQuickTrigger(doc);
      }
    });
  }
}

export interface SnippetInteractionDeps {
  isActive: () => boolean;
  isSnippetMode: () => boolean;
  getTargetLang: () => string;
  findBlock: (target: Element, tgt: string) => Element | null;
  extractText: (el: Element) => string;
  shouldSkip: (text: string, tgt: string) => boolean;
  normalizeText: (raw: string) => string;
  maxSelectionChars: number;
  onEnqueueBlock: (el: Element, text: string) => void;
  onUnqueueBlock: (el: Element) => void;
  onTranslateSelection: (text: string, tgt: 'zh-CN' | 'en', anchorEl: Element | null) => void;
}

export function attachSnippetListeners(doc: Document, deps: SnippetInteractionDeps): () => void {
  let hoveredEl: Element | null = null;
  const clearHover = () => {
    if (hoveredEl) {
      hoveredEl.classList?.remove?.(LALY_HOVER_CLASS);
      hoveredEl = null;
    }
  };

  doc.addEventListener('mouseup', (e) => {
    if (!deps.isActive()) return;
    const target = e.target as Element | null;
    if (target?.closest?.(`[${LALY_UI_ATTR}="1"]`)) return;
    setTimeout(() => {
      const sel = window.getSelection?.();
      const text = deps.normalizeText(sel?.toString() || '');
      if (!sel || text.length < 2 || text.length > deps.maxSelectionChars || sel.rangeCount === 0) {
        removeSelectionQuickTrigger(doc);
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const anchorEl =
        sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement ?? null;
      showSelectionQuickTrigger(doc, rect, () => {
        const autoTgt: 'zh-CN' | 'en' = deps.shouldSkip(text, 'zh-CN') ? 'en' : 'zh-CN';
        deps.onTranslateSelection(text, autoTgt, anchorEl);
      });
    }, 20);
  });

  doc.addEventListener('mouseover', (e) => {
    if (!deps.isActive() || !deps.isSnippetMode()) {
      clearHover();
      return;
    }
    const target = e.target as Element | null;
    if (!target || target.closest?.(`[${LALY_UI_ATTR}="1"]`)) {
      clearHover();
      return;
    }
    const block = deps.findBlock(target, deps.getTargetLang());
    if (block === hoveredEl) return;
    clearHover();
    if (block) {
      hoveredEl = block;
      block.classList?.add?.(LALY_HOVER_CLASS);
    }
  });

  doc.addEventListener(
    'click',
    (e) => {
      if (!deps.isActive()) return;
      const isDirect = deps.isSnippetMode() && !(window.getSelection?.()?.toString() || '').trim();
      if (!isDirect && !e.altKey) return;
      const target = e.target as Element | null;
      if (!target || target.closest?.(`[${LALY_UI_ATTR}="1"]`)) return;
      const block = deps.findBlock(target, deps.getTargetLang());
      if (!block) return;
      e.preventDefault();
      e.stopPropagation();
      if (block.getAttribute(LALY_TRANS_ATTR) === '1') {
        removeSingleBilingualTranslation(block);
        deps.onUnqueueBlock(block);
        return;
      }
      const text = deps.extractText(block);
      if (!text) return;
      deps.onEnqueueBlock(block, text);
    },
    true
  );

  return clearHover;
}
