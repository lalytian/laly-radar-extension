import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_FX_RATES_URL,
  ACCOUNT_SUBSCRIPTIONS_BASE,
  advanceSubscriptionDate,
  buildLocalSubscriptionsIcs,
  computeLocalKpis,
  computeMonthlyYearly,
  convertCurrency,
  createSubscription,
  deleteSubscription,
  fetchFxRates,
  importWallosJson,
  listSubscriptionPayments,
  listSubscriptions,
  LOCAL_FX_RATES_KEY,
  LOCAL_SUB_PAYMENTS_KEY,
  LOCAL_SUBSCRIPTIONS_KEY,
  rollSubscription,
  updateSubscription,
} from '../src/lib/subscriptions';
import { storageRemove } from '../src/lib/cache';

describe('Subscriptions & Billing module (Unit 17)', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await Promise.all(
      [LOCAL_SUBSCRIPTIONS_KEY, LOCAL_SUB_PAYMENTS_KEY, LOCAL_FX_RATES_KEY].map((k) =>
        storageRemove(k)
      )
    );
  });

  it('computes FX conversion, cycle amounts, month-end date clamping & ICS export accurately', () => {
    const rates = { USD: 1, CNY: 7.2, EUR: 0.9, JPY: 144 };
    expect(convertCurrency(10, 'USD', 'CNY', rates)).toBeCloseTo(72, 4);
    expect(convertCurrency(1440, 'JPY', 'USD', rates)).toBeCloseTo(10, 4);
    expect(convertCurrency(9, 'EUR', 'CNY', rates)).toBeCloseTo(72, 4);

    const monthAmt = computeMonthlyYearly(120, 1, 'year');
    expect(monthAmt.monthly).toBeCloseTo(10, 4);
    expect(monthAmt.yearly).toBeCloseTo(120, 4);

    expect(advanceSubscriptionDate('2026-01-31', 1, 'month')).toBe('2026-02-28');
    expect(advanceSubscriptionDate('2024-01-31', 1, 'month')).toBe('2024-02-29');
    expect(advanceSubscriptionDate('2026-12-03', 1, 'year')).toBe('2027-12-03');
    expect(advanceSubscriptionDate('2026-12-03', 2, 'week')).toBe('2026-12-17');

    const { enriched, kpis } = computeLocalKpis(
      [
        {
          id: 's1',
          name: 'Claude Pro',
          category: 'AI 工具',
          price: 20,
          currency: 'USD',
          freq: 1,
          unit: 'month',
          nextDate: '2026-12-05',
          paymentMethod: 'Visa',
          notifyDaysBefore: 3,
          channels: ['web', 'extension'],
          autoRenew: true,
          active: true,
          paidCycles: 0,
          notes: '',
          monthlyAmount: null,
          yearlyAmount: null,
          baseCurrency: 'CNY',
        },
        {
          id: 's2',
          name: 'Paused Box',
          category: '云服务/VPS',
          price: 100,
          currency: 'CNY',
          freq: 1,
          unit: 'month',
          nextDate: '2026-12-04',
          paymentMethod: 'Alipay',
          notifyDaysBefore: 2,
          channels: ['web'],
          autoRenew: false,
          active: false,
          paidCycles: 0,
          notes: '',
          monthlyAmount: null,
          yearlyAmount: null,
          baseCurrency: 'CNY',
        },
      ],
      'CNY',
      rates,
      '2026-12-03'
    );

    expect(enriched[0].monthlyAmount).toBeCloseTo(144, 2);
    expect(kpis.activeCount).toBe(1);
    expect(kpis.autoRenewCount).toBe(1);
    expect(kpis.due7dCount).toBe(1);
    expect(kpis.monthlyTotal).toBeCloseTo(144, 2);
    expect(kpis.yearlyTotal).toBeCloseTo(1728, 2);

    const ics = buildLocalSubscriptionsIcs(enriched);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Claude Pro ($20.00)');
    expect(ics).not.toContain('Paused Box');
  });

  it('supports guest local CRUD, duplicate guard, cycle roll, payments & Wallos import', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const created = await createSubscription({
      name: 'Cursor Pro',
      price: 20,
      currency: 'USD',
      freq: 1,
      unit: 'month',
      nextDate: '2026-12-03',
      category: 'AI 工具',
    });
    expect(created.ok).toBe(true);
    expect(created.syncedCloud).toBe(false);
    const id = created.item!.id;

    const dup = await createSubscription({
      name: 'cursor pro',
      price: 20,
      currency: 'USD',
      freq: 1,
      unit: 'month',
      nextDate: '2026-12-03',
    });
    expect(dup.ok).toBe(false);

    const patched = await updateSubscription(id, { price: 25 });
    expect(patched.ok).toBe(true);
    expect(patched.item!.price).toBe(25);

    const rolled = await rollSubscription(id, 'Paid Dec cycle');
    expect(rolled.ok).toBe(true);
    expect(rolled.item!.nextDate).toBe('2027-01-03');
    expect(rolled.item!.paidCycles).toBe(1);

    const payments = await listSubscriptionPayments(id);
    expect(payments.items).toHaveLength(1);
    expect(payments.items[0].amount).toBe(25);
    expect(payments.items[0].billingDate).toBe('2026-12-03');

    const imported = await importWallosJson(
      JSON.stringify({
        subscriptions: [
          {
            name: 'Netcup RS',
            price: 10,
            currency_code: 'EUR',
            frequency: 1,
            cycle: 'monthly',
            next_payment: '2026-12-10',
          },
          {
            name: 'Invalid Row',
            price: 5,
            next_payment: 'bad-date',
          },
        ],
      })
    );
    expect(imported.ok).toBe(true);
    expect(imported.imported).toBe(1);
    expect(imported.skipped).toBe(1);

    const listRes = await listSubscriptions({ baseCurrency: 'CNY' });
    expect(listRes.total).toBe(2);
    expect(listRes.kpis.activeCount).toBe(2);

    const del = await deleteSubscription(id);
    expect(del.ok).toBe(true);
    const afterDel = await listSubscriptions({ baseCurrency: 'CNY' });
    expect(afterDel.total).toBe(1);
  });

  it('calls live cloud /account/api/subscriptions & /fx-rates with Bearer JWT when signed in', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            base: 'USD',
            rates: { USD: 1, CNY: 7.3, EUR: 0.92 },
            updated_at: '2026-12-03T00:00:00Z',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            items: [
              {
                id: 42,
                name: 'ChatGPT Plus',
                category: 'AI 工具',
                price: 20,
                currency: 'USD',
                freq: 1,
                unit: 'month',
                next_date: '2026-12-08',
                payment_method: 'Visa',
                notify_days_before: 3,
                auto_renew: true,
                active: true,
                paid_cycles: 4,
                monthly_amount: 146,
                yearly_amount: 1752,
                base_currency: 'CNY',
              },
            ],
            total: 1,
            base_currency: 'CNY',
            kpis: {
              base_currency: 'CNY',
              monthly_total: 146,
              yearly_total: 1752,
              active_count: 1,
              auto_renew_count: 1,
              due_7d_count: 1,
              due_7d_total: 146,
            },
          },
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const fx = await fetchFxRates();
    expect(fetchMock.mock.calls[0][0]).toBe(ACCOUNT_FX_RATES_URL);
    expect(fx.rates.CNY).toBe(7.3);

    const listRes = await listSubscriptions({ baseCurrency: 'CNY', sort: 'next_due' }, 'jwt-sub');
    expect(String(fetchMock.mock.calls[1][0])).toContain(ACCOUNT_SUBSCRIPTIONS_BASE);
    expect((fetchMock.mock.calls[1][1] as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer jwt-sub',
    });
    expect(listRes.syncedCloud).toBe(true);
    expect(listRes.items[0].id).toBe('42');
    expect(listRes.items[0].paidCycles).toBe(4);
    expect(listRes.kpis.monthlyTotal).toBe(146);
  });

  it('syncs non-local string subscription IDs (e.g. sub_301) and canonical v2 cycle/start_date/paid_cycles/channels fields', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          item: {
            id: 'sub_301',
            name: 'Claude Max',
            category: 'AI 工具',
            price: 100,
            currency: 'USD',
            cycle_interval: 1,
            cycle: 'monthly',
            next_billing_date: '2026-12-20',
            start_date: '2026-11-20',
            paid_cycles: 2,
            payment_method: 'Visa',
            channels: ['web', 'extension', 'telegram'],
            notify_days_before: 3,
            auto_renew: true,
            active: true,
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const updated = await updateSubscription(
      'sub_301',
      {
        price: 100,
        startDate: '2026-11-20',
        paidCycles: 2,
        channels: ['web', 'extension', 'telegram'],
        unit: 'month',
        freq: 1,
        nextDate: '2026-12-20',
        notes: 'team seat',
      },
      'jwt-sub'
    );
    expect(updated.syncedCloud).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${ACCOUNT_SUBSCRIPTIONS_BASE}/sub_301`);
    const patchBody = JSON.parse(
      String((fetchMock.mock.calls[0][1] as RequestInit).body)
    ) as Record<string, unknown>;
    expect(patchBody).toMatchObject({
      cycle_interval: 1,
      cycle: 'monthly',
      next_billing_date: '2026-12-20',
      start_date: '2026-11-20',
      paid_cycles: 2,
      channels: ['web', 'extension', 'telegram'],
      note: 'team seat',
    });
  });
});
