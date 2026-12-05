import type { CatalogFacetOption } from './catalogPagination';
import type { FilterChip, Lang, RadarCard } from '../types/radar';

export type AiMarket = 'cn' | 'global';
export type AiSubTab = 'benefits' | 'activities' | 'pricing';
export type BenefitKindFilter = 'all' | 'daily' | 'free' | 'new' | 'education';

export interface AiBoard {
  n: string;
  c: number[];
}

export interface AiVendor {
  id: number;
  n: string;
  d?: string;
  u?: string;
  r?: number;
  c?: number[];
  t?: string;
  b?: Array<[string, string]>;
  a?: Array<[string, string, string]>;
  q?: Array<[string, string]>;
  w?: Array<[string, string]>;
  s?: string[];
  p?: {
    f?: string;
    m?: string;
    note?: string;
    rows?: string[][];
  };
  no_card?: boolean;
  daily_claim?: boolean;
  has_edu_perk?: boolean;
  board_id?: number;
  board_ids?: number[];
  board_labels?: string[];
}

export interface AiDataset {
  meta?: Record<string, unknown>;
  boards: AiBoard[];
  cats: Array<string | { n?: string }>;
  vendors: AiVendor[];
}

export interface CollectedBenefit {
  v: AiVendor;
  name: string;
  match: string;
  desc: string;
  kind: 'free' | 'new' | 'education';
  base?: boolean;
  daily: boolean;
  row: string[] | null;
  rights: string;
  value: string;
  deadline: string;
}

export interface AiGuideResult {
  market: AiMarket;
  boards: AiBoard[];
  benefits: RadarCard[];
  activities: RadarCard[];
  pricing: RadarCard[];
  benefitCounts: Record<BenefitKindFilter, number>;
  boardChips: Record<AiSubTab, FilterChip[]>;
  vendorCount: number;
  fetchedAt: number;
}

export interface AiV4CachedBundle {
  total: number;
  rawBoards: CatalogFacetOption[];
  vendors: AiVendor[];
}

// Rules aligned with https://lalyvip.com/ai/rules/site-rules.js & aiglobal/rules/site-rules.js
const RE_VALUE =
  /\$?\s*[\d,.]+\s*(?:亿|万)?\s*(?:tokens?|credits?|积分|额度|点|元|美元|次|张|分钟|个月|年|天)/i;
const RE_COUPON = /满\s*[\d,]+\s*减\s*[\d,]+/;
const RE_PICK = /(\d+)\s*选\s*1/;
export const RE_DATE_STRICT = /20\d{2}-\d{2}-\d{2}/g;
const RE_VALIDITY =
  /(?:有效期|活动期|截止)[^；。,，]{0,28}(?:\d+\s*天|小时|重置|过期|有效|截止)/;
const RE_PERIOD = /(?:每日|每周|每月|永久|长期)[^；。,，]{0,24}/;
const RE_DAILY = /每日(?!\s*限量)|每天|签到|日领|天天|\bdaily\b|\bevery\s*day\b|\bcheck-?in\b/i;

const KW_INFO_TOKENS = [
  '新用户',
  '新客',
  '注册',
  '每日',
  '每月',
  '每周',
  '学生',
  '教育',
  '教师',
  '邀请',
  '免费',
  '试用',
  '登录',
];
const KW_BENEFIT_HINT = ['免费', '额度', '赠点', '每月', '每日', '新客', '新用户', '试用'];
const RE_BENEFIT_HINT = new RegExp(KW_BENEFIT_HINT.join('|'));

export function cut(s: unknown, n: number): string {
  const clean = String(s ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > n ? `${clean.slice(0, n - 1)}…` : clean;
}

function arrPairs(v: AiVendor, key: 'b' | 'q' | 'w'): Array<[string, string]> {
  const val = v[key];
  return Array.isArray(val) ? val : [];
}

function firstClause(s: string, maxLen = 14): string {
  const clean = String(s || '').trim();
  const part = clean.split(/[；。,，]/)[0] || clean;
  return cut(part, maxLen);
}

function isDaily(text: unknown): boolean {
  return RE_DAILY.test(String(text ?? ''));
}

function related(v: AiVendor, key: 'q' | 'w', name: string): string[] {
  const out: string[] = [];
  arrPairs(v, key).forEach((x) => {
    if (x[0] === name || (x[0] && name && (x[0].includes(name) || name.includes(x[0])))) {
      if (x[1]) out.push(x[1]);
    }
  });
  return Array.from(new Set(out));
}

function infoTokens(s: string): string[] {
  const raw = String(s || '');
  const out: string[] = raw.match(/[A-Za-z][A-Za-z0-9.+_-]*|\d+(?:\.\d+)?/g) ?? [];
  KW_INFO_TOKENS.forEach((k) => {
    if (raw.includes(k)) out.push(k);
  });
  return out;
}

export function relatedInfo(v: AiVendor, key: 'q' | 'w', match: string, desc: string): string[] {
  const exact = related(v, key, match);
  if (exact.length > 0) return exact;
  const tokens = infoTokens(`${match} ${desc}`);
  const hits: Array<{ score: number; val: string }> = [];
  arrPairs(v, key).forEach((x) => {
    const target = x.join(' ');
    const targetTokens = infoTokens(target);
    let strong = 0;
    let weak = 0;
    tokens.forEach((t) => {
      if (targetTokens.includes(t)) {
        if (/^[A-Za-z0-9]/.test(t)) strong += 1;
        else weak += 1;
      }
    });
    const score = strong * 2 + weak;
    if (strong > 0 || weak >= 2) {
      if (x[1]) hits.push({ score, val: x[1] });
    }
  });
  return Array.from(new Set(hits.sort((a, b) => b.score - a.score).map((x) => x.val)));
}

function validityText(s: unknown): string {
  const raw = String(s ?? '');
  const dates = raw.match(RE_DATE_STRICT);
  if (dates && dates.length > 0) return cut(dates.join(' / '), 36);
  const m = raw.match(RE_VALIDITY);
  if (m) return cut(m[0], 36);
  const p = raw.match(RE_PERIOD);
  return p && /重置|过期|有效|免费/.test(p[0]) ? cut(p[0], 36) : '';
}

function benefitValue(text: unknown): string {
  const s = String(text ?? '');
  const pick = s.match(RE_PICK);
  if (pick) return `${pick[1]} 选 1`;
  const coupon = s.match(RE_COUPON);
  if (coupon) return coupon[0];
  const m = s.match(RE_VALUE);
  if (m) return cut(m[0], 18);
  if (/完全免费|永久免费|免费版|免费/.test(s)) return '免费';
  return firstClause(s, 14) || '免费';
}

/**
 * Pure JSON parser for window.AI_DATA = {...}; (no eval / new Function).
 */
export function parseAiDataJs(text: string): AiDataset {
  const eqIdx = text.indexOf('=');
  if (eqIdx === -1) {
    throw new Error('AI data.js 格式异常：未找到赋值符号');
  }
  const jsonText = text
    .slice(eqIdx + 1)
    .trim()
    .replace(/;\s*$/, '');
  const parsed = JSON.parse(jsonText) as Partial<AiDataset>;
  if (!Array.isArray(parsed.vendors) || !Array.isArray(parsed.boards)) {
    throw new Error('AI data.js 缺少 vendors 或 boards 字段');
  }
  return {
    meta: parsed.meta,
    boards: parsed.boards,
    cats: Array.isArray(parsed.cats) ? parsed.cats : [],
    vendors: parsed.vendors,
  };
}

/**
 * Exact port of site.js collectBenefits() with consumed & seen deduplication.
 */
export function collectBenefits(vendors: AiVendor[]): CollectedBenefit[] {
  const out: CollectedBenefit[] = [];
  const seen = new Set<string>();

  vendors
    .filter((v) => Boolean(v.r))
    .forEach((v) => {
      const consumed = new Set<string>();
      const rows = v.p?.rows ?? [];
      const benefits = arrPairs(v, 'b');

      if (v.p?.f) {
        const row =
          rows.find(
            (r) =>
              /免费|\bfree\b/i.test(r[0] || '') ||
              /(?:^|[^0-9])0(?:\.0+)?\s*(?:元|usd|\$)/i.test(r[1] || '')
          ) ?? null;
        let matched =
          row &&
          benefits.find(
            (b) => b[0] === row[0] || (b[0] && row[0] && (b[0].includes(row[0]) || row[0].includes(b[0])))
          );
        if (!matched) matched = benefits.find((b) => b[0] && v.p!.f!.includes(b[0]));
        if (!matched) {
          matched = benefits.find(
            (b) => RE_BENEFIT_HINT.test(b[0]) && relatedInfo(v, 'q', b[0], v.p!.f!).length > 0
          );
        }
        const name = matched ? matched[0] : row ? row[0] : '常规免费额度';
        if (matched) consumed.add(`${matched[0]}|${matched[1]}`);
        const dup =
          Boolean(matched && matched[1]) &&
          (v.p.f.includes(matched![1]) ||
            v.p.f.includes(String(matched![1]).slice(0, 20)) ||
            String(matched![1]).includes(v.p.f.slice(0, 20)));
        const desc = dup ? v.p.f : v.p.f + (matched && matched[1] ? `；${matched[1]}` : '');
        const descValue = benefitValue(`${name} ${desc}`);
        out.push({
          v,
          name,
          match: name,
          desc,
          kind: 'free',
          base: true,
          daily: isDaily(`${name} ${desc} ${row ? row[2] : ''}`),
          row,
          rights: row ? row[3] || '' : dup ? '' : matched ? matched[1] : '',
          value: descValue === '免费' && row ? cut(row[1], 14) : descValue,
          deadline: validityText(desc) || validityText(row ? `${row[2] || ''} ${row[3] || ''}` : ''),
        });
        seen.add(`${v.id}|${name}|${desc}`);
      }

      benefits.forEach((b) => {
        if (consumed.has(`${b[0]}|${b[1]}`)) return;
        const desc = b[1] || '';
        const text = `${b[0]} ${desc}`;
        const kind: CollectedBenefit['kind'] =
          /学生|教育|教师|高校|\bstudent\b|\beducation\b|\bteacher\b|\buniversity\b|\bacademic\b/i.test(
            text
          )
            ? 'education'
            : /新客|新用户|注册|首月|首次|\bnew\s*user\b|\bfirst\s*month\b|\bsign\s*up\b|\bwelcome\b/i.test(
                  text
                )
              ? 'new'
              : 'free';
        const key = `${v.id}|${b[0]}|${desc}`;
        if (seen.has(key)) return;
        seen.add(key);
        const row = rows.find((r) => r[0] === b[0]) ?? null;
        const descValue = benefitValue(text);
        out.push({
          v,
          name: b[0],
          match: b[0],
          desc,
          kind,
          row,
          daily: isDaily(text),
          rights: row ? row[3] || '' : '',
          value: descValue === '免费' && row ? cut(row[1], 14) : descValue,
          deadline: validityText(desc) || validityText(row ? `${row[2] || ''} ${row[3] || ''}` : ''),
        });
      });
    });

  return out;
}

const AI_BOARD_EN_LABELS: Record<string, string> = {
  models: 'Models & Inference',
  dev_agent: 'Dev · Agent · Low-Code',
  content: 'Content Creation',
  office_assistant: 'Office & Assistant',
  industry: 'Industry Solutions',
  data_security: 'Data & Security',
  embodied_hw: 'Embodied & Hardware',
  api: 'API & Inference',
  coding: 'AI Coding',
  app_builder: 'App Builders',
  visual: 'Image & Video',
  audio: 'Audio & Voice',
  subscription_device: 'Subscriptions & Devices',
  office: 'Office Suites',
  eval_obs: 'Evals & Observability',
  infra: 'Infra & Hosting',
  vertical_pro: 'Vertical Pro',
};

function translateAiBoardLabel(key: string, label: string, lang: Lang): string {
  if (lang === 'en') {
    return AI_BOARD_EN_LABELS[key] || label || key;
  }
  return label || key;
}

export function isVendorHasFreeTier(v: AiVendor): boolean {
  if (v.p?.f && v.p.f.trim().length > 0) return true;
  const rows = v.p?.rows ?? [];
  return rows.some((r) => /免费|\bfree\b|¥0|\$0|0\s*元/i.test(r.join(' ')));
}

export function buildVendorBoardsMap(boards: AiBoard[], vendors: AiVendor[]): Map<number, string[]> {
  const map = new Map<number, string[]>();
  const boardById = new Map<number, string>();
  boards.forEach((b) => {
    (b.c || []).forEach((cid) => boardById.set(cid, b.n));
  });

  vendors.forEach((v) => map.set(v.id, []));

  vendors.forEach((v) => {
    const arr = map.get(v.id) ?? [];
    if (Array.isArray(v.board_ids) && v.board_ids.length > 0) {
      for (const bid of v.board_ids) {
        const label = boardById.get(bid);
        if (label && !arr.includes(label)) arr.push(label);
      }
      map.set(v.id, arr);
    }
  });

  boards.forEach((board) => {
    const catSet = new Set(board.c || []);
    vendors.forEach((v) => {
      if (Array.isArray(v.board_ids) && v.board_ids.length > 0) return;
      const vc = Array.isArray(v.c) ? v.c : [];
      if (vc.some((ci) => catSet.has(ci))) {
        const arr = map.get(v.id) ?? [];
        if (!arr.includes(board.n)) arr.push(board.n);
        map.set(v.id, arr);
      }
    });
  });

  return map;
}

export const KIND_LABELS: Record<Lang, Record<'free' | 'new' | 'education', string>> = {
  zh: {
    free: '免费额度',
    new: '新客福利',
    education: '教育福利',
  },
  en: {
    free: 'Free Tier',
    new: 'New User',
    education: 'Education',
  },
};

export function buildBoardChips(boards: AiBoard[], cards: RadarCard[]): FilterChip[] {
  const counts: Record<string, number> = {};
  cards.forEach((card) => {
    (card.filterKeys.boards ?? []).forEach((b) => {
      counts[b] = (counts[b] ?? 0) + 1;
    });
  });
  return boards
    .map((b) => ({
      key: b.n,
      label: b.n,
      count: counts[b.n] ?? 0,
    }))
    .filter((c) => c.count > 0);
}

export function parseIsoDeadline(text: string): { iso?: string; expired: boolean } {
  const matches = text.match(RE_DATE_STRICT);
  if (!matches || matches.length === 0) return { expired: false };
  const lastDate = matches[matches.length - 1];
  const ts = Date.parse(`${lastDate}T23:59:59+08:00`);
  if (Number.isNaN(ts)) return { iso: lastDate, expired: false };
  return { iso: `${lastDate}T23:59:59+08:00`, expired: ts < Date.now() };
}

const AI_VENDOR_KEPT_KEYS: ReadonlyArray<keyof AiVendor> = [
  'id',
  'n',
  'd',
  'u',
  'r',
  'c',
  't',
  'b',
  'a',
  'q',
  'w',
  's',
  'p',
  'no_card',
  'daily_claim',
  'has_edu_perk',
  'board_id',
  'board_ids',
];

export function slimAiVendor(v: AiVendor): AiVendor {
  const out = {} as AiVendor;
  for (const key of AI_VENDOR_KEPT_KEYS) {
    if (v[key] !== undefined) {
      (out as unknown as Record<string, unknown>)[key] = v[key];
    }
  }
  return out;
}

export function buildAiBoards(rawBoards: CatalogFacetOption[], lang: Lang): AiBoard[] {
  return rawBoards.map((b, idx) => ({
    n: translateAiBoardLabel(b.key, b.label, lang),
    c: [typeof b.id === 'number' ? b.id : idx],
  }));
}
