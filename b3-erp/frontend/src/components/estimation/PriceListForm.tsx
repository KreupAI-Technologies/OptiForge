'use client';

import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { PRICE_LIST_STATUSES, PRICE_LIST_TYPES, type PriceListFormValues, validatePriceList } from './price-list-form';

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function PriceListForm({
  initial,
  submitLabel,
  saving,
  onSubmit,
  onCancel,
}: {
  initial: PriceListFormValues;
  submitLabel: string;
  saving: boolean;
  onSubmit: (values: PriceListFormValues) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState<PriceListFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof PriceListFormValues>(k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV((prev) => ({ ...prev, [k]: k === 'currency' ? e.target.value.toUpperCase() : e.target.value }));
  const field = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500';
  const err = (k: string) => errors[k] && <p className="text-xs text-red-600 mt-1">{errors[k]}</p>;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const found = validatePriceList(v);
        setErrors(found);
        if (Object.keys(found).length === 0) onSubmit(v);
      }}
      className="bg-white rounded-xl border border-gray-200 p-3 space-y-3"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
          <input value={v.priceListName} onChange={set('priceListName')} className={field} />
          {err('priceListName')}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
          <select value={v.priceType} onChange={set('priceType')} className={field}>
            {PRICE_LIST_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select value={v.status} onChange={set('status')} className={field}>
            {PRICE_LIST_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Customer segment</label>
          <input value={v.customerSegment} onChange={set('customerSegment')} placeholder="e.g. Dealers, Retail" className={field} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Currency *</label>
          <input value={v.currency} onChange={set('currency')} maxLength={3} className={field} />
          {err('currency')}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Effective from</label>
          <input type="date" value={v.effectiveFrom} onChange={set('effectiveFrom')} className={field} />
          {err('effectiveFrom')}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Effective to</label>
          <input type="date" value={v.effectiveTo} onChange={set('effectiveTo')} className={field} />
          {err('effectiveTo')}
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea rows={3} value={v.description} onChange={set('description')} className={field} />
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
        <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2">
          <Save className="w-4 h-4" /> {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
