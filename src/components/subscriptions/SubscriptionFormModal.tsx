import React from 'react';
import { Check } from 'lucide-react';
import {
  SUBSCRIPTION_CATEGORIES,
  SUBSCRIPTION_CURRENCIES,
  SUBSCRIPTION_UNITS,
  type SubscriptionCurrency,
  type SubscriptionUnit,
} from '../../lib/subscriptions';
import type { Lang } from '../../types/radar';
import { DateTimePicker } from '../DateTimePicker';
import { unitLabel } from './SubscriptionItemRow';

interface SubscriptionFormModalProps {
  lang: Lang;
  formOpen: boolean;
  editingId: string | null;
  formName: string;
  formPrice: string;
  formCurrency: SubscriptionCurrency;
  formFreq: string;
  formUnit: SubscriptionUnit;
  formNextDate: string;
  formCategory: string;
  formPayment: string;
  formNotifyDays: string;
  formUrl: string;
  formNotes: string;
  formAutoRenew: boolean;
  formSubmitting: boolean;
  formError: string | null;
  importOpen: boolean;
  importText: string;
  importing: boolean;
  onChangeName: (v: string) => void;
  onChangePrice: (v: string) => void;
  onChangeCurrency: (v: SubscriptionCurrency) => void;
  onChangeFreq: (v: string) => void;
  onChangeUnit: (v: SubscriptionUnit) => void;
  onChangeNextDate: (v: string) => void;
  onChangeCategory: (v: string) => void;
  onChangePayment: (v: string) => void;
  onChangeNotifyDays: (v: string) => void;
  onChangeUrl: (v: string) => void;
  onChangeNotes: (v: string) => void;
  onChangeAutoRenew: (v: boolean) => void;
  onCancelForm: () => void;
  onSubmitForm: (e: React.FormEvent) => void;
  onChangeImportText: (v: string) => void;
  onCloseImport: () => void;
  onSubmitImport: () => void;
}

export const SubscriptionFormModal: React.FC<SubscriptionFormModalProps> = ({
  lang,
  formOpen,
  editingId,
  formName,
  formPrice,
  formCurrency,
  formFreq,
  formUnit,
  formNextDate,
  formCategory,
  formPayment,
  formNotifyDays,
  formUrl,
  formNotes,
  formAutoRenew,
  formSubmitting,
  formError,
  importOpen,
  importText,
  importing,
  onChangeName,
  onChangePrice,
  onChangeCurrency,
  onChangeFreq,
  onChangeUnit,
  onChangeNextDate,
  onChangeCategory,
  onChangePayment,
  onChangeNotifyDays,
  onChangeUrl,
  onChangeNotes,
  onChangeAutoRenew,
  onCancelForm,
  onSubmitForm,
  onChangeImportText,
  onCloseImport,
  onSubmitImport,
}) => {
  return (
    <>
      {formOpen && (
        <form
          data-testid="sub-form"
          onSubmit={onSubmitForm}
          className="rounded-xl border p-2.5 space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--accent)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
              {editingId
                ? lang === 'zh'
                  ? '编辑订阅'
                  : 'Edit Subscription'
                : lang === 'zh'
                  ? '新建订阅记录'
                  : 'New Subscription'}
            </span>
            <button
              type="button"
              onClick={onCancelForm}
              className="text-[10.5px] cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              {lang === 'zh' ? '取消' : 'Cancel'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              data-testid="sub-input-name"
              required
              value={formName}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder={lang === 'zh' ? '名称（如 Claude Pro）' : 'Name'}
              className="col-span-2 rounded border px-2 py-1 text-[11px] outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <input
              type="number"
              step="0.01"
              min="0"
              data-testid="sub-input-price"
              required
              value={formPrice}
              onChange={(e) => onChangePrice(e.target.value)}
              placeholder={lang === 'zh' ? '价格' : 'Price'}
              className="rounded border px-2 py-1 text-[11px] outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <select
              data-testid="sub-input-currency"
              value={formCurrency}
              onChange={(e) => onChangeCurrency(e.target.value as SubscriptionCurrency)}
              className="rounded border px-2 py-1 text-[11px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {SUBSCRIPTION_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              <span className="text-[10.5px] shrink-0" style={{ color: 'var(--muted)' }}>
                {lang === 'zh' ? '每' : 'Every'}
              </span>
              <input
                type="number"
                min="1"
                max="3650"
                data-testid="sub-input-freq"
                value={formFreq}
                onChange={(e) => onChangeFreq(e.target.value)}
                className="w-12 rounded border px-1.5 py-1 text-[11px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
              <select
                data-testid="sub-input-unit"
                value={formUnit}
                onChange={(e) => onChangeUnit(e.target.value as SubscriptionUnit)}
                className="flex-1 min-w-0 rounded border px-1.5 py-1 text-[11px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                {SUBSCRIPTION_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {unitLabel(lang, u)}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 space-y-1">
              <div className="text-[10px] font-medium" style={{ color: 'var(--muted)' }}>
                {lang === 'zh' ? '下次扣款日期' : 'Next billing date'}
              </div>
              <DateTimePicker
                lang={lang}
                mode="date"
                presets="billing"
                dateValue={formNextDate}
                onDateChange={onChangeNextDate}
                testId="sub-input-next-date"
              />
            </div>

            <select
              data-testid="sub-input-category"
              value={formCategory}
              onChange={(e) => onChangeCategory(e.target.value)}
              className="rounded border px-2 py-1 text-[11px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {SUBSCRIPTION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="text"
              data-testid="sub-input-payment"
              value={formPayment}
              onChange={(e) => onChangePayment(e.target.value)}
              placeholder={lang === 'zh' ? '支付方式' : 'Payment method'}
              className="rounded border px-2 py-1 text-[11px] outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />

            <div className="flex items-center gap-1">
              <span className="text-[10.5px] shrink-0" style={{ color: 'var(--muted)' }}>
                {lang === 'zh' ? '提前通知(天)' : 'Notify'}
              </span>
              <input
                type="number"
                min="0"
                max="365"
                data-testid="sub-input-notify-days"
                value={formNotifyDays}
                onChange={(e) => onChangeNotifyDays(e.target.value)}
                className="w-14 rounded border px-1.5 py-1 text-[11px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
            </div>

            <label className="flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: 'var(--ink)' }}>
              <input
                type="checkbox"
                data-testid="sub-input-autorenew"
                checked={formAutoRenew}
                onChange={(e) => onChangeAutoRenew(e.target.checked)}
              />
              <span>{lang === 'zh' ? '自动续费' : 'Auto-renew'}</span>
            </label>

            <input
              type="url"
              data-testid="sub-input-url"
              value={formUrl}
              onChange={(e) => onChangeUrl(e.target.value)}
              placeholder={lang === 'zh' ? '管理/续费网址（可选）' : 'URL (optional)'}
              className="col-span-2 rounded border px-2 py-1 text-[11px] outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />

            <input
              type="text"
              data-testid="sub-input-notes"
              value={formNotes}
              onChange={(e) => onChangeNotes(e.target.value)}
              placeholder={lang === 'zh' ? '备注（可选，如绑定银行卡尾号）' : 'Notes (optional)'}
              className="col-span-2 rounded border px-2 py-1 text-[11px] outline-none"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>

          {formError && (
            <div className="text-[11px] font-medium" style={{ color: 'var(--danger-fg)' }}>
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-1.5">
            <button
              type="submit"
              data-testid="sub-submit-btn"
              disabled={formSubmitting}
              className="inline-flex h-7 items-center gap-1 rounded border px-3 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
            >
              <Check className="h-3 w-3" />
              <span>
                {editingId
                  ? lang === 'zh'
                    ? '保存修改'
                    : 'Save'
                  : lang === 'zh'
                    ? '添加订阅'
                    : 'Create'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Collapsible Wallos JSON Import */}
      {importOpen && (
        <div
          data-testid="sub-import-panel"
          className="rounded-xl border p-2.5 space-y-2"
          style={{ background: 'var(--paper)', borderColor: 'var(--accent)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold" style={{ color: 'var(--ink)' }}>
              {lang === 'zh' ? '导入 Wallos 导出 JSON' : 'Import Wallos JSON'}
            </span>
            <label
              className="rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--accent)' }}
            >
              <span>{lang === 'zh' ? '选择 JSON 文件' : 'Choose file'}</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void file.text().then(onChangeImportText);
                }}
              />
            </label>
          </div>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => onChangeImportText(e.target.value)}
            placeholder={
              lang === 'zh'
                ? '粘贴 Wallos 导出的 JSON 内容（支持 { "subscriptions": [...] } 或数组）…'
                : 'Paste Wallos JSON export…'
            }
            className="w-full rounded border p-2 font-mono text-[10.5px] outline-none"
            style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={onCloseImport}
              className="rounded border px-2.5 py-1 text-[10.5px] cursor-pointer"
              style={{ background: 'var(--bg)', borderColor: 'var(--line)', color: 'var(--muted)' }}
            >
              {lang === 'zh' ? '关闭' : 'Close'}
            </button>
            <button
              type="button"
              data-testid="sub-import-submit-btn"
              disabled={!importText.trim() || importing}
              onClick={onSubmitImport}
              className="rounded border px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-45"
              style={{ background: '#285a40', borderColor: '#285a40', color: '#fffefa' }}
            >
              {lang === 'zh' ? '开始导入' : 'Import'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
