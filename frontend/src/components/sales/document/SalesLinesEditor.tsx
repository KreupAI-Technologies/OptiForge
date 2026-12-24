'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import { listStart, useListValues } from '@/lib/option-lists';
import { Button } from '@/components/ui/button';
import React, { useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PriceListItemDto, salesConfigService, TaxRateDto } from '@/services/sales-config.service';
import { DocLine, lineAmounts, newLine } from './lines';

const money = (v: number) => v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Line items of a quotation or order. Lines with a price-list product code are
 * priced by the backend for the customer (list price, special price, volume
 * discount, promotions) unless the user typed the price or discount.
 */
export default function SalesLinesEditor({
  lines,
  onChange,
  customer,
  date,
  products,
  taxRates,
  currencySymbol,
  showMargin,
}: {
  lines: DocLine[];
  onChange: (lines: DocLine[]) => void;
  customer: { id: string; name: string } | null;
  date: string;
  products: PriceListItemDto[];
  taxRates: TaxRateDto[];
  currencySymbol: string;
  showMargin?: boolean;
}) {
  const [pricing, setPricing] = useState(false);
  const [pricingError, setPricingError] = useState<string | null>(null);
  const latest = useRef(lines);
  latest.current = lines;

  const toPrice = lines.filter((l) => !l.manual && (l.productCode ?? '').trim() && Number(l.quantity) > 0);
  const signature = JSON.stringify([customer?.id, customer?.name, date, toPrice.map((l) => [l.key, (l.productCode ?? '').trim(), Number(l.quantity)])]);

  useEffect(() => {
    if (!toPrice.length) return;
    const wanted = toPrice.map((l) => ({ key: l.key, productCode: (l.productCode ?? '').trim(), quantity: Number(l.quantity) }));
    const timer = setTimeout(async () => {
      setPricing(true);
      setPricingError(null);
      try {
        const res = await salesConfigService.priceLines(
          customer?.id ?? '',
          wanted.map(({ productCode, quantity }) => ({ productCode, quantity })),
          date || undefined,
          customer?.name,
        );
        const byKey = new Map(wanted.map((w, i) => [w.key, { want: w, got: res[i] }]));
        onChange(
          (latest.current ?? []).map((l) => {
            const hit = byKey.get(l.key);
            // Skip lines the user changed meanwhile.
            if (!hit || l.manual || (l.productCode ?? '').trim() !== hit.want.productCode || Number(l.quantity) !== hit.want.quantity) return l;
            const p = hit.got;
            if (!p?.priced) return { ...l, productId: p?.itemId ?? l.productId, unitCost: p?.unitCost ?? l.unitCost, priceNote: p?.message ?? 'Not on the price list: enter the price' };
            const deductions = (p.breakdown ?? []).filter((b) => b.type === 'deduction').map((b) => b.component);
            return {
              ...l,
              productId: p.itemId ?? l.productId,
              productName: l.productName || p.productName || '',
              unit: p.unit || l.unit,
              unitCost: p.unitCost ?? l.unitCost,
              listPrice: p.listPrice,
              unitPrice: p.listPrice ?? l.unitPrice,
              discountPercent: p.discountPercent ?? 0,
              priceNote: deductions.length ? `List ${currencySymbol}${money(p.listPrice ?? 0)}; ${deductions.join('; ')}` : `List price ${currencySymbol}${money(p.listPrice ?? 0)}`,
            };
          }),
        );
      } catch (err) {
        setPricingError(err instanceof Error ? err.message : 'Pricing failed');
      } finally {
        setPricing(false);
      }
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const update = (key: string, patch: Partial<DocLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const pickCode = (key: string, code: string) => {
    const p = products.find((x) => (x.productCode ?? '').toLowerCase() === code.trim().toLowerCase());
    update(key, p ? { productCode: p.productCode ?? code, productName: p.productName, unit: p.unit || listStart('units'), manual: false, priceNote: undefined } : { productCode: code, manual: false, priceNote: undefined });
  };

  // Rates of the tax master that the company's tax rate list does not have.
  const listedRates = useListValues('tax_rate').map(Number);
  const otherRates = Array.from(new Set(taxRates.map((t) => Number(t.rate) || 0))).filter((r) => !listedRates.includes(r));
  const cell = 'w-full px-2 py-1 border border-gray-200 rounded text-xs focus:border-blue-500 outline-none';

  return (
    <div>
      <div className="flex items-center justify-between mb-2 gap-2">
        <p className="text-xs text-gray-500">
          {customer ? `Prices for ${customer.name} from the price list, special prices, volume discounts and promotions.` : 'Pick the customer to apply their special prices.'}
          {pricing && <span className="ml-2 text-blue-600">Pricing…</span>}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => onChange(lines.map((l) => ({ ...l, manual: false })))}
            title="Discard typed prices and reprice every coded line"
          >
            <RefreshCw /> Reprice
          </Button>
          <Button size="sm" type="button" onClick={() => onChange([...lines, newLine(lines[lines.length - 1]?.taxRate)])}>
            <Plus /> Add line
          </Button>
        </div>
      </div>
      {pricingError && <p className="text-xs text-red-600 mb-2">Pricing: {pricingError}</p>}
      <datalist id="sales-price-list">
        {products.map((p) => (
          <option key={p.id} value={p.productCode ?? ''}>
            {p.productName}
          </option>
        ))}
      </datalist>
      <div className="overflow-x-auto">
        <table className="of-table">
          <thead>
            <tr className="bg-gray-50 text-gray-600">
              <th className="w-28">Code</th>
              <th className="min-w-[180px]">Product / description</th>
              <th className="text-right w-20">Qty</th>
              <th className="w-16">Unit</th>
              <th className="text-right w-28">Unit price</th>
              <th className="text-right w-20">Disc %</th>
              <th className="text-right w-20">Tax %</th>
              {showMargin && <th className="text-right w-16">Margin</th>}
              <th className="text-right w-28">Total</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const a = lineAmounts(l);
              return (
                <tr key={l.key} className="align-top">
                  <td>
                    <input list="sales-price-list" className={cell} value={l.productCode} placeholder="Code" onChange={(e) => pickCode(l.key, e.target.value)} />
                  </td>
                  <td className="space-y-1">
                    <input className={cell} value={l.productName} placeholder="Product name" onChange={(e) => update(l.key, { productName: e.target.value })} />
                    <input className={`${cell} text-gray-500`} value={l.description} placeholder="Description" onChange={(e) => update(l.key, { description: e.target.value })} />
                    {l.priceNote && <p className={`text-xs ${l.listPrice !== undefined ? 'text-green-700' : 'text-orange-600'}`}>{l.manual ? 'Price typed by hand' : l.priceNote}</p>}
                  </td>
                  <td>
                    <input type="number" min={0} step="any" className={`${cell} text-right`} value={l.quantity} onChange={(e) => update(l.key, { quantity: Number(e.target.value) })} />
                  </td>
                  <td>
                    <ListSelect list="units" className={cell} value={l.unit} onChange={(e) => update(l.key, { unit: e.target.value })} />
                  </td>
                  <td>
                    <input type="number" min={0} step="0.01" className={`${cell} text-right`} value={l.unitPrice} onChange={(e) => update(l.key, { unitPrice: Number(e.target.value), manual: true })} />
                  </td>
                  <td>
                    <input type="number" min={0} max={100} step="0.01" className={`${cell} text-right`} value={l.discountPercent} onChange={(e) => update(l.key, { discountPercent: Number(e.target.value), manual: true })} />
                  </td>
                  <td>
                    <ListSelect list="tax_rate" className={cell} value={l.taxRate} onChange={(e) => update(l.key, { taxRate: Number(e.target.value) })}>
                      {otherRates.map((r) => (
                        <option key={r} value={r}>
                          {r}%
                        </option>
                      ))}
                    </ListSelect>
                  </td>
                  {showMargin && (
                    <td className={`p-2 text-right text-xs font-semibold ${a.margin === undefined ? 'text-gray-400' : a.margin < 15 ? 'text-red-600' : a.margin < 25 ? 'text-orange-600' : 'text-green-700'}`}>
                      {a.margin === undefined ? 'no cost' : `${Number(a.margin ?? 0).toFixed(1)}%`}
                    </td>
                  )}
                  <td className="text-right font-semibold text-gray-900">
                    {currencySymbol}
                    {money(a.total)}
                  </td>
                  <td>
                    <Button variant="ghost" size="icon" type="button" aria-label="Remove line" disabled={lines.length === 1} onClick={() => onChange(lines.filter((x) => x.key !== l.key))} className="h-7 w-7">
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
