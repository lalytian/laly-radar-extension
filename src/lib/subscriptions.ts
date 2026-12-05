import { storageSet } from './cache';
import { safeUrl } from './format';
import {
  LOCAL_SUB_PAYMENTS_KEY,
  advanceSubscriptionDate,
  applyLocalListFilters,
  buildBackendPayload,
  computeLocalKpis,
  convertCurrency,
  isValidIsoDate,
  normalizeCurrency,
  normalizeUnit,
  sanitizeSubscriptionItem,
  unwrapData,
  type CreateSubscriptionInput,
  type SubscriptionCurrency,
  type SubscriptionItem,
  type SubscriptionKpis,
  type SubscriptionPaymentItem,
  type SubscriptionSort,
  type SubscriptionsListResult,
  type UpdateSubscriptionPatch,
} from './subscriptionsCalc';
import {
  extractWallosRows,
  fetchFxRates,
  loadLocalSubPayments,
  loadLocalSubscriptions,
  loadPreferredBaseCurrency,
  normalizeWallosImportRow,
  saveLocalSubscriptions,
} from './subscriptionsImportExport';

export const ACCOUNT_SUBSCRIPTIONS_BASE = 'https://lalyvip.com/account/api/subscriptions';

export * from './subscriptionsCalc';
export {
  buildLocalSubscriptionsIcs,
  exportSubscriptionsIcs,
  fetchFxRates,
  listSubscriptionPayments,
  loadLocalSubPayments,
  loadLocalSubscriptions,
  loadPreferredBaseCurrency,
  saveLocalSubscriptions,
  savePreferredBaseCurrency,
} from './subscriptionsImportExport';

export async function listSubscriptions(
  opts: {
    cat?: string;
    sort?: SubscriptionSort;
    day?: string | null;
    q?: string;
    baseCurrency?: SubscriptionCurrency;
  } = {},
  accessToken?: string
): Promise<SubscriptionsListResult> {
  const baseCurrency = opts.baseCurrency ?? (await loadPreferredBaseCurrency());
  if (accessToken) {
    try {
      const params = new URLSearchParams();
      if (opts.cat && opts.cat !== 'all') params.set('cat', opts.cat);
      if (opts.sort) params.set('sort', opts.sort);
      if (opts.day) params.set('day', opts.day);
      if (opts.q?.trim()) params.set('q', opts.q.trim());
      params.set('base_currency', baseCurrency);
      params.set('page', '1');
      params.set('page_size', '100');

      const res = await fetch(`${ACCOUNT_SUBSCRIPTIONS_BASE}?${params.toString()}`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = unwrapData<{
          items?: unknown[];
          total?: number;
          base_currency?: string;
          kpis?: Record<string, unknown>;
          fx_warnings?: unknown[];
        }>(await res.json());
        const items = Array.isArray(data.items)
          ? data.items
              .map((row) => sanitizeSubscriptionItem(row, baseCurrency))
              .filter((x): x is SubscriptionItem => x !== null)
          : [];
        const k = data.kpis ?? {};
        const kpis: SubscriptionKpis = {
          baseCurrency: normalizeCurrency(k.base_currency ?? data.base_currency, baseCurrency),
          monthlyTotal: Number(k.monthly_total ?? 0) || 0,
          yearlyTotal: Number(k.yearly_total ?? 0) || 0,
          activeCount: Number(k.active_count ?? 0) || 0,
          autoRenewCount: Number(k.auto_renew_count ?? 0) || 0,
          due7dCount: Number(k.due_7d_count ?? 0) || 0,
          due7dTotal: Number(k.due_7d_total ?? 0) || 0,
        };
        if (!opts.cat && !opts.day && !opts.q?.trim()) {
          await saveLocalSubscriptions(items);
        }
        return {
          items,
          total: typeof data.total === 'number' ? data.total : items.length,
          kpis,
          baseCurrency,
          fxWarnings: Array.isArray(data.fx_warnings) ? data.fx_warnings.map(String) : [],
          syncedCloud: true,
        };
      }
    } catch {
      // Fall back to local cache
    }
  }

  const [localItems, fx] = await Promise.all([loadLocalSubscriptions(), fetchFxRates()]);
  const { enriched, kpis } = computeLocalKpis(localItems, baseCurrency, fx.rates);
  const filtered = applyLocalListFilters(enriched, opts);
  return {
    items: filtered,
    total: filtered.length,
    kpis,
    baseCurrency,
    fxWarnings: [],
    syncedCloud: false,
  };
}

export async function createSubscription(
  input: CreateSubscriptionInput,
  accessToken?: string
): Promise<{ ok: boolean; item?: SubscriptionItem; error?: string; syncedCloud: boolean }> {
  const name = input.name.trim();
  const nextDate = input.nextDate.trim();
  if (!name) return { ok: false, error: '请输入订阅名称', syncedCloud: false };
  if (!isValidIsoDate(nextDate)) {
    return { ok: false, error: '到期日期格式需为 YYYY-MM-DD', syncedCloud: false };
  }
  if (!Number.isFinite(input.price) || input.price < 0) {
    return { ok: false, error: '金额必须为非负数', syncedCloud: false };
  }

  if (accessToken) {
    try {
      const res = await fetch(ACCOUNT_SUBSCRIPTIONS_BASE, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        body: JSON.stringify(buildBackendPayload(input)),
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 409) {
        return { ok: false, error: '同名称与同到期日的订阅已存在', syncedCloud: true };
      }
      if (res.ok) {
        const rec = sanitizeSubscriptionItem(unwrapData(await res.json()));
        if (rec) {
          const cur = await loadLocalSubscriptions();
          await saveLocalSubscriptions([rec, ...cur.filter((x) => x.id !== rec.id)]);
          return { ok: true, item: rec, syncedCloud: true };
        }
      }
      if (res.status >= 400 && res.status < 500) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return {
          ok: false,
          error: errJson.error?.message || `HTTP ${res.status}`,
          syncedCloud: true,
        };
      }
    } catch {
      // Fall through to local-only save when network fails
    }
  }

  const cur = await loadLocalSubscriptions();
  const normName = name.toLowerCase();
  if (cur.some((x) => x.name.trim().toLowerCase() === normName && x.nextDate === nextDate)) {
    return { ok: false, error: '同名称与同到期日的订阅已存在', syncedCloud: false };
  }
  const nowIso = new Date().toISOString();
  const created: SubscriptionItem = {
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    category: input.category?.trim() || 'Other',
    price: Math.max(0, Number(input.price) || 0),
    currency: normalizeCurrency(input.currency, 'USD'),
    freq: Math.max(1, Math.floor(Number(input.freq) || 1)),
    unit: normalizeUnit(input.unit, 'month'),
    nextDate,
    paymentMethod: input.paymentMethod?.trim() || 'Other',
    notifyDaysBefore:
      typeof input.notifyDaysBefore === 'number'
        ? Math.max(0, Math.min(365, Math.floor(input.notifyDaysBefore)))
        : 3,
    channels: input.channels?.length ? input.channels : ['web', 'extension'],
    autoRenew: input.autoRenew ?? true,
    active: input.active ?? true,
    paidCycles: 0,
    url: safeUrl(input.url ?? '') || undefined,
    notes: (input.notes ?? '').trim(),
    monthlyAmount: null,
    yearlyAmount: null,
    baseCurrency: await loadPreferredBaseCurrency(),
    createdAt: nowIso,
    updatedAt: nowIso,
    localOnly: true,
  };
  await saveLocalSubscriptions([created, ...cur]);
  return { ok: true, item: created, syncedCloud: false };
}

export async function updateSubscription(
  subId: string,
  patch: UpdateSubscriptionPatch,
  accessToken?: string
): Promise<{ ok: boolean; item?: SubscriptionItem; error?: string; syncedCloud: boolean }> {
  const id = String(subId).trim();
  if (!id) return { ok: false, error: 'Invalid ID', syncedCloud: false };

  if (accessToken && !id.startsWith('local_')) {
    try {
      const res = await fetch(`${ACCOUNT_SUBSCRIPTIONS_BASE}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        body: JSON.stringify(buildBackendPayload(patch)),
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 409) {
        return { ok: false, error: '同名称与同到期日的订阅已存在', syncedCloud: true };
      }
      if (res.ok) {
        const unwrapped = unwrapData<Record<string, unknown>>(await res.json());
        const candidate =
          unwrapped.item && typeof unwrapped.item === 'object' ? unwrapped.item : unwrapped;
        const rec = sanitizeSubscriptionItem(candidate);
        if (rec) {
          const cur = await loadLocalSubscriptions();
          await saveLocalSubscriptions(cur.map((x) => (x.id === id ? rec : x)));
          return { ok: true, item: rec, syncedCloud: true };
        }
      }
    } catch {
      // Fallback locally
    }
  }

  const cur = await loadLocalSubscriptions();
  const idx = cur.findIndex((x) => x.id === id);
  if (idx < 0) return { ok: false, error: '订阅不存在', syncedCloud: false };
  const prev = cur[idx];
  const updated: SubscriptionItem = {
    ...prev,
    ...(patch.name !== undefined ? { name: patch.name.trim() || prev.name } : {}),
    ...(patch.category !== undefined ? { category: patch.category.trim() || 'Other' } : {}),
    ...(patch.price !== undefined ? { price: Math.max(0, Number(patch.price) || 0) } : {}),
    ...(patch.currency !== undefined
      ? { currency: normalizeCurrency(patch.currency, prev.currency) }
      : {}),
    ...(patch.freq !== undefined
      ? { freq: Math.max(1, Math.floor(Number(patch.freq) || 1)) }
      : {}),
    ...(patch.unit !== undefined ? { unit: normalizeUnit(patch.unit, prev.unit) } : {}),
    ...(patch.nextDate !== undefined && isValidIsoDate(patch.nextDate)
      ? { nextDate: patch.nextDate }
      : {}),
    ...(patch.paymentMethod !== undefined
      ? { paymentMethod: patch.paymentMethod.trim() || 'Other' }
      : {}),
    ...(patch.notifyDaysBefore !== undefined
      ? { notifyDaysBefore: Math.max(0, Math.min(365, Math.floor(patch.notifyDaysBefore))) }
      : {}),
    ...(patch.autoRenew !== undefined ? { autoRenew: Boolean(patch.autoRenew) } : {}),
    ...(patch.active !== undefined ? { active: Boolean(patch.active) } : {}),
    ...(patch.url !== undefined ? { url: safeUrl(patch.url) || undefined } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes.trim() } : {}),
    updatedAt: new Date().toISOString(),
  };
  const nextList = [...cur];
  nextList[idx] = updated;
  await saveLocalSubscriptions(nextList);
  return { ok: true, item: updated, syncedCloud: false };
}

export async function deleteSubscription(
  subId: string,
  accessToken?: string
): Promise<{ ok: boolean; syncedCloud: boolean }> {
  const id = String(subId).trim();
  const cur = await loadLocalSubscriptions();
  await saveLocalSubscriptions(cur.filter((x) => x.id !== id));

  if (accessToken && !id.startsWith('local_')) {
    try {
      const res = await fetch(`${ACCOUNT_SUBSCRIPTIONS_BASE}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        signal: AbortSignal.timeout(8000),
      });
      return { ok: true, syncedCloud: res.ok };
    } catch {
      return { ok: true, syncedCloud: false };
    }
  }
  return { ok: true, syncedCloud: false };
}

export async function rollSubscription(
  subId: string,
  note = '',
  accessToken?: string
): Promise<{ ok: boolean; item?: SubscriptionItem; error?: string; syncedCloud: boolean }> {
  const id = String(subId).trim();
  if (accessToken && !id.startsWith('local_')) {
    try {
      const res = await fetch(`${ACCOUNT_SUBSCRIPTIONS_BASE}/${encodeURIComponent(id)}/roll`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        body: JSON.stringify({ note: note.trim().slice(0, 500) }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const rec = sanitizeSubscriptionItem(unwrapData(await res.json()));
        if (rec) {
          const cur = await loadLocalSubscriptions();
          await saveLocalSubscriptions(cur.map((x) => (x.id === id ? rec : x)));
          return { ok: true, item: rec, syncedCloud: true };
        }
      }
      if (res.status === 409) {
        return { ok: false, error: '推进后的到期日与已有订阅冲突', syncedCloud: true };
      }
    } catch {
      // Fallback locally
    }
  }

  const cur = await loadLocalSubscriptions();
  const idx = cur.findIndex((x) => x.id === id);
  if (idx < 0) return { ok: false, error: '订阅不存在', syncedCloud: false };
  const target = cur[idx];
  const nextDate = advanceSubscriptionDate(target.nextDate, target.freq, target.unit);
  const normName = target.name.trim().toLowerCase();
  if (
    cur.some((x) => x.id !== id && x.name.trim().toLowerCase() === normName && x.nextDate === nextDate)
  ) {
    return { ok: false, error: '推进后的到期日与已有订阅冲突', syncedCloud: false };
  }

  const fx = await fetchFxRates();
  const cnyAmount = convertCurrency(target.price, target.currency, 'CNY', fx.rates);
  const nowIso = new Date().toISOString();

  const payMap = await loadLocalSubPayments();
  const prevPays = Array.isArray(payMap[id]) ? payMap[id] : [];
  const payRec: SubscriptionPaymentItem = {
    id: `pay_${Date.now()}`,
    subscriptionId: id,
    billingDate: target.nextDate,
    amount: target.price,
    currency: target.currency,
    amountCny: cnyAmount !== null ? Math.round(cnyAmount * 100) / 100 : null,
    note: note.trim(),
    paidAt: nowIso,
  };
  await storageSet(LOCAL_SUB_PAYMENTS_KEY, {
    ...payMap,
    [id]: [payRec, ...prevPays].slice(0, 100),
  });

  const updated: SubscriptionItem = {
    ...target,
    nextDate,
    paidCycles: target.paidCycles + 1,
    updatedAt: nowIso,
  };
  const nextList = [...cur];
  nextList[idx] = updated;
  await saveLocalSubscriptions(nextList);
  return { ok: true, item: updated, syncedCloud: false };
}

export async function importWallosJson(
  rawJsonText: string,
  accessToken?: string
): Promise<{ ok: boolean; imported: number; skipped: number; error?: string; syncedCloud: boolean }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return {
      ok: false,
      imported: 0,
      skipped: 0,
      error: 'JSON 格式无效，请检查导入内容',
      syncedCloud: false,
    };
  }

  if (accessToken) {
    try {
      const payload = Array.isArray(parsed) ? { subscriptions: parsed } : parsed;
      const res = await fetch(`${ACCOUNT_SUBSCRIPTIONS_BASE}/import-wallos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        credentials: 'include',
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const data = unwrapData<{ imported?: number; skipped?: number }>(await res.json());
        return {
          ok: true,
          imported: Number(data.imported ?? 0) || 0,
          skipped: Number(data.skipped ?? 0) || 0,
          syncedCloud: true,
        };
      }
      if (res.status >= 400 && res.status < 500) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return {
          ok: false,
          imported: 0,
          skipped: 0,
          error: errJson.error?.message || `HTTP ${res.status}`,
          syncedCloud: true,
        };
      }
    } catch {
      // Fallback locally
    }
  }

  const rowsRaw = extractWallosRows(parsed);
  if (!rowsRaw) {
    return {
      ok: false,
      imported: 0,
      skipped: 0,
      error: '需为数组或包含 subscriptions 字段的 Wallos JSON',
      syncedCloud: false,
    };
  }

  let imported = 0;
  let skipped = 0;
  for (const row of rowsRaw.slice(0, 200)) {
    const input = normalizeWallosImportRow(row);
    if (!input) {
      skipped += 1;
      continue;
    }
    const res = await createSubscription(input);
    if (res.ok) imported += 1;
    else skipped += 1;
  }

  return { ok: true, imported, skipped, syncedCloud: false };
}
