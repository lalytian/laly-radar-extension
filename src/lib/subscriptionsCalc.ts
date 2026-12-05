import { safeUrl } from './format';

export const ACCOUNT_FX_RATES_URL = 'https://lalyvip.com/account/api/fx-rates';

export const LOCAL_SUBSCRIPTIONS_KEY = 'laly_radar_subscriptions_v1';
export const LOCAL_SUB_PAYMENTS_KEY = 'laly_radar_sub_payments_v1';
export const LOCAL_FX_RATES_KEY = 'laly_radar_fx_rates_v1';
export const SUB_BASE_CURRENCY_KEY = 'laly_radar_sub_base_currency_v1';

export const SUBSCRIPTION_CURRENCIES = [
  'CNY',
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'HKD',
  'SGD',
] as const;

export type SubscriptionCurrency = (typeof SUBSCRIPTION_CURRENCIES)[number];

export const SUBSCRIPTION_UNITS = ['day', 'week', 'month', 'year'] as const;
export type SubscriptionUnit = (typeof SUBSCRIPTION_UNITS)[number];

export type SubscriptionSort = 'next_due' | 'price_desc' | 'name';

export const SUBSCRIPTION_CATEGORIES = [
  'AI 工具',
  '云服务/VPS',
  '域名/网络',
  '影音娱乐',
  '生产力软件',
  '会员/存储',
  'Other',
] as const;

export const DEFAULT_FALLBACK_FX_RATES: Record<string, number> = {
  USD: 1,
  CNY: 7.25,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 150,
  HKD: 7.78,
  SGD: 1.34,
};

export const CURRENCY_SYMBOLS: Record<SubscriptionCurrency, string> = {
  CNY: '¥',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  HKD: 'HK$',
  SGD: 'S$',
};

export interface FxRatesData {
  base: string;
  rates: Record<string, number>;
  updatedAt?: string;
  fromCache?: boolean;
}

export interface SubscriptionItem {
  id: string;
  name: string;
  category: string;
  price: number;
  currency: SubscriptionCurrency;
  freq: number;
  unit: SubscriptionUnit;
  nextDate: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD
  paymentMethod: string;
  notifyDaysBefore: number;
  channels: string[];
  autoRenew: boolean;
  active: boolean;
  paidCycles: number;
  logoUrl?: string;
  url?: string;
  notes: string;
  monthlyAmount: number | null;
  yearlyAmount: number | null;
  baseCurrency: SubscriptionCurrency;
  createdAt?: string;
  updatedAt?: string;
  localOnly?: boolean;
}

export interface SubscriptionKpis {
  baseCurrency: SubscriptionCurrency;
  monthlyTotal: number;
  yearlyTotal: number;
  activeCount: number;
  autoRenewCount: number;
  due7dCount: number;
  due7dTotal: number;
}

export interface SubscriptionPaymentItem {
  id: string;
  subscriptionId: string;
  billingDate: string;
  amount: number;
  currency: string;
  amountCny: number | null;
  note: string;
  paidAt: string;
}

export interface SubscriptionsListResult {
  items: SubscriptionItem[];
  total: number;
  kpis: SubscriptionKpis;
  baseCurrency: SubscriptionCurrency;
  fxWarnings: string[];
  syncedCloud: boolean;
  error?: string;
}

export interface CreateSubscriptionInput {
  name: string;
  category?: string;
  price: number;
  currency: SubscriptionCurrency;
  freq: number;
  unit: SubscriptionUnit;
  nextDate: string;
  startDate?: string;
  paymentMethod?: string;
  notifyDaysBefore?: number;
  channels?: string[];
  autoRenew?: boolean;
  active?: boolean;
  paidCycles?: number;
  url?: string;
  notes?: string;
}

export interface UpdateSubscriptionPatch {
  name?: string;
  category?: string;
  price?: number;
  currency?: SubscriptionCurrency;
  freq?: number;
  unit?: SubscriptionUnit;
  nextDate?: string;
  startDate?: string;
  paymentMethod?: string;
  notifyDaysBefore?: number;
  channels?: string[];
  autoRenew?: boolean;
  active?: boolean;
  paidCycles?: number;
  url?: string;
  notes?: string;
}

const VALID_CCY_SET = new Set<string>(SUBSCRIPTION_CURRENCIES);
const VALID_UNIT_SET = new Set<string>(SUBSCRIPTION_UNITS);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function unwrapData<T extends object>(raw: unknown): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {} as T;
  const obj = raw as Record<string, unknown>;
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    return obj.data as T;
  }
  return obj as T;
}

export function normalizeCurrency(
  raw: unknown,
  fallback: SubscriptionCurrency = 'USD'
): SubscriptionCurrency {
  const c = String(raw ?? '').trim().toUpperCase();
  return VALID_CCY_SET.has(c) ? (c as SubscriptionCurrency) : fallback;
}

export function normalizeUnit(
  raw: unknown,
  fallback: SubscriptionUnit = 'month'
): SubscriptionUnit {
  const u = String(raw ?? '').trim().toLowerCase();
  if (u === 'daily' || u === 'days') return 'day';
  if (u === 'weekly' || u === 'weeks') return 'week';
  if (u === 'monthly' || u === 'months') return 'month';
  if (u === 'yearly' || u === 'years' || u === 'annual') return 'year';
  return VALID_UNIT_SET.has(u) ? (u as SubscriptionUnit) : fallback;
}

export function isValidIsoDate(raw: string): boolean {
  if (!ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function localTodayIso(now: Date = new Date()): string {
  const cstOffsetMs = 8 * 60 * 60 * 1000;
  const cst = new Date(now.getTime() + cstOffsetMs);
  return cst.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) return 0;
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function subtractDaysIso(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - Math.max(0, Math.floor(days))));
  return dt.toISOString().slice(0, 10);
}

export function advanceSubscriptionDate(
  isoDate: string,
  freq: number,
  unit: SubscriptionUnit
): string {
  if (!isValidIsoDate(isoDate)) return localTodayIso();
  const safeFreq = Math.max(1, Math.floor(freq));
  const [y, m, d] = isoDate.split('-').map(Number);
  if (unit === 'day') {
    const dt = new Date(Date.UTC(y, m - 1, d + safeFreq));
    return dt.toISOString().slice(0, 10);
  }
  if (unit === 'week') {
    const dt = new Date(Date.UTC(y, m - 1, d + safeFreq * 7));
    return dt.toISOString().slice(0, 10);
  }
  const addMonths = unit === 'year' ? safeFreq * 12 : safeFreq;
  const zeroMonth = (m - 1) + addMonths;
  const nextYear = y + Math.floor(zeroMonth / 12);
  const nextMonthIndex = ((zeroMonth % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(nextYear, nextMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfTargetMonth);
  return new Date(Date.UTC(nextYear, nextMonthIndex, clampedDay)).toISOString().slice(0, 10);
}

export function computeMonthlyYearly(
  price: number,
  freq: number,
  unit: SubscriptionUnit
): { monthly: number; yearly: number } {
  const safePrice = Number.isFinite(price) && price >= 0 ? price : 0;
  const safeFreq = Math.max(1, Math.floor(freq));
  if (unit === 'day') {
    return {
      monthly: (safePrice * 30.4375) / safeFreq,
      yearly: (safePrice * 365.25) / safeFreq,
    };
  }
  if (unit === 'week') {
    return {
      monthly: (safePrice * 4.3482) / safeFreq,
      yearly: (safePrice * 52.1775) / safeFreq,
    };
  }
  if (unit === 'year') {
    return {
      monthly: safePrice / (safeFreq * 12),
      yearly: safePrice / safeFreq,
    };
  }
  return {
    monthly: safePrice / safeFreq,
    yearly: (safePrice * 12) / safeFreq,
  };
}

export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>
): number | null {
  if (!Number.isFinite(amount)) return null;
  const src = from.trim().toUpperCase();
  const dst = to.trim().toUpperCase();
  if (src === dst) return amount;
  const rFrom = src === 'USD' ? 1 : (rates[src] ?? DEFAULT_FALLBACK_FX_RATES[src]);
  const rTo = dst === 'USD' ? 1 : (rates[dst] ?? DEFAULT_FALLBACK_FX_RATES[dst]);
  if (!rFrom || !rTo || !Number.isFinite(rFrom) || !Number.isFinite(rTo) || rFrom <= 0 || rTo <= 0) {
    return null;
  }
  const usd = amount / rFrom;
  return usd * rTo;
}

export function formatMoney(
  amount: number | null | undefined,
  currency: SubscriptionCurrency
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '--';
  const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const digits = currency === 'JPY' ? 0 : amount >= 100 ? 1 : 2;
  return `${sym}${amount.toFixed(digits)}`;
}

export function sanitizeSubscriptionItem(
  raw: unknown,
  fallbackBase: SubscriptionCurrency = 'CNY'
): SubscriptionItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id ?? '').trim();
  const name = String(r.name ?? '').trim();
  if (!id || !name) return null;

  const priceNum = Number(r.price ?? 0);
  const price = Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0;
  const currency = normalizeCurrency(r.currency, 'USD');
  const freqRaw = Number(r.freq ?? r.cycle_interval ?? 1);
  const freq = Number.isFinite(freqRaw) && freqRaw >= 1 ? Math.floor(freqRaw) : 1;
  const unit = normalizeUnit(r.unit ?? r.cycle_unit ?? r.cycle, 'month');
  const nextDateRaw = String(r.next_billing_date ?? r.nextDate ?? r.next_date ?? '').trim();
  const nextDate = isValidIsoDate(nextDateRaw) ? nextDateRaw : localTodayIso();
  const startDateRaw = String(r.start_date ?? r.startDate ?? '').trim();
  const startDate = isValidIsoDate(startDateRaw) ? startDateRaw : undefined;
  const baseCurrency = normalizeCurrency(r.baseCurrency ?? r.base_currency, fallbackBase);

  const rawMonthly = r.monthlyAmount ?? r.monthly_amount;
  const rawYearly = r.yearlyAmount ?? r.yearly_amount;
  const monthlyAmount =
    typeof rawMonthly === 'number' && Number.isFinite(rawMonthly) ? rawMonthly : null;
  const yearlyAmount =
    typeof rawYearly === 'number' && Number.isFinite(rawYearly) ? rawYearly : null;

  const notifyRaw = Number(r.notifyDaysBefore ?? r.notify_days_before ?? 3);
  const paidRaw = Number(r.paidCycles ?? r.paid_cycles ?? 0);

  return {
    id,
    name,
    category: String(r.category ?? 'Other').trim() || 'Other',
    price,
    currency,
    freq,
    unit,
    nextDate,
    ...(startDate ? { startDate } : {}),
    paymentMethod: String(r.paymentMethod ?? r.payment_method ?? 'Other').trim() || 'Other',
    notifyDaysBefore:
      Number.isFinite(notifyRaw) && notifyRaw >= 0 ? Math.min(365, Math.floor(notifyRaw)) : 3,
    channels: Array.isArray(r.channels)
      ? r.channels.map((x) => String(x).trim()).filter(Boolean)
      : ['web', 'extension'],
    autoRenew:
      typeof (r.autoRenew ?? r.auto_renew) === 'boolean'
        ? Boolean(r.autoRenew ?? r.auto_renew)
        : true,
    active: typeof r.active === 'boolean' ? r.active : true,
    paidCycles: Number.isFinite(paidRaw) && paidRaw >= 0 ? Math.floor(paidRaw) : 0,
    logoUrl: safeUrl(String(r.logoUrl ?? r.logo_url ?? '')) || undefined,
    url: safeUrl(String(r.url ?? '')) || undefined,
    notes: String(r.note ?? r.notes ?? '').trim(),
    monthlyAmount,
    yearlyAmount,
    baseCurrency,
    createdAt:
      typeof (r.createdAt ?? r.created_at) === 'string'
        ? String(r.createdAt ?? r.created_at)
        : undefined,
    updatedAt:
      typeof (r.updatedAt ?? r.updated_at) === 'string'
        ? String(r.updatedAt ?? r.updated_at)
        : undefined,
    localOnly: Boolean(r.localOnly),
  };
}

export function computeLocalKpis(
  items: SubscriptionItem[],
  baseCurrency: SubscriptionCurrency,
  rates: Record<string, number>,
  todayIso: string = localTodayIso()
): { enriched: SubscriptionItem[]; kpis: SubscriptionKpis } {
  let monthlyTotal = 0;
  let yearlyTotal = 0;
  let activeCount = 0;
  let autoRenewCount = 0;
  let due7dCount = 0;
  let due7dTotal = 0;

  const enriched = items.map((item) => {
    const { monthly, yearly } = computeMonthlyYearly(item.price, item.freq, item.unit);
    const mBase = convertCurrency(monthly, item.currency, baseCurrency, rates);
    const yBase = convertCurrency(yearly, item.currency, baseCurrency, rates);
    const pBase = convertCurrency(item.price, item.currency, baseCurrency, rates);

    if (item.active) {
      activeCount += 1;
      if (item.autoRenew) autoRenewCount += 1;
      if (mBase !== null && yBase !== null) {
        monthlyTotal += mBase;
        yearlyTotal += yBase;
      }
      const delta = diffDaysIso(todayIso, item.nextDate);
      if (delta >= 0 && delta <= 7) {
        due7dCount += 1;
        if (pBase !== null) due7dTotal += pBase;
      }
    }

    return {
      ...item,
      baseCurrency,
      monthlyAmount: mBase !== null ? Math.round(mBase * 100) / 100 : null,
      yearlyAmount: yBase !== null ? Math.round(yBase * 100) / 100 : null,
    };
  });

  return {
    enriched,
    kpis: {
      baseCurrency,
      monthlyTotal: Math.round(monthlyTotal * 100) / 100,
      yearlyTotal: Math.round(yearlyTotal * 100) / 100,
      activeCount,
      autoRenewCount,
      due7dCount,
      due7dTotal: Math.round(due7dTotal * 100) / 100,
    },
  };
}

export function applyLocalListFilters(
  items: SubscriptionItem[],
  opts: { cat?: string; sort?: SubscriptionSort; day?: string | null; q?: string }
): SubscriptionItem[] {
  const catNorm = (opts.cat ?? 'all').trim().toLowerCase();
  const qNorm = (opts.q ?? '').trim().toLowerCase();
  const day = opts.day?.trim() || '';

  const filtered = items.filter((sub) => {
    if (catNorm && catNorm !== 'all' && sub.category.trim().toLowerCase() !== catNorm) {
      return false;
    }
    if (day && sub.nextDate !== day) {
      const alertDay = subtractDaysIso(sub.nextDate, sub.notifyDaysBefore);
      if (alertDay !== day) return false;
    }
    if (qNorm) {
      const hay = `${sub.name} ${sub.category} ${sub.paymentMethod} ${sub.notes}`.toLowerCase();
      if (!hay.includes(qNorm)) return false;
    }
    return true;
  });

  const sortKey = opts.sort ?? 'next_due';
  filtered.sort((a, b) => {
    if (sortKey === 'price_desc') {
      const ma = a.monthlyAmount ?? a.price;
      const mb = b.monthlyAmount ?? b.price;
      return mb - ma || a.name.localeCompare(b.name);
    }
    if (sortKey === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (a.active !== b.active) return a.active ? -1 : 1;
    return a.nextDate.localeCompare(b.nextDate) || a.name.localeCompare(b.name);
  });

  return filtered;
}

function toCanonicalCycle(unit: SubscriptionUnit): string {
  switch (unit) {
    case 'day':
      return 'daily';
    case 'week':
      return 'weekly';
    case 'year':
      return 'yearly';
    default:
      return 'monthly';
  }
}

export function buildBackendPayload(
  input: Partial<UpdateSubscriptionPatch>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input.name !== undefined) out.name = input.name.trim();
  if (input.category !== undefined) out.category = input.category.trim() || 'Other';
  if (input.price !== undefined) out.price = Math.max(0, Number(input.price) || 0);
  if (input.currency !== undefined) out.currency = normalizeCurrency(input.currency, 'USD');
  if (input.freq !== undefined) {
    const cleanFreq = Math.max(1, Math.floor(Number(input.freq) || 1));
    out.cycle_interval = cleanFreq;
    out.freq = cleanFreq;
  }
  if (input.unit !== undefined) {
    const cleanUnit = normalizeUnit(input.unit, 'month');
    out.cycle = toCanonicalCycle(cleanUnit);
    out.unit = cleanUnit;
  }
  if (input.nextDate !== undefined) {
    const d = input.nextDate.trim();
    out.next_billing_date = d;
    out.next_date = d;
  }
  if (input.startDate !== undefined && isValidIsoDate(input.startDate.trim())) {
    out.start_date = input.startDate.trim();
  }
  if (input.paymentMethod !== undefined) out.payment_method = input.paymentMethod.trim() || 'Other';
  if (input.notifyDaysBefore !== undefined) {
    out.notify_days_before = Math.max(0, Math.min(365, Math.floor(Number(input.notifyDaysBefore) || 0)));
  }
  if (input.channels !== undefined) out.channels = input.channels;
  if (input.autoRenew !== undefined) out.auto_renew = Boolean(input.autoRenew);
  if (input.active !== undefined) out.active = Boolean(input.active);
  if (input.paidCycles !== undefined) {
    out.paid_cycles = Math.max(0, Math.floor(Number(input.paidCycles) || 0));
  }
  if (input.url !== undefined) out.url = safeUrl(input.url) || '';
  if (input.notes !== undefined) {
    out.note = input.notes.trim();
    out.notes = input.notes.trim();
  }
  return out;
}
