import { getCached, setCached } from '../lib/cache';
import { safeUrl } from '../lib/format';
import type { CardBadge, DetailBlock, FilterChip, Lang, RadarCard } from '../types/radar';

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

// Rules aligned with https://lalyvip.com/ai/rules/site-rules.js & aiglobal/rules/site-rules.js
const RE_VALUE =
  /\$?\s*[\d,.]+\s*(?:亿|万)?\s*(?:tokens?|credits?|积分|额度|点|元|美元|次|张|分钟|个月|年|天)/i;
const RE_COUPON = /满\s*[\d,]+\s*减\s*[\d,]+/;
const RE_PICK = /(\d+)\s*选\s*1/;
const RE_DATE_STRICT = /20\d{2}-\d{2}-\d{2}/g;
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

function cut(s: unknown, n: number): string {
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

function buildVendorBoardsMap(boards: AiBoard[], vendors: AiVendor[]): Map<number, string[]> {
  const map = new Map<number, string[]>();
  vendors.forEach((v) => map.set(v.id, []));

  boards.forEach((board) => {
    const catSet = new Set(board.c || []);
    vendors.forEach((v) => {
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

const KIND_LABELS: Record<Lang, Record<'free' | 'new' | 'education', string>> = {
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

function buildBoardChips(boards: AiBoard[], cards: RadarCard[]): FilterChip[] {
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

function parseIsoDeadline(text: string): { iso?: string; expired: boolean } {
  const matches = text.match(RE_DATE_STRICT);
  if (!matches || matches.length === 0) return { expired: false };
  const lastDate = matches[matches.length - 1];
  const ts = Date.parse(`${lastDate}T23:59:59+08:00`);
  if (Number.isNaN(ts)) return { iso: lastDate, expired: false };
  return { iso: `${lastDate}T23:59:59+08:00`, expired: ts < Date.now() };
}

function transformDataset(
  market: AiMarket,
  data: AiDataset,
  fetchedAt: number,
  lang: Lang
): AiGuideResult {
  const boardMap = buildVendorBoardsMap(data.boards, data.vendors);

  // 1. Benefits tab (collectBenefits)
  const rawBenefits = collectBenefits(data.vendors);
  const benefitCounts: Record<BenefitKindFilter, number> = {
    all: rawBenefits.length,
    daily: rawBenefits.filter((b) => b.daily).length,
    free: rawBenefits.filter((b) => b.kind === 'free').length,
    new: rawBenefits.filter((b) => b.kind === 'new').length,
    education: rawBenefits.filter((b) => b.kind === 'education').length,
  };

  const sourceTab = market === 'cn' ? 'ai-cn' : 'ai-global';
  const vendorBenefitSeq = new Map<number, number>();
  const benefits: RadarCard[] = rawBenefits.map((b, idx) => {
    const seq = vendorBenefitSeq.get(b.v.id) ?? 0;
    vendorBenefitSeq.set(b.v.id, seq + 1);
    const vBoards = boardMap.get(b.v.id) ?? [];
    const reqs = relatedInfo(b.v, 'q', b.match, b.desc);
    const locs = relatedInfo(b.v, 'w', b.match, b.desc);

    const badges: CardBadge[] = [{ text: KIND_LABELS[lang][b.kind], tone: 'accent' }];
    if (b.daily) badges.push({ text: lang === 'zh' ? '每日可领' : 'Daily', tone: 'blue' });
    if (b.value && b.value !== '免费') badges.push({ text: b.value, tone: 'purple' });

    const detailBlocks: DetailBlock[] = [];
    if (reqs.length > 0) {
      detailBlocks.push({ label: lang === 'zh' ? '领取要求' : 'Requirements', text: reqs.join('；') });
    }
    if (locs.length > 0) {
      detailBlocks.push({ label: lang === 'zh' ? '使用位置' : 'Where to Use', text: locs.join('；') });
    }
    if (b.rights) {
      detailBlocks.push({ label: lang === 'zh' ? '权益明细' : 'Entitlements', text: b.rights });
    }
    if (b.v.s && b.v.s.length > 0) {
      detailBlocks.push({ label: lang === 'zh' ? '限制与注意' : 'Limits & Notes', text: b.v.s.join('；') });
    }

    const title = `${b.v.n} · ${b.name}`;
    return {
      id: `ai:${market}:benefit:${b.v.id}:${idx}`,
      claimKey: `ai:${market}:b:${b.v.id}:${seq}`,
      favKey: `deal:ai:${market}:b:${b.v.id}:${seq}`,
      claimSourceTab: sourceTab,
      title,
      vendor: b.v.n,
      badges,
      summary: b.desc,
      metaLine:
        [
          b.value ? `${lang === 'zh' ? '额度：' : 'Quota: '}${b.value}` : '',
          b.deadline ? `${lang === 'zh' ? '周期/截止：' : 'Cycle/Ends: '}${b.deadline}` : '',
        ]
          .filter(Boolean)
          .join(' · ') || undefined,
      detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
      url: safeUrl(b.v.u || (b.v.d ? `https://${b.v.d}` : '')),
      score: b.v.r,
      filterKeys: {
        kind: b.kind,
        daily: b.daily,
        boards: vBoards,
      },
      searchText: [b.v.n, b.v.d, b.name, b.desc, b.value, ...reqs, ...locs, ...vBoards]
        .filter(Boolean)
        .join(' ')
        .toLowerCase(),
    };
  });

  // 2. Activities tab (vendors[].a sorted by deadline, expired at bottom)
  interface RawActivityEntry {
    card: RadarCard;
    sortTs: number;
    expired: boolean;
  }
  const activityEntries: RawActivityEntry[] = [];
  data.vendors.forEach((v) => {
    const acts = Array.isArray(v.a) ? v.a : [];
    const vBoards = boardMap.get(v.id) ?? [];
    acts.forEach((a, idx) => {
      const [actName, timing, content] = [a[0] || '', a[1] || '', a[2] || ''];
      if (!actName && !content) return;
      const { iso, expired } = parseIsoDeadline(`${timing} ${content}`);
      const reqs = relatedInfo(v, 'q', actName, content);
      const locs = relatedInfo(v, 'w', actName, content);
      const badges: CardBadge[] = [
        expired
          ? { text: lang === 'zh' ? '已过期' : 'Expired', tone: 'muted' }
          : { text: lang === 'zh' ? '进行中' : 'Active', tone: 'accent' },
      ];
      if (timing) badges.push({ text: cut(timing, 22), tone: expired ? 'muted' : 'warn' });

      const detailBlocks: DetailBlock[] = [];
      if (reqs.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '领取要求' : 'Requirements', text: reqs.join('；') });
      }
      if (locs.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '使用位置' : 'Where to Use', text: locs.join('；') });
      }
      if (v.s && v.s.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '限制与注意' : 'Limits & Notes', text: v.s.join('；') });
      }

      const sortTs = iso ? Date.parse(iso) : Number.MAX_SAFE_INTEGER - 1;
      activityEntries.push({
        expired,
        sortTs: Number.isNaN(sortTs) ? Number.MAX_SAFE_INTEGER - 1 : sortTs,
        card: {
          id: `ai:${market}:act:${v.id}:${idx}`,
          claimKey: `ai:${market}:a:${v.id}:${idx}`,
          favKey: `deal:ai:${market}:a:${v.id}:${idx}`,
          claimSourceTab: sourceTab,
          title: `${v.n} · ${actName}`,
          vendor: v.n,
          badges,
          summary: content || timing,
          metaLine: timing || undefined,
          detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
          url: safeUrl(v.u || (v.d ? `https://${v.d}` : '')),
          expiresAt: iso,
          expired,
          score: v.r,
          filterKeys: {
            boards: vBoards,
          },
          searchText: [v.n, actName, timing, content, ...vBoards].filter(Boolean).join(' ').toLowerCase(),
        },
      });
    });
  });

  activityEntries.sort((a, b) => {
    if (a.expired !== b.expired) return a.expired ? 1 : -1;
    return a.sortTs - b.sortTs;
  });
  const activities = activityEntries.map((x) => x.card);

  // 3. Pricing tab (vendors[].p.rows)
  const pricing: RadarCard[] = data.vendors
    .filter((v) => Boolean(v.p && ((v.p.rows && v.p.rows.length > 0) || v.p.f || v.p.m)))
    .map((v) => {
      const vBoards = boardMap.get(v.id) ?? [];
      const rows = v.p?.rows ?? [];
      const badges: CardBadge[] = [];
      if (v.p?.f) badges.push({ text: lang === 'zh' ? '含免费档' : 'Free Tier', tone: 'accent' });
      if (rows.length > 0) {
        badges.push({
          text: lang === 'zh' ? `${rows.length} 个档位` : `${rows.length} Tiers`,
          tone: 'blue',
        });
      }

      const detailBlocks: DetailBlock[] = [];
      if (v.p?.f) {
        detailBlocks.push({ label: lang === 'zh' ? '免费档说明' : 'Free Tier', text: v.p.f });
      }
      if (v.p?.note) {
        detailBlocks.push({ label: lang === 'zh' ? '计价备注' : 'Pricing Note', text: v.p.note });
      }
      if (v.s && v.s.length > 0) {
        detailBlocks.push({ label: lang === 'zh' ? '限制与注意' : 'Limits & Notes', text: v.s.join('；') });
      }

      return {
        id: `ai:${market}:price:${v.id}`,
        claimKey: `ai:${market}:p:${v.id}`,
        favKey: `deal:ai:${market}:p:${v.id}`,
        claimSourceTab: sourceTab,
        title: v.n,
        vendor: v.n,
        badges,
        summary: v.p?.m || v.p?.f || v.t || '',
        pricingTable:
          rows.length > 0
            ? {
                headers:
                  lang === 'zh'
                    ? ['档位', '常规价', '活动/首期', '说明']
                    : ['Plan', 'Price', 'Promo', 'Details'],
                rows: rows.map((r) => [r[0] || '—', r[1] || '—', r[2] || '—', r[3] || '—']),
              }
            : undefined,
        detailBlocks: detailBlocks.length > 0 ? detailBlocks : undefined,
        url: safeUrl(v.u || (v.d ? `https://${v.d}` : '')),
        score: v.r,
        filterKeys: {
          boards: vBoards,
        },
        searchText: [
          v.n,
          v.d,
          v.t,
          v.p?.f,
          v.p?.m,
          ...rows.flat(),
          ...vBoards,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase(),
      };
    });

  return {
    market,
    boards: data.boards,
    benefits,
    activities,
    pricing,
    benefitCounts,
    boardChips: {
      benefits: buildBoardChips(data.boards, benefits),
      activities: buildBoardChips(data.boards, activities),
      pricing: buildBoardChips(data.boards, pricing),
    },
    vendorCount: data.vendors.length,
    fetchedAt,
  };
}

export async function fetchAiGuide(
  market: AiMarket,
  opts: { forceRefresh?: boolean; lang?: Lang } = {}
): Promise<AiGuideResult> {
  const lang: Lang = opts.lang ?? 'zh';
  const defaultUrl =
    market === 'cn'
      ? 'https://lalyvip.com/ai/assets/data.js'
      : 'https://lalyvip.com/aiglobal/assets/data.js';
  const targetUrl =
    lang === 'en'
      ? market === 'cn'
        ? 'https://lalyvip.com/ai/assets/data.en.js'
        : 'https://lalyvip.com/aiglobal/assets/data.en.js'
      : defaultUrl;
  const cacheKey = `cache:v2:ai:${market}:${lang}`;

  let dataset: AiDataset | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cached = await getCached<AiDataset>(cacheKey);
    if (cached && !cached.expired) {
      dataset = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!dataset) {
    let res = await fetch(targetUrl, {
      signal: AbortSignal.timeout(15000),
      ...(opts.forceRefresh ? { cache: 'no-store' as const } : {}),
    });
    if (!res.ok && lang === 'en') {
      res = await fetch(defaultUrl, {
        signal: AbortSignal.timeout(15000),
        ...(opts.forceRefresh ? { cache: 'no-store' as const } : {}),
      });
    }
    if (!res.ok) {
      throw new Error(`${market === 'cn' ? '国内 AI' : '海外 AI'} 接口返回 ${res.status}`);
    }
    const text = await res.text();
    dataset = parseAiDataJs(text);
    fetchedAt = await setCached(cacheKey, dataset);
  }

  return transformDataset(market, dataset, fetchedAt, lang);
}
