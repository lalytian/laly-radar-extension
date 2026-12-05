import { getCached, RANKINGS_CACHE_TTL_MS, setCached } from '../lib/cache';
import { safeUrl } from '../lib/format';
import type { Lang, RadarCard } from '../types/radar';

export type RankingsCategory = 'all' | 'general' | 'coding' | 'traffic';

export interface ExternalLeaderboardItem {
  id: string;
  category: Exclude<RankingsCategory, 'all'>;
  name: string;
  nameEn: string;
  provider: string;
  tag: string;
  tagEn: string;
  summary: string;
  summaryEn: string;
  url: string;
  featured?: boolean;
}

export interface ThirdPartyModelsCard {
  key: string;
  mode: string;
  subtitle: string;
  ctaLabel: string;
  previewImageUrl?: string;
  previewLabel?: string;
  previewUpdatedAt?: string;
  updatedAt?: string;
  attribution?: string;
  note?: string;
  links: {
    trends?: string;
    models?: string;
    methodology?: string;
  };
  items: Array<{
    rank?: number;
    name?: string;
    creator?: string;
    score?: number | string;
    url?: string;
  }>;
}

interface RawModelsCard {
  key?: string;
  mode?: string;
  subtitle?: string;
  cta_label?: string;
  preview_image?: string | null;
  preview_label?: string | null;
  preview_updated_at?: string | null;
  updated_at?: string | null;
  attribution?: string | null;
  note?: string | null;
  links?: {
    trends?: string;
    models?: string;
    methodology?: string;
  };
  items?: Array<{
    rank?: number;
    name?: string;
    creator?: string;
    score?: number | string;
    url?: string;
  }>;
}

interface RawValueRankingItem {
  id?: string | number;
  rank?: number;
  name?: string;
  model_name?: string;
  title?: string;
  provider?: string;
  nav_board?: string;
  nav_group?: string;
  category?: string;
  value_cny?: number;
  v_score?: number;
  score?: number | string;
  url?: string;
  summary?: string;
  updated_at?: string;
}

interface RawRecommendations {
  ok?: boolean;
  data?: {
    items?: RawValueRankingItem[];
    cards?: {
      models?: RawModelsCard;
    };
  };
  items?: RawValueRankingItem[];
  meta?: {
    generated_date?: string;
  };
  cards?: {
    models?: RawModelsCard;
  };
}

export interface RankingsResult {
  generatedDate: string;
  modelsCard: ThirdPartyModelsCard | null;
  externalBoards: ExternalLeaderboardItem[];
  fetchedAt: number;
}

export const RANKINGS_VALUE_API = 'https://lalyvip.com/deal/api/rankings/value';
const RANKINGS_CACHE_KEY = 'cache:v2:rankings:value';

export const CURATED_THIRD_PARTY_BOARDS: ExternalLeaderboardItem[] = [
  {
    id: 'vals-vibe-code',
    category: 'coding',
    name: 'Vibe Code 编程榜',
    nameEn: 'Vibe Code Benchmark',
    provider: 'Vals AI',
    tag: 'AI 编程实战榜',
    tagEn: 'Full-Stack Coding',
    summary: 'Vals AI 独立评测的大模型真实全栈编程基准，直观对比工程落地能力（lalyvip.com 门户同款收录）。',
    summaryEn: 'Independent full-stack coding benchmark by Vals AI measuring real engineering outcomes.',
    url: 'https://www.vals.ai/benchmarks/vibe-code',
    featured: true,
  },
  {
    id: 'lmarena',
    category: 'general',
    name: 'LMArena (Chatbot Arena)',
    nameEn: 'LMArena Leaderboard',
    provider: 'LMSYS / UC Berkeley',
    tag: '人类盲测 Elo',
    tagEn: 'Blind Human Elo',
    summary: '基于百万级真实双盲对战投票的 Elo 综合排行，覆盖综合对话、代码、视觉与指令遵循。',
    summaryEn: 'Crowdsourced blind human-preference Elo leaderboard across chat, coding, and vision.',
    url: 'https://lmarena.ai/leaderboard',
  },
  {
    id: 'livebench',
    category: 'general',
    name: 'LiveBench',
    nameEn: 'LiveBench',
    provider: 'LiveBench',
    tag: '防污染客观榜',
    tagEn: 'Contamination-Free',
    summary: '每月更新新题并采用可验证自动评分，涵盖推理、编程、数学、数据分析与语言能力。',
    summaryEn: 'Monthly refreshed contamination-free objective benchmark across math, coding & reasoning.',
    url: 'https://livebench.ai/',
  },
  {
    id: 'swebench',
    category: 'coding',
    name: 'SWE-bench Leaderboard',
    nameEn: 'SWE-bench Leaderboard',
    provider: 'Princeton NLP',
    tag: 'GitHub 修 Bug 榜',
    tagEn: 'Repo Issue Solving',
    summary: '基于真实开源仓库 Issue 与单元测试的 Agent 编程修复率榜单（SWE-bench Verified）。',
    summaryEn: 'Real-world GitHub repository issue resolution rate benchmark (SWE-bench Verified).',
    url: 'https://www.swebench.com/',
  },
  {
    id: 'aider-leaderboard',
    category: 'coding',
    name: 'Aider LLM 编程榜',
    nameEn: 'Aider LLM Leaderboards',
    provider: 'Aider',
    tag: '多语言代码编辑',
    tagEn: 'Polyglot Code Edit',
    summary: '聚焦多语言代码重构、Diff 遵循度与单位费用性价比的开源实战评测。',
    summaryEn: 'Focused on polyglot code editing accuracy, diff adherence & cost efficiency.',
    url: 'https://aider.chat/docs/leaderboards/',
  },
  {
    id: 'openrouter-rankings',
    category: 'traffic',
    name: 'OpenRouter 模型用量榜',
    nameEn: 'OpenRouter Rankings',
    provider: 'OpenRouter',
    tag: '真实调用热度',
    tagEn: 'Real Token Traffic',
    summary: '基于全球开发者 API 真实 Token 消耗的周/月模型流行度与编程/角色扮演分类榜。',
    summaryEn: 'Global real-world API token consumption leaderboard by model & category.',
    url: 'https://openrouter.ai/rankings',
  },
];

export function resolvePortalAssetUrl(rel?: string | null): string | undefined {
  const raw = String(rel ?? '').trim();
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return safeUrl(raw) || undefined;
  const cleaned = raw.replace(/^\.\//, '');
  return safeUrl(`https://lalyvip.com/${cleaned}`) || undefined;
}

function normalizeModelsCard(raw?: RawModelsCard): ThirdPartyModelsCard | null {
  if (!raw) return null;
  const items = Array.isArray(raw.items) ? raw.items : [];
  return {
    key: String(raw.key || 'aa'),
    mode: String(raw.mode || 'link'),
    subtitle: String(raw.subtitle || ''),
    ctaLabel: String(raw.cta_label || '打开榜单 ↗'),
    previewImageUrl: resolvePortalAssetUrl(raw.preview_image),
    previewLabel: raw.preview_label ? String(raw.preview_label) : undefined,
    previewUpdatedAt: raw.preview_updated_at ? String(raw.preview_updated_at) : undefined,
    updatedAt: raw.updated_at ? String(raw.updated_at) : undefined,
    attribution: raw.attribution ? String(raw.attribution) : undefined,
    note: raw.note ? String(raw.note) : undefined,
    links: {
      trends: safeUrl(raw.links?.trends) || undefined,
      models: safeUrl(raw.links?.models) || undefined,
      methodology: safeUrl(raw.links?.methodology) || undefined,
    },
    items,
  };
}

function valueItemsToModelsCard(
  items: RawValueRankingItem[],
  generatedDate: string
): ThirdPartyModelsCard {
  const mappedItems = items.map((it, idx) => {
    const label = [it.model_name || it.name, it.title]
      .map((s) => String(s ?? '').trim())
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(' · ');
    const score =
      typeof it.value_cny === 'number' && it.value_cny > 0
        ? `¥${it.value_cny}`
        : it.v_score ?? it.score ?? '—';
    return {
      rank: typeof it.rank === 'number' ? it.rank : idx + 1,
      name: label || `#${idx + 1}`,
      creator: String(it.provider || it.nav_group || it.nav_board || it.category || '').trim() || undefined,
      score,
      url: safeUrl(it.url) || undefined,
    };
  });
  return {
    key: 'value',
    mode: 'table',
    subtitle: '综合价值榜 · Value Rankings',
    ctaLabel: '查看榜单 ↗',
    updatedAt: generatedDate || undefined,
    links: {
      trends: 'https://lalyvip.com/rankings/',
    },
    items: mappedItems,
  };
}

export async function fetchRankings(
  opts: { forceRefresh?: boolean; category?: string } = {}
): Promise<RankingsResult> {
  const cat = opts.category && opts.category !== 'all' ? opts.category.trim() : '';
  const cacheKey = cat ? `${RANKINGS_CACHE_KEY}:${cat}` : RANKINGS_CACHE_KEY;
  let raw: RawRecommendations | null = null;
  let fetchedAt = Date.now();

  if (!opts.forceRefresh) {
    const cached = await getCached<RawRecommendations>(cacheKey, RANKINGS_CACHE_TTL_MS);
    if (cached && !cached.expired) {
      raw = cached.data;
      fetchedAt = cached.fetchedAt;
    }
  }

  if (!raw) {
    const url = cat ? `${RANKINGS_VALUE_API}?cat=${encodeURIComponent(cat)}` : RANKINGS_VALUE_API;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      ...(opts.forceRefresh ? { cache: 'no-store' as const } : {}),
    });
    if (!res.ok) {
      throw new Error(`排行榜接口返回 ${res.status}`);
    }
    raw = (await res.json()) as RawRecommendations;
    fetchedAt = await setCached(cacheKey, raw);
  }

  const container =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw;
  const rawModels = container.cards?.models ?? raw.cards?.models;
  const rawValueItems = Array.isArray(container.items) ? container.items : [];
  const generatedDate = String(
    raw.meta?.generated_date || rawValueItems[0]?.updated_at?.slice(0, 10) || ''
  );

  const modelsCard = rawModels
    ? normalizeModelsCard(rawModels)
    : rawValueItems.length > 0
      ? valueItemsToModelsCard(rawValueItems, generatedDate)
      : null;

  return {
    generatedDate,
    modelsCard,
    externalBoards: CURATED_THIRD_PARTY_BOARDS,
    fetchedAt,
  };
}

export function rankingsToSearchCards(res: RankingsResult, lang: Lang): RadarCard[] {
  const cards: RadarCard[] = [];
  if (res.modelsCard) {
    const isValue = res.modelsCard.key === 'value';
    cards.push({
      id: `rank:ext:${res.modelsCard.key || 'aa'}`,
      title: isValue
        ? lang === 'zh'
          ? 'Laly 综合价值榜'
          : 'Laly Value Rankings'
        : lang === 'zh'
          ? 'Artificial Analysis · 智能指数'
          : 'Artificial Analysis · Intelligence Index',
      vendor: isValue ? 'Laly Portal' : 'Artificial Analysis',
      badges: [
        { text: lang === 'zh' ? '综合榜单' : 'General', tone: 'accent' },
        { text: lang === 'zh' ? (isValue ? '价值排行' : '第三方榜') : isValue ? 'Value Rank' : '3rd-Party', tone: 'muted' },
      ],
      summary: res.modelsCard.subtitle || res.modelsCard.note,
      url: res.modelsCard.links.trends || res.modelsCard.links.models,
      filterKeys: { kind: 'general' },
      searchText: `${isValue ? 'value rankings 综合价值榜' : 'artificial analysis'} ${res.modelsCard.subtitle ?? ''} ${res.modelsCard.attribution ?? ''}`.toLowerCase(),
    });
  }

  for (const b of res.externalBoards) {
    cards.push({
      id: `rank:ext:${b.id}`,
      title: lang === 'zh' ? b.name : b.nameEn,
      vendor: b.provider,
      badges: [
        { text: lang === 'zh' ? b.tag : b.tagEn, tone: b.featured ? 'accent' : 'blue' },
        { text: lang === 'zh' ? '第三方榜' : '3rd-Party', tone: 'muted' },
      ],
      summary: lang === 'zh' ? b.summary : b.summaryEn,
      url: b.url,
      filterKeys: { kind: b.category },
      searchText: `${b.name} ${b.nameEn} ${b.provider} ${b.tag} ${b.summary}`.toLowerCase(),
    });
  }
  return cards;
}
