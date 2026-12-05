import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chunkTranslateItems,
  isAlreadyTargetLang,
  isMostlyChinese,
  isNoiseOrUntranslatable,
  pickSmartCardTargetLang,
  pickToggleTargetLang,
} from '../src/features/translate/textUtils';
import {
  clearBackgroundTranslateCache,
  getBackgroundTranslateCacheSize,
  parseTranslateRetryAfterSec,
  translateBatch,
} from '../src/features/translate/translateApi';
import {
  AUTH_REQUIRED_ZH,
  TRANSLATE_API_ENDPOINT,
  TRANSLATE_API_LIMITS,
  TRANSLATE_VIEWPORT_LIMITS,
} from '../src/features/translate/types';
import {
  LALY_MODE_ATTR,
  LALY_ORIG_CLASS,
  LALY_TRANS_ATTR,
  LALY_TRANS_CLASS,
  collectTranslatableBlocks,
  extractElementText,
  findNearestTranslatableBlock,
  hasSkippedAncestorOrSelf,
  insertBilingualTranslation,
  removeAllBilingualTranslations,
  resolveTranslationTarget,
  setPageTranslateModeAttr,
  shouldSkipDomText,
  sliceViewportBatch,
} from '../src/features/translate/pageTranslateDom';
import { removeSingleBilingualTranslation } from '../src/features/translate/pageTranslateStyles';
import { ViewportTranslateQueue } from '../src/features/translate/pageTranslateQueue';
import {
  CONTEXT_MENU_TRANSLATE_PAGE,
  CONTEXT_MENU_TRANSLATE_PAGE_REPLACE,
  CONTEXT_MENU_TRANSLATE_SELECTION,
  handleTranslateRuntimeMessage,
  isRestrictedScriptUrl,
  registerTranslateContextMenus,
} from '../src/features/translate/backgroundTranslate';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

// Minimal DOM tree shim for testing pageTranslateDom in Node Vitest without jsdom
class MockTextNode {
  nodeType = 3;
  nodeValue: string;
  parentNode: MockElement | null = null;
  constructor(val: string) {
    this.nodeValue = val;
  }
}

class MockElement {
  nodeType = 1;
  tagName: string;
  attributes = new Map<string, string>();
  classListSet = new Set<string>();
  childNodes: Array<MockElement | MockTextNode> = [];
  parentNode: MockElement | null = null;
  hidden = false;
  isConnected = true;
  ownerDocument: MockDocument;

  constructor(tag: string, doc: MockDocument) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
  }

  get parentElement(): MockElement | null {
    return this.parentNode;
  }

  get children(): MockElement[] {
    return this.childNodes.filter((n): n is MockElement => n instanceof MockElement);
  }

  get className(): string {
    return Array.from(this.classListSet).join(' ');
  }

  set className(val: string) {
    this.classListSet = new Set(val.split(/\s+/).filter(Boolean));
  }

  get classList() {
    return {
      contains: (c: string) => this.classListSet.has(c),
      add: (c: string) => this.classListSet.add(c),
    };
  }

  get textContent(): string {
    return this.childNodes
      .map((n) => (n instanceof MockTextNode ? n.nodeValue : n.textContent))
      .join('');
  }

  set textContent(val: string) {
    this.childNodes = val ? [new MockTextNode(val)] : [];
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, val: string): void {
    this.attributes.set(name, val);
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  appendChild<T extends MockElement | MockTextNode>(node: T): T {
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  insertBefore<T extends MockElement | MockTextNode>(node: T, refNode: MockElement | MockTextNode | null): T {
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    if (!refNode) {
      this.childNodes.push(node);
      return node;
    }
    const idx = this.childNodes.indexOf(refNode);
    if (idx < 0) this.childNodes.push(node);
    else this.childNodes.splice(idx, 0, node);
    return node;
  }

  removeChild(node: MockElement | MockTextNode): void {
    const idx = this.childNodes.indexOf(node);
    if (idx >= 0) {
      this.childNodes.splice(idx, 1);
      node.parentNode = null;
    }
  }

  querySelectorAll(selector: string): MockElement[] {
    const results: MockElement[] = [];
    const tokens = selector
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const matches = (el: MockElement): boolean =>
      tokens.some((tok) => {
        if (tok.startsWith('.')) return el.classListSet.has(tok.slice(1));
        if (tok.startsWith('[') && tok.endsWith(']')) {
          return el.attributes.has(tok.slice(1, -1));
        }
        return el.tagName === tok.toUpperCase();
      });

    const walk = (node: MockElement) => {
      for (const child of node.children) {
        if (matches(child)) results.push(child);
        walk(child);
      }
    };
    walk(this);
    return results;
  }
}

class MockDocument {
  documentElement: MockElement;
  body: MockElement;
  constructor() {
    this.documentElement = new MockElement('html', this);
    this.body = new MockElement('body', this);
    this.documentElement.appendChild(this.body);
  }
  createElement(tag: string): MockElement {
    return new MockElement(tag, this);
  }
  querySelectorAll(selector: string): MockElement[] {
    return this.body.querySelectorAll(selector);
  }
}

describe('Translate text filtering & language detection', () => {
  it('skips pure numbers, symbols, URLs, versions, and short noise', () => {
    expect(isNoiseOrUntranslatable('')).toBe(true);
    expect(isNoiseOrUntranslatable('   ')).toBe(true);
    expect(isNoiseOrUntranslatable('123456')).toBe(true);
    expect(isNoiseOrUntranslatable('$19.99 / 100%')).toBe(true);
    expect(isNoiseOrUntranslatable('v1.2.3-beta')).toBe(true);
    expect(isNoiseOrUntranslatable('https://lalyvip.com/deal')).toBe(true);
    expect(isNoiseOrUntranslatable('admin@lalyvip.com')).toBe(true);
    expect(isNoiseOrUntranslatable('--- *** ===')).toBe(true);
    expect(isNoiseOrUntranslatable('--max-tokens')).toBe(true);
    expect(isNoiseOrUntranslatable('OpenAI releases new reasoning model')).toBe(false);
    expect(isNoiseOrUntranslatable('开源大语言模型推理框架')).toBe(false);
  });

  it('detects target-language text accurately and picks toggle target (中↔英)', () => {
    expect(isMostlyChinese('开源大语言模型推理框架')).toBe(true);
    expect(isMostlyChinese('OpenAI 发布 GPT-5 API 价格下调 50%')).toBe(true);
    expect(isMostlyChinese('OpenAI releases GPT-5 API pricing update')).toBe(false);

    expect(isAlreadyTargetLang('今天发布全新开源模型', 'zh-CN')).toBe(true);
    expect(isAlreadyTargetLang('New open-source release today', 'zh-CN')).toBe(false);
    expect(isAlreadyTargetLang('New open-source release today', 'en')).toBe(true);
    expect(isAlreadyTargetLang('今天发布全新开源模型', 'en')).toBe(false);
    expect(isAlreadyTargetLang('これはテストの文章です', 'ja')).toBe(true);
    expect(isAlreadyTargetLang('이것은 테스트 문장입니다', 'ko')).toBe(true);

    expect(pickToggleTargetLang('开源模型今日更新')).toBe('en');
    expect(pickToggleTargetLang('Open source model update today')).toBe('zh-CN');

    // Mixed titles with short Chinese prefix + long English core must NOT be classified as already Chinese
    expect(isMostlyChinese('[快讯] OpenAI launches GPT-5 Pro with 2M context window')).toBe(false);

    // Smart card target selection: English title + long Chinese summary must target zh-CN (not en!)
    expect(
      pickSmartCardTargetLang(
        [
          { id: 'title', text: 'OpenAI releases GPT-5 Pro with 2M context window' },
          { id: 'summary', text: '据官方博客报道，OpenAI 今日发布全新模型并下调价格。' },
        ],
        'zh'
      )
    ).toBe('zh-CN');
    expect(
      pickSmartCardTargetLang(
        [
          { id: 'title', text: '新用户免费领取云额度' },
          { id: 'summary', text: '实名注册后即可领取一年免费计算资源。' },
        ],
        'zh'
      )
    ).toBe('en');
  });
});

describe('Batch chunking limits (API 30/8000/2000 & Viewport 15/4000/2000)', () => {
  it('enforces API maxItems <= 30, maxTotalChars <= 8000, and maxItemChars <= 2000', () => {
    const manyItems = Array.from({ length: 65 }, (_, i) => ({
      id: `p${i + 1}`,
      text: `Paragraph number ${i + 1} with sample English content.`,
    }));
    const batches = chunkTranslateItems(manyItems, TRANSLATE_API_LIMITS);
    expect(batches).toHaveLength(3);
    expect(batches[0]).toHaveLength(30);
    expect(batches[1]).toHaveLength(30);
    expect(batches[2]).toHaveLength(5);

    // Oversized total chars & oversized single item (> 2000 chars)
    const longItems = Array.from({ length: 6 }, (_, i) => ({
      id: `long-${i}`,
      text: 'A'.repeat(2500),
    }));
    const charBatches = chunkTranslateItems(longItems, TRANSLATE_API_LIMITS);
    for (const batch of charBatches) {
      expect(batch.length).toBeLessThanOrEqual(30);
      const totalChars = batch.reduce((sum, it) => sum + it.text.length, 0);
      expect(totalChars).toBeLessThanOrEqual(8000);
      for (const item of batch) {
        expect(item.text.length).toBeLessThanOrEqual(2000);
      }
    }
    expect(charBatches).toHaveLength(2); // 4 * 2000 = 8000, then 2 * 2000 = 4000
  });

  it('enforces L2 viewport batching limits (<= 15 items and <= 4000 chars)', () => {
    const doc = new MockDocument();
    const entries = Array.from({ length: 20 }, (_, i) => ({
      id: `v${i + 1}`,
      el: doc.createElement('p') as unknown as Element,
      text: `Viewport block ${i + 1} `.repeat(10).trim(),
    }));
    const { batch, rest } = sliceViewportBatch(
      entries,
      TRANSLATE_VIEWPORT_LIMITS.maxItems,
      TRANSLATE_VIEWPORT_LIMITS.maxTotalChars,
      TRANSLATE_VIEWPORT_LIMITS.maxItemChars
    );
    expect(batch.length).toBeLessThanOrEqual(15);
    expect(batch.reduce((acc, e) => acc + e.text.length, 0)).toBeLessThanOrEqual(4000);
    expect(batch.length + rest.length).toBe(20);

    // Character limit triggers before 15 items when paragraphs are long
    const heavyEntries = Array.from({ length: 10 }, (_, i) => ({
      id: `h${i + 1}`,
      el: doc.createElement('p') as unknown as Element,
      text: 'B'.repeat(1500),
    }));
    const heavySlice = sliceViewportBatch(heavyEntries, 15, 4000, 2000);
    expect(heavySlice.batch).toHaveLength(2); // 2 * 1500 = 3000 <= 4000; 3rd would be 4500 > 4000
    expect(heavySlice.rest).toHaveLength(8);
  });
});

describe('L2 DOM protection, bilingual insertion, and lossless removal', () => {
  it('skips code/pre/kbd/script/style/svg/input/textarea/already-Chinese/numeric blocks and avoids double-translating nested containers', () => {
    const doc = new MockDocument();
    const article = doc.createElement('article');
    doc.body.appendChild(article);

    const pEn = doc.createElement('p');
    pEn.appendChild(new MockTextNode('Fast Rust compiler with incremental caching'));
    article.appendChild(pEn);

    const pZh = doc.createElement('p');
    pZh.appendChild(new MockTextNode('这是一段已经是简体中文的说明段落'));
    article.appendChild(pZh);

    const pNum = doc.createElement('p');
    pNum.appendChild(new MockTextNode('2026-12-05 $99.00'));
    article.appendChild(pNum);

    const pre = doc.createElement('pre');
    const code = doc.createElement('code');
    code.appendChild(new MockTextNode('const translate = () => "skip me";'));
    pre.appendChild(code);
    article.appendChild(pre);

    const kbd = doc.createElement('kbd');
    kbd.appendChild(new MockTextNode('Ctrl+Shift+P'));
    article.appendChild(kbd);

    const svg = doc.createElement('svg');
    const svgText = doc.createElement('p');
    svgText.appendChild(new MockTextNode('Inside SVG should be skipped'));
    svg.appendChild(svgText);
    article.appendChild(svg);

    const textarea = doc.createElement('textarea');
    textarea.appendChild(new MockTextNode('User draft text should never be translated'));
    article.appendChild(textarea);

    const editable = doc.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    editable.appendChild(new MockTextNode('Editable rich text block'));
    article.appendChild(editable);

    const pWithInlineCode = doc.createElement('p');
    pWithInlineCode.appendChild(new MockTextNode('Run command'));
    const inlineCode = doc.createElement('code');
    inlineCode.appendChild(new MockTextNode('npm run build'));
    pWithInlineCode.appendChild(inlineCode);
    pWithInlineCode.appendChild(new MockTextNode('to bundle the project.'));
    article.appendChild(pWithInlineCode);

    expect(hasSkippedAncestorOrSelf(code as unknown as Element)).toBe(true);
    expect(hasSkippedAncestorOrSelf(svgText as unknown as Element)).toBe(true);
    expect(hasSkippedAncestorOrSelf(editable as unknown as Element)).toBe(true);
    expect(shouldSkipDomText('123.45', 'zh-CN')).toBe(true);

    // Short inline <code> inside prose is preserved as grammatical sentence context
    // (while <pre><code> blocks remain 100% skipped above)
    expect(extractElementText(pWithInlineCode as unknown as Element)).toBe(
      'Run command npm run build to bundle the project.'
    );

    const blocks = collectTranslatableBlocks(doc as unknown as ParentNode, 'zh-CN');
    // Only the 2 leaf English paragraphs should be collected (not article wrapper, not zh, not code/svg/editable/numeric)
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toBe(pEn);
    expect(blocks[1]).toBe(pWithInlineCode);

    // Insert bilingual spans (wrapping original text in .laly-bi-orig for lossless replace mode)
    const span = insertBilingualTranslation(pEn as unknown as Element, '支持增量缓存的高速 Rust 编译器');
    expect(span).not.toBeNull();
    expect(pEn.getAttribute(LALY_TRANS_ATTR)).toBe('1');
    expect(pEn.children.some((c) => c.classList.contains(LALY_TRANS_CLASS))).toBe(true);
    expect(pEn.children.some((c) => c.classList.contains(LALY_ORIG_CLASS))).toBe(true);

    // Switch to Replace mode attribute and verify lossless restoration unwraps .laly-bi-orig
    setPageTranslateModeAttr(doc as unknown as Document, 'replace');
    expect(doc.documentElement.getAttribute(LALY_MODE_ATTR)).toBe('replace');

    const removedCount = removeAllBilingualTranslations(doc as unknown as ParentNode);
    setPageTranslateModeAttr(doc as unknown as Document, null);
    expect(removedCount).toBe(1);
    expect(pEn.getAttribute(LALY_TRANS_ATTR)).toBeNull();
    expect(doc.documentElement.getAttribute(LALY_MODE_ATTR)).toBeNull();
    expect(pEn.children).toHaveLength(0);
    expect(pEn.textContent).toBe('Fast Rust compiler with incremental caching');
  });

  it('extracts headings accurately without breaking inline spans, strips badge noise, and targets inner <a> links', () => {
    const doc = new MockDocument();

    // Inline spans splitting words (e.g. Don't, GPT-5) must stay intact without stray spaces
    const h1 = doc.createElement('h1');
    h1.appendChild(new MockTextNode('Don'));
    const s1 = doc.createElement('span');
    s1.appendChild(new MockTextNode("'"));
    h1.appendChild(s1);
    h1.appendChild(new MockTextNode('t miss GPT'));
    const s2 = doc.createElement('span');
    s2.appendChild(new MockTextNode('-'));
    h1.appendChild(s2);
    h1.appendChild(new MockTextNode('5'));
    doc.body.appendChild(h1);
    expect(extractElementText(h1 as unknown as Element)).toBe("Don't miss GPT-5");

    // Heading with linked title + numeric badge should strip numeric badge and target inner <a>
    const h2 = doc.createElement('h2');
    const titleLink = doc.createElement('a');
    titleLink.appendChild(new MockTextNode('Introducing Claude 4 Architecture'));
    const badge = doc.createElement('span');
    badge.className = 'badge count';
    badge.appendChild(new MockTextNode('#42'));
    h2.appendChild(titleLink);
    h2.appendChild(badge);
    doc.body.appendChild(h2);
    expect(extractElementText(h2 as unknown as Element)).toBe('Introducing Claude 4 Architecture');
    expect(resolveTranslationTarget(h2 as unknown as Element)).toBe(titleLink);

    // Heading with linked title + English subtitle MUST keep <h3> as target so no English tail is left untranslated
    const h3 = doc.createElement('h3');
    const h3Link = doc.createElement('a');
    h3Link.appendChild(new MockTextNode('OpenAI o3'));
    const h3Sub = doc.createElement('span');
    h3Sub.appendChild(new MockTextNode(' — Technical Report'));
    h3.appendChild(h3Link);
    h3.appendChild(h3Sub);
    doc.body.appendChild(h3);
    expect(extractElementText(h3 as unknown as Element)).toBe('OpenAI o3 — Technical Report');
    expect(resolveTranslationTarget(h3 as unknown as Element)).toBe(h3);

    // Adjacent split-word spans (`<span>Build</span><span>Better</span>`) get proper spacing
    const h4 = doc.createElement('h4');
    const w1 = doc.createElement('span');
    w1.appendChild(new MockTextNode('Build'));
    const w2 = doc.createElement('span');
    w2.appendChild(new MockTextNode('Better'));
    h4.appendChild(w1);
    h4.appendChild(w2);
    doc.body.appendChild(h4);
    expect(extractElementText(h4 as unknown as Element)).toBe('Build Better');

    // Standalone title <a>, <span class="title">, and <button> inside complex cards must ALL be collected
    const cardDiv = doc.createElement('div');
    const storyLink = doc.createElement('a');
    storyLink.appendChild(new MockTextNode('Show HN: Local-first SQLite sync engine'));
    const spanTitle = doc.createElement('span');
    spanTitle.appendChild(new MockTextNode('How we scaled Postgres to 10M QPS'));
    const accordionBtn = doc.createElement('button');
    accordionBtn.appendChild(new MockTextNode('How does caching work?'));
    const metaDiv = doc.createElement('div');
    metaDiv.appendChild(new MockTextNode('42 points'));
    cardDiv.appendChild(storyLink);
    cardDiv.appendChild(spanTitle);
    cardDiv.appendChild(accordionBtn);
    cardDiv.appendChild(metaDiv);
    doc.body.appendChild(cardDiv);

    const blocks = collectTranslatableBlocks(doc as unknown as ParentNode, 'zh-CN');
    expect(blocks).toContain(h1);
    expect(blocks).toContain(titleLink);
    expect(blocks).toContain(h3);
    expect(blocks).toContain(h4);
    expect(blocks).toContain(storyLink);
    expect(blocks).toContain(spanTitle);
    expect(blocks).toContain(accordionBtn);

    // Snippet quick-translate helper finds nearest translatable block from nested inline node
    expect(findNearestTranslatableBlock(s1 as unknown as Element, 'zh-CN')).toBe(h1);

    // Direct-click single-paragraph toggle: insert then remove a single block losslessly
    insertBilingualTranslation(h1 as unknown as Element, '别错过 GPT-5');
    expect(h1.getAttribute(LALY_TRANS_ATTR)).toBe('1');
    expect(removeSingleBilingualTranslation(h1 as unknown as Element)).toBe(true);
    expect(h1.getAttribute(LALY_TRANS_ATTR)).toBeNull();
    expect(extractElementText(h1 as unknown as Element)).toBe("Don't miss GPT-5");
  });
});

describe('POST /deal/api/translate client, dual-layer cache, and 401/429 degradation', () => {
  beforeEach(() => {
    clearBackgroundTranslateCache();
  });

  it('calls locked /deal/api/translate contract with Bearer JWT and caches results', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe(TRANSLATE_API_ENDPOINT);
      expect(init?.method).toBe('POST');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer jwt-token-123');
      const reqBody = JSON.parse(String(init?.body)) as {
        src: string;
        tgt: string;
        items: Array<{ id: string; text: string }>;
      };
      expect(reqBody.src).toBe('auto');
      expect(reqBody.tgt).toBe('zh-CN');
      // Identical texts inside one batch should be deduplicated before sending
      expect(reqBody.items).toHaveLength(1);

      return new Response(
        JSON.stringify({
          ok: true,
          data: {
            src: 'auto',
            tgt: 'zh-CN',
            items: [
              { id: reqBody.items[0].id, text: '你好世界', engine: 'oci-google', cached: false, elapsed_ms: 18 },
            ],
          },
          meta: { count: 1, total_elapsed_ms: 18 },
          error: null,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const first = await translateBatch({
      tgt: 'zh-CN',
      items: [
        { id: 'p1', text: 'Hello world' },
        { id: 'p2', text: 'Hello world' },
      ],
      accessToken: 'jwt-token-123',
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(first.ok).toBe(true);
    expect(first.items).toHaveLength(2);
    expect(first.items[0].text).toBe('你好世界');
    expect(first.items[1].text).toBe('你好世界');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getBackgroundTranslateCacheSize()).toBe(1);

    // Second identical call hits background cache with zero network fetch
    const second = await translateBatch({
      tgt: 'zh-CN',
      items: [{ id: 'p3', text: 'Hello world' }],
      accessToken: 'jwt-token-123',
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(second.ok).toBe(true);
    expect(second.items[0].cached).toBe(true);
    expect(second.items[0].elapsed_ms).toBe(0);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('degrades gracefully on missing token and HTTP 401 with friendly Chinese prompt', async () => {
    const noToken = await translateBatch({
      tgt: 'zh-CN',
      items: [{ id: 'p1', text: 'Translate me' }],
      accessToken: null,
    });
    expect(noToken.ok).toBe(false);
    expect(noToken.errorCode).toBe('AUTH_REQUIRED');
    expect(noToken.errorMessage).toBe(AUTH_REQUIRED_ZH);

    const fetcher401 = vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401 }));
    const res401 = await translateBatch({
      tgt: 'zh-CN',
      items: [{ id: 'p1', text: 'Translate me' }],
      accessToken: 'expired-jwt',
      fetcher: fetcher401 as unknown as typeof fetch,
    });
    expect(res401.ok).toBe(false);
    expect(res401.errorCode).toBe('AUTH_REQUIRED');
    expect(res401.errorMessage).toBe(AUTH_REQUIRED_ZH);
  });

  it('parses retry_after on HTTP 429 and enforces cooldown before firing new fetches', async () => {
    expect(parseTranslateRetryAfterSec('15', null)).toBe(15);
    expect(parseTranslateRetryAfterSec(null, { ok: false, data: null, retry_after: 22 })).toBe(22);

    const fetcher429 = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ ok: false, data: null, error: { message: 'rate limit', retry_after: 12 } }),
          { status: 429, headers: { 'Retry-After': '12' } }
        )
    );
    const res1 = await translateBatch({
      tgt: 'zh-CN',
      items: [{ id: 'p1', text: 'Rate limited sentence' }],
      accessToken: 'valid-jwt',
      fetcher: fetcher429 as unknown as typeof fetch,
    });
    expect(res1.ok).toBe(false);
    expect(res1.errorCode).toBe('RATE_LIMITED');
    expect(res1.retryAfterSec).toBe(12);
    expect(fetcher429).toHaveBeenCalledTimes(1);

    // Immediate follow-up call short-circuits during cooldown without hitting network
    const res2 = await translateBatch({
      tgt: 'zh-CN',
      items: [{ id: 'p2', text: 'Another sentence' }],
      accessToken: 'valid-jwt',
      fetcher: fetcher429 as unknown as typeof fetch,
    });
    expect(res2.ok).toBe(false);
    expect(res2.errorCode).toBe('RATE_LIMITED');
    expect(fetcher429).toHaveBeenCalledTimes(1);
  });
});

describe('ViewportTranslateQueue dedupe cache & 429 pause/resume', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('batches viewport items, pauses on 429 retry_after, resumes cleanly, and reuses in-page cache', async () => {
    const doc = new MockDocument();
    const el1 = doc.createElement('p');
    const el2 = doc.createElement('p');
    const el3 = doc.createElement('p');

    let calls = 0;
    const sendBatch = vi.fn(async (_tgt: string, items: Array<{ id: string; text: string }>) => {
      calls += 1;
      if (calls === 1) {
        return {
          ok: false,
          errorCode: 'RATE_LIMITED',
          retryAfterSec: 5,
          errorMessage: 'rate limited',
        };
      }
      return {
        ok: true,
        items: items.map((it) => ({ id: it.id, text: `ZH:${it.text}`, engine: 'oci', cached: false })),
      };
    });

    const applied: Array<{ el: Element; text: string }> = [];
    const queue = new ViewportTranslateQueue({
      sendBatch,
      applyTranslation: (el, text) => {
        applied.push({ el, text });
        return true;
      },
      flushDelayMs: 50,
    });

    queue.start('zh-CN');
    queue.enqueue(el1 as unknown as Element, 'First visible paragraph');
    queue.enqueue(el2 as unknown as Element, 'Second visible paragraph');

    // Trigger first flush -> hits 429 and pauses queue
    await vi.advanceTimersByTimeAsync(60);
    expect(sendBatch).toHaveBeenCalledTimes(1);
    expect(queue.getSnapshot().errorCode).toBe('RATE_LIMITED');
    expect(queue.getSnapshot().pausedUntil).not.toBeNull();
    expect(queue.getSnapshot().pendingCount).toBe(2);

    // Advance past 5s retry_after -> automatically resumes and translates both
    await vi.advanceTimersByTimeAsync(5200);
    expect(sendBatch).toHaveBeenCalledTimes(2);
    expect(queue.getSnapshot().translatedCount).toBe(2);
    expect(queue.getSnapshot().errorCode).toBeUndefined();
    expect(applied).toHaveLength(2);

    // Enqueueing an element with already-translated text hits in-page Map cache immediately (0 extra sendBatch calls)
    const needsNet = queue.enqueue(el3 as unknown as Element, 'First visible paragraph');
    expect(needsNet).toBe(false);
    expect(sendBatch).toHaveBeenCalledTimes(2);
    expect(applied).toHaveLength(3);

    queue.stop();
    expect(queue.getSnapshot().pendingCount).toBe(0);
  });
});

describe('Background translate wiring & architectural redlines', () => {
  it('registers right-click context menus and blocks restricted browser URLs', () => {
    const created: Array<Record<string, unknown>> = [];
    const chromeMock = {
      contextMenus: {
        removeAll: (cb: () => void) => cb(),
        create: (opts: Record<string, unknown>, cb?: () => void) => {
          created.push(opts);
          cb?.();
        },
      },
      runtime: { lastError: undefined },
    };
    const prevChrome = (globalThis as Record<string, unknown>).chrome;
    (globalThis as Record<string, unknown>).chrome = chromeMock;
    try {
      registerTranslateContextMenus();
      expect(created.map((c) => c.id)).toEqual([
        CONTEXT_MENU_TRANSLATE_SELECTION,
        CONTEXT_MENU_TRANSLATE_PAGE,
        CONTEXT_MENU_TRANSLATE_PAGE_REPLACE,
      ]);
      expect(isRestrictedScriptUrl('chrome://settings')).toBe(true);
      expect(isRestrictedScriptUrl('chrome-extension://abc/sidepanel.html')).toBe(true);
      expect(isRestrictedScriptUrl('https://chromewebstore.google.com/detail/foo')).toBe(true);
      expect(isRestrictedScriptUrl('https://news.ycombinator.com/')).toBe(false);

      // Unhandled message returns false
      expect(handleTranslateRuntimeMessage({ type: 'UNKNOWN_MSG' }, {}, () => {})).toBe(false);
    } finally {
      (globalThis as Record<string, unknown>).chrome = prevChrome;
    }
  });

  it('enforces zero background polling/alarms and strict <400 lines per file in src/features/translate/', () => {
    const translateDir = path.join(ROOT, 'src', 'features', 'translate');
    const files = fs.readdirSync(translateDir).filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(8);

    for (const file of files) {
      const content = fs.readFileSync(path.join(translateDir, file), 'utf8');
      const lines = content.replace(/\r?\n$/, '').split(/\r?\n/).length;
      expect(lines, `${file} exceeds 400-line limit (${lines})`).toBeLessThan(400);
      expect(content, `${file} must not create background alarms`).not.toMatch(/chrome\.alarms/);
      expect(content, `${file} must not add setInterval polling`).not.toMatch(/\bsetInterval\s*\(/);
    }
  });
});
