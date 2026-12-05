import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createSubscription,
  deleteSubscription,
  exportSubscriptionsIcs,
  importWallosJson,
  listSubscriptionPayments,
  listSubscriptions,
  loadPreferredBaseCurrency,
  localTodayIso,
  rollSubscription,
  SUBSCRIPTION_CATEGORIES,
  updateSubscription,
  type SubscriptionCurrency,
  type SubscriptionItem,
  type SubscriptionKpis,
  type SubscriptionSort,
  type SubscriptionUnit,
} from '../lib/subscriptions';
import type { Lang } from '../types/radar';
import { SubscriptionFormModal } from './subscriptions/SubscriptionFormModal';
import {
  SubscriptionItemRow,
  type SubscriptionPaymentsState,
} from './subscriptions/SubscriptionItemRow';
import { SubscriptionSummaryCard } from './subscriptions/SubscriptionSummaryCard';

interface SubscriptionsViewProps {
  lang: Lang;
  signedIn: boolean;
  getAccessToken?: () => Promise<string | undefined>;
  initialDayFilter?: string | null;
  onClearDayFilter?: () => void;
  onOpenCalendar?: () => void;
}

export const SubscriptionsView: React.FC<SubscriptionsViewProps> = ({
  lang,
  signedIn,
  getAccessToken,
  initialDayFilter,
  onClearDayFilter,
  onOpenCalendar,
}) => {
  const [baseCurrency, setBaseCurrency] = useState<SubscriptionCurrency>('CNY');
  const [baseLoaded, setBaseLoaded] = useState(false);
  const [items, setItems] = useState<SubscriptionItem[]>([]);
  const [kpis, setKpis] = useState<SubscriptionKpis>({
    baseCurrency: 'CNY',
    monthlyTotal: 0,
    yearlyTotal: 0,
    activeCount: 0,
    autoRenewCount: 0,
    due7dCount: 0,
    due7dTotal: 0,
  });
  const [loading, setLoading] = useState(true);
  const [syncedCloud, setSyncedCloud] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [sortMode, setSortMode] = useState<SubscriptionSort>('next_due');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formPrice, setFormPrice] = useState('20');
  const [formCurrency, setFormCurrency] = useState<SubscriptionCurrency>('USD');
  const [formFreq, setFormFreq] = useState('1');
  const [formUnit, setFormUnit] = useState<SubscriptionUnit>('month');
  const [formNextDate, setFormNextDate] = useState(() => localTodayIso());
  const [formCategory, setFormCategory] = useState('AI 工具');
  const [formPayment, setFormPayment] = useState('Visa/Mastercard');
  const [formNotifyDays, setFormNotifyDays] = useState('3');
  const [formUrl, setFormUrl] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formAutoRenew, setFormAutoRenew] = useState(true);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);

  const [expandedPaymentsId, setExpandedPaymentsId] = useState<string | null>(null);
  const [paymentsBySub, setPaymentsBySub] = useState<Record<string, SubscriptionPaymentsState>>({});

  const getAccessTokenRef = useRef(getAccessToken);
  getAccessTokenRef.current = getAccessToken;
  const reqSeqRef = useRef(0);

  useEffect(() => {
    void loadPreferredBaseCurrency().then((ccy) => {
      setBaseCurrency(ccy);
      setBaseLoaded(true);
    });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const loadData = useCallback(async () => {
    if (!baseLoaded) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    const getter = getAccessTokenRef.current;
    const token = signedIn && getter ? await getter() : undefined;
    const res = await listSubscriptions(
      {
        cat: catFilter,
        sort: sortMode,
        day: initialDayFilter || undefined,
        q: debouncedQuery || undefined,
        baseCurrency,
      },
      token
    );
    if (seq !== reqSeqRef.current) return;
    setItems(res.items);
    setKpis(res.kpis);
    setSyncedCloud(res.syncedCloud);
    setLoading(false);
  }, [baseLoaded, signedIn, catFilter, sortMode, initialDayFilter, debouncedQuery, baseCurrency]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryChips = useMemo(() => {
    const set = new Set<string>(SUBSCRIPTION_CATEGORIES);
    for (const it of items) {
      if (it.category) set.add(it.category);
    }
    return ['all', ...Array.from(set)];
  }, [items]);

  const resetForm = () => {
    setEditingId(null);
    setFormName('');
    setFormPrice('20');
    setFormCurrency('USD');
    setFormFreq('1');
    setFormUnit('month');
    setFormNextDate(localTodayIso());
    setFormCategory('AI 工具');
    setFormPayment('Visa/Mastercard');
    setFormNotifyDays('3');
    setFormUrl('');
    setFormNotes('');
    setFormAutoRenew(true);
    setFormError(null);
  };

  const openCreateForm = () => {
    resetForm();
    setImportOpen(false);
    setFormOpen((v) => !v);
  };

  const openEditForm = (item: SubscriptionItem) => {
    setEditingId(item.id);
    setFormName(item.name);
    setFormPrice(String(item.price));
    setFormCurrency(item.currency);
    setFormFreq(String(item.freq));
    setFormUnit(item.unit);
    setFormNextDate(item.nextDate);
    setFormCategory(item.category);
    setFormPayment(item.paymentMethod);
    setFormNotifyDays(String(item.notifyDaysBefore));
    setFormUrl(item.url ?? '');
    setFormNotes(item.notes ?? '');
    setFormAutoRenew(item.autoRenew);
    setFormError(null);
    setImportOpen(false);
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formSubmitting) return;
    setFormError(null);
    setFormSubmitting(true);
    try {
      const getter = getAccessTokenRef.current;
      const token = signedIn && getter ? await getter() : undefined;
      const payload = {
        name: formName,
        price: Number(formPrice),
        currency: formCurrency,
        freq: Math.max(1, Math.floor(Number(formFreq) || 1)),
        unit: formUnit,
        nextDate: formNextDate,
        category: formCategory,
        paymentMethod: formPayment,
        notifyDaysBefore: Math.max(0, Math.min(365, Math.floor(Number(formNotifyDays) || 0))),
        url: formUrl.trim() || undefined,
        notes: formNotes.trim() || undefined,
        autoRenew: formAutoRenew,
      };
      const res = editingId
        ? await updateSubscription(editingId, payload, token)
        : await createSubscription(payload, token);
      if (!res.ok) {
        setFormError(res.error || (lang === 'zh' ? '保存失败' : 'Save failed'));
        return;
      }
      setFormOpen(false);
      resetForm();
      setNotice({
        ok: true,
        text: editingId
          ? lang === 'zh'
            ? '订阅已更新'
            : 'Subscription updated'
          : lang === 'zh'
            ? '订阅已添加'
            : 'Subscription added',
      });
      await loadData();
    } finally {
      setFormSubmitting(false);
    }
  };

  const fetchPayments = async (subId: string) => {
    setPaymentsBySub((prev) => ({
      ...prev,
      [subId]: {
        ...(prev[subId] ?? { items: [], totalAmount: 0, totalAmountCny: 0, currency: 'USD' }),
        loading: true,
      },
    }));
    const getter = getAccessTokenRef.current;
    const token = signedIn && getter ? await getter() : undefined;
    const res = await listSubscriptionPayments(subId, token);
    setPaymentsBySub((prev) => ({
      ...prev,
      [subId]: { ...res, loading: false },
    }));
  };

  const handleRoll = async (item: SubscriptionItem) => {
    const getter = getAccessTokenRef.current;
    const token = signedIn && getter ? await getter() : undefined;
    const res = await rollSubscription(item.id, '', token);
    if (!res.ok) {
      setNotice({ ok: false, text: res.error || (lang === 'zh' ? '推进失败' : 'Roll failed') });
      return;
    }
    setNotice({
      ok: true,
      text:
        lang === 'zh'
          ? `「${item.name}」已记账并推进至 ${res.item?.nextDate ?? ''}`
          : `${item.name} rolled to ${res.item?.nextDate ?? ''}`,
    });
    if (expandedPaymentsId === item.id) {
      void fetchPayments(item.id);
    }
    await loadData();
  };

  const handleToggleActive = async (item: SubscriptionItem) => {
    const getter = getAccessTokenRef.current;
    const token = signedIn && getter ? await getter() : undefined;
    await updateSubscription(item.id, { active: !item.active }, token);
    await loadData();
  };

  const handleDelete = async (item: SubscriptionItem) => {
    const getter = getAccessTokenRef.current;
    const token = signedIn && getter ? await getter() : undefined;
    await deleteSubscription(item.id, token);
    setNotice({
      ok: true,
      text: lang === 'zh' ? `已移除「${item.name}」` : `Deleted ${item.name}`,
    });
    await loadData();
  };

  const handleTogglePayments = (subId: string) => {
    if (expandedPaymentsId === subId) {
      setExpandedPaymentsId(null);
      return;
    }
    setExpandedPaymentsId(subId);
    void fetchPayments(subId);
  };

  const handleImportWallos = async () => {
    if (!importText.trim() || importing) return;
    setImporting(true);
    try {
      const getter = getAccessTokenRef.current;
      const token = signedIn && getter ? await getter() : undefined;
      const res = await importWallosJson(importText, token);
      if (!res.ok) {
        setNotice({ ok: false, text: res.error || (lang === 'zh' ? '导入失败' : 'Import failed') });
        return;
      }
      setNotice({
        ok: true,
        text:
          lang === 'zh'
            ? `Wallos 导入完成：新增 ${res.imported} 条，跳过 ${res.skipped} 条`
            : `Imported ${res.imported}, skipped ${res.skipped}`,
      });
      setImportText('');
      setImportOpen(false);
      await loadData();
    } finally {
      setImporting(false);
    }
  };

  const handleExportIcs = async () => {
    const getter = getAccessTokenRef.current;
    const token = signedIn && getter ? await getter() : undefined;
    const ics = await exportSubscriptionsIcs(token);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laly-subscriptions.ics';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice({
      ok: true,
      text: lang === 'zh' ? '已导出 laly-subscriptions.ics 日历文件' : 'Exported laly-subscriptions.ics',
    });
  };

  const todayIso = localTodayIso();

  return (
    <div data-testid="subscriptions-view" className="p-3 space-y-2.5">
      <SubscriptionSummaryCard
        lang={lang}
        syncedCloud={syncedCloud}
        baseCurrency={baseCurrency}
        loading={loading}
        kpis={kpis}
        notice={notice}
        initialDayFilter={initialDayFilter}
        query={query}
        sortMode={sortMode}
        catFilter={catFilter}
        categoryChips={categoryChips}
        onChangeBaseCurrency={setBaseCurrency}
        onOpenCalendar={onOpenCalendar}
        onRefresh={() => void loadData()}
        onOpenCreateForm={openCreateForm}
        onToggleImport={() => {
          setFormOpen(false);
          setImportOpen((v) => !v);
        }}
        onExportIcs={() => void handleExportIcs()}
        onDismissNotice={() => setNotice(null)}
        onClearDayFilter={onClearDayFilter}
        onChangeQuery={setQuery}
        onChangeSortMode={setSortMode}
        onChangeCatFilter={setCatFilter}
      />

      <SubscriptionFormModal
        lang={lang}
        formOpen={formOpen}
        editingId={editingId}
        formName={formName}
        formPrice={formPrice}
        formCurrency={formCurrency}
        formFreq={formFreq}
        formUnit={formUnit}
        formNextDate={formNextDate}
        formCategory={formCategory}
        formPayment={formPayment}
        formNotifyDays={formNotifyDays}
        formUrl={formUrl}
        formNotes={formNotes}
        formAutoRenew={formAutoRenew}
        formSubmitting={formSubmitting}
        formError={formError}
        importOpen={importOpen}
        importText={importText}
        importing={importing}
        onChangeName={setFormName}
        onChangePrice={setFormPrice}
        onChangeCurrency={setFormCurrency}
        onChangeFreq={setFormFreq}
        onChangeUnit={setFormUnit}
        onChangeNextDate={setFormNextDate}
        onChangeCategory={setFormCategory}
        onChangePayment={setFormPayment}
        onChangeNotifyDays={setFormNotifyDays}
        onChangeUrl={setFormUrl}
        onChangeNotes={setFormNotes}
        onChangeAutoRenew={setFormAutoRenew}
        onCancelForm={() => {
          setFormOpen(false);
          resetForm();
        }}
        onSubmitForm={(e) => void handleSubmitForm(e)}
        onChangeImportText={setImportText}
        onCloseImport={() => setImportOpen(false)}
        onSubmitImport={() => void handleImportWallos()}
      />

      {/* Subscriptions List */}
      {loading && items.length === 0 ? (
        <div
          className="rounded-xl border p-4 text-center text-[11.5px]"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)', color: 'var(--muted)' }}
        >
          {lang === 'zh' ? '正在加载订阅账单…' : 'Loading subscriptions…'}
        </div>
      ) : items.length === 0 ? (
        <div
          data-testid="sub-empty-state"
          className="rounded-xl border p-4 text-center space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <p className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
            {lang === 'zh'
              ? '暂无订阅记录；点击上方「+ 新建订阅」或导入 Wallos JSON 开始追踪扣款日与多币种月耗。'
              : 'No subscriptions yet. Click Add or import Wallos JSON.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <SubscriptionItemRow
              key={item.id}
              lang={lang}
              item={item}
              todayIso={todayIso}
              baseCurrency={kpis.baseCurrency}
              paymentsOpen={expandedPaymentsId === item.id}
              payState={paymentsBySub[item.id]}
              onRoll={(it) => void handleRoll(it)}
              onTogglePayments={handleTogglePayments}
              onEdit={openEditForm}
              onToggleActive={(it) => void handleToggleActive(it)}
              onDelete={(it) => void handleDelete(it)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
