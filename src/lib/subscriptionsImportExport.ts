import { storageGet, storageSet } from './cache';
import {
  ACCOUNT_FX_RATES_URL,
  DEFAULT_FALLBACK_FX_RATES,
  LOCAL_FX_RATES_KEY,
  LOCAL_SUBSCRIPTIONS_KEY,
  LOCAL_SUB_PAYMENTS_KEY,
  SUB_BASE_CURRENCY_KEY,
  advanceSubscriptionDate,
  formatMoney,
  isValidIsoDate,
  normalizeCurrency,
  normalizeUnit,
  sanitizeSubscriptionItem,
  unwrapData,
  type CreateSubscriptionInput,
  type FxRatesData,
  type SubscriptionCurrency,
  type SubscriptionItem,
  type SubscriptionPaymentItem,
} from './subscriptionsCalc';

const SUBSCRIPTIONS_API_BASE = 'https://lalyvip.com/account/api/subscriptions';

export async function loadPreferredBaseCurrency(): Promise<SubscriptionCurrency> {
  const raw = await storageGet<unknown>(SUB_BASE_CURRENCY_KEY);
  return normalizeCurrency(raw, 'CNY');
}

export async function savePreferredBaseCurrency(ccy: SubscriptionCurrency): Promise<void> {
  await storageSet(SUB_BASE_CURRENCY_KEY, normalizeCurrency(ccy, 'CNY'));
}

export async function loadLocalSubscriptions(): Promise<SubscriptionItem[]> {
  const raw = await storageGet<unknown>(LOCAL_SUBSCRIPTIONS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => sanitizeSubscriptionItem(x))
    .filter((x): x is SubscriptionItem => x !== null);
}

export async function saveLocalSubscriptions(items: SubscriptionItem[]): Promise<void> {
  await storageSet(LOCAL_SUBSCRIPTIONS_KEY, items.slice(0, 500));
}

export async function loadLocalSubPayments(): Promise<Record<string, SubscriptionPaymentItem[]>> {
  const raw = await storageGet<unknown>(LOCAL_SUB_PAYMENTS_KEY);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Record<string, SubscriptionPaymentItem[]>;
}

export async function fetchFxRates(): Promise<FxRatesData> {
  try {
    const res = await fetch(ACCOUNT_FX_RATES_URL, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = unwrapData<{ base?: string; rates?: Record<string, unknown>; updated_at?: string }>(
        await res.json()
      );
      const merged: Record<string, number> = { ...DEFAULT_FALLBACK_FX_RATES };
      if (data.rates && typeof data.rates === 'object') {
        for (const [k, v] of Object.entries(data.rates)) {
          const num = Number(v);
          if (Number.isFinite(num) && num > 0) {
            merged[k.toUpperCase()] = num;
          }
        }
      }
      const out: FxRatesData = {
        base: String(data.base ?? 'USD'),
        rates: merged,
        updatedAt: typeof data.updated_at === 'string' ? data.updated_at : undefined,
      };
      await storageSet(LOCAL_FX_RATES_KEY, out);
      return out;
    }
  } catch {
    // Fall back to cached/static rates below
  }
  const cached = await storageGet<FxRatesData>(LOCAL_FX_RATES_KEY);
  if (cached && cached.rates && typeof cached.rates === 'object') {
    return { ...cached, fromCache: true };
  }
  return {
    base: 'USD',
    rates: { ...DEFAULT_FALLBACK_FX_RATES },
    fromCache: true,
  };
}

export async function listSubscriptionPayments(
  subId: string,
  accessToken?: string
): Promise<{
  items: SubscriptionPaymentItem[];
  totalAmount: number;
  totalAmountCny: number;
  currency: string;
}> {
  const id = String(subId).trim();
  if (accessToken && !id.startsWith('local_')) {
    try {
      const res = await fetch(
        `${SUBSCRIPTIONS_API_BASE}/${encodeURIComponent(id)}/payments?page=1&page_size=20`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          credentials: 'include',
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        }
      );
      if (res.ok) {
        const data = unwrapData<{
          items?: unknown[];
          total_amount?: number;
          total_amount_cny?: number;
          currency?: string;
        }>(await res.json());
        const items: SubscriptionPaymentItem[] = Array.isArray(data.items)
          ? data.items
              .map((p): SubscriptionPaymentItem | null => {
                if (!p || typeof p !== 'object') return null;
                const r = p as Record<string, unknown>;
                return {
                  id: String(r.id ?? ''),
                  subscriptionId: String(r.subscription_id ?? id),
                  billingDate: String(r.billing_date ?? ''),
                  amount: Number(r.amount ?? 0) || 0,
                  currency: String(r.currency ?? 'USD'),
                  amountCny:
                    typeof r.amount_cny === 'number' && Number.isFinite(r.amount_cny)
                      ? r.amount_cny
                      : null,
                  note: String(r.note ?? ''),
                  paidAt: String(r.paid_at ?? ''),
                };
              })
              .filter((x): x is SubscriptionPaymentItem => x !== null)
          : [];
        return {
          items,
          totalAmount: Number(data.total_amount ?? 0) || 0,
          totalAmountCny: Number(data.total_amount_cny ?? 0) || 0,
          currency: String(data.currency ?? 'USD'),
        };
      }
    } catch {
      // Fallback to local records
    }
  }

  const payMap = await loadLocalSubPayments();
  const items = Array.isArray(payMap[id]) ? payMap[id] : [];
  const totalAmount = Math.round(items.reduce((s, p) => s + (p.amount || 0), 0) * 100) / 100;
  const totalAmountCny =
    Math.round(items.reduce((s, p) => s + (p.amountCny ?? 0), 0) * 100) / 100;
  return {
    items,
    totalAmount,
    totalAmountCny,
    currency: items[0]?.currency ?? 'USD',
  };
}

export function extractWallosRows(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.subscriptions)) return obj.subscriptions as unknown[];
    if (Array.isArray(obj.items)) return obj.items as unknown[];
  }
  return null;
}

export function normalizeWallosImportRow(row: unknown): CreateSubscriptionInput | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const name = String(r.name ?? r.title ?? '').trim();
  const ndRaw = String(r.next_payment ?? r.next_date ?? r.nextPayment ?? '')
    .trim()
    .slice(0, 10);
  if (!name || !isValidIsoDate(ndRaw)) return null;
  return {
    name,
    category: String(r.category ?? 'Other').trim() || 'Other',
    price: Number(r.price ?? 0) || 0,
    currency: normalizeCurrency(r.currency ?? r.currency_code, 'USD'),
    freq: Number(r.frequency ?? r.freq ?? 1) || 1,
    unit: normalizeUnit(r.cycle ?? r.unit, 'month'),
    nextDate: ndRaw,
    paymentMethod: String(r.payment_method ?? r.paymentMethod ?? 'Other').trim() || 'Other',
    notifyDaysBefore: Number(r.notify_days_before ?? 3) || 3,
    autoRenew: typeof r.auto_renew === 'boolean' ? r.auto_renew : true,
    active: typeof r.inactive === 'boolean' ? !r.inactive : true,
    url: String(r.url ?? '').trim() || undefined,
    notes: String(r.notes ?? '').trim() || undefined,
  };
}

export function buildLocalSubscriptionsIcs(items: SubscriptionItem[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Laly Radar//Subscriptions//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Laly Subscriptions',
  ];
  for (const sub of items) {
    if (!sub.active || !isValidIsoDate(sub.nextDate)) continue;
    const dt = sub.nextDate.replace(/-/g, '');
    const nextDt = advanceSubscriptionDate(sub.nextDate, 1, 'day').replace(/-/g, '');
    const safeName = sub.name.replace(/[,;\\]/g, ' ');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:sub-${sub.id}@lalyvip.com`);
    lines.push(`DTSTART;VALUE=DATE:${dt}`);
    lines.push(`DTEND;VALUE=DATE:${nextDt}`);
    lines.push(`SUMMARY:${safeName} (${formatMoney(sub.price, sub.currency)})`);
    lines.push(`DESCRIPTION:Category: ${sub.category} | Payment: ${sub.paymentMethod}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export async function exportSubscriptionsIcs(accessToken?: string): Promise<string> {
  if (accessToken) {
    try {
      const res = await fetch(`${SUBSCRIPTIONS_API_BASE}/calendar.ics`, {
        headers: {
          Accept: 'text/calendar',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return await res.text();
      }
    } catch {
      // Fallback locally
    }
  }
  const items = await loadLocalSubscriptions();
  return buildLocalSubscriptionsIcs(items);
}
