'use client';

/** Inline tools that exercise the backend pricing engine. */
import { useEffect, useState } from 'react';
import { Calculator, TicketPercent } from 'lucide-react';
import { crmService } from '@/services/crm.service';
import { cpqProductService, CPQProduct } from '@/services/cpq/cpq-product.service';
import { cpqPricingService, PriceCalculationResult, PromoValidation } from '@/services/cpq/cpq-pricing.service';
import { errorText } from '@/services/cpq/http';
import { money } from './CpqUi';

const box = 'rounded border border-gray-300 px-2 py-1.5 text-sm';

/** Runs POST /cpq/pricing/calculate for a product, quantity and customer. */
export function PriceCalculator() {
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState<CPQProduct[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([]);
  const [productId, setProductId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [result, setResult] = useState<PriceCalculationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || products.length) return;
    cpqProductService
      .findAllProducts()
      .then((p) => setProducts(Array.isArray(p) ? p : []))
      .catch((err) => setError(errorText(err, 'Could not load products')));
    crmService.customers
      .getAll()
      .then((res: any[]) =>
        setCustomers((Array.isArray(res) ? res : []).map((c) => ({ id: String(c?.id ?? ''), name: c?.name ?? c?.companyName ?? 'Customer' }))),
      )
      .catch((err) => setError(errorText(err, 'Could not load customers')));
  }, [open, products.length]);

  const product = products.find((p) => p.id === productId);

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700 hover:bg-blue-100"
      >
        <Calculator className="h-4 w-4" /> Test the pricing engine
      </button>
    );

  return (
    <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!product) return setError('Pick a product');
          setBusy(true);
          setError(null);
          try {
            setResult(
              await cpqPricingService.calculatePrice({
                productId: product.id,
                basePrice: Number(product.basePrice) || 0,
                quantity: Math.max(1, Number(quantity) || 1),
                customerId: customerId || undefined,
              }),
            );
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <select aria-label="Product" className={box} value={productId} onChange={(e) => setProductId(e.target.value)}>
          <option value="">Product…</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({money(p.basePrice, p.currency)})
            </option>
          ))}
        </select>
        <input aria-label="Quantity" type="number" min={1} className={`${box} w-24`} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        <select aria-label="Customer" className={box} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          <option value="">No customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          {busy ? 'Calculating…' : 'Calculate'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-gray-600 underline">
          Close
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {result && (
        <div className="mt-2 text-sm text-gray-800">
          List {money(result.listPrice, product?.currency)} → unit {money(result.unitPrice, product?.currency)}, extended{' '}
          <strong>{money(result.extendedPrice, product?.currency)}</strong>
          {(result.discounts ?? []).length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs text-gray-600">
              {(result.discounts ?? []).map((d, i) => (
                <li key={i}>
                  {d.description}: −{money(d.amount, product?.currency)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Runs POST /cpq/pricing/promotions/validate for a code and order value. */
export function PromoCodeCheck() {
  const [code, setCode] = useState('');
  const [orderValue, setOrderValue] = useState('');
  const [result, setResult] = useState<PromoValidation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mb-3 rounded-lg border border-gray-200 bg-white p-3">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!code.trim()) return setError('Enter a promo code');
          setBusy(true);
          setError(null);
          try {
            setResult(await cpqPricingService.validatePromoCode(code.trim().toUpperCase(), undefined, orderValue ? Number(orderValue) : undefined));
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <TicketPercent className="mb-1.5 h-4 w-4 text-gray-500" />
        <input aria-label="Promo code" placeholder="Promo code" className={box} value={code} onChange={(e) => setCode(e.target.value)} />
        <input
          aria-label="Order value"
          placeholder="Order value (optional)"
          type="number"
          className={box}
          value={orderValue}
          onChange={(e) => setOrderValue(e.target.value)}
        />
        <button type="submit" disabled={busy} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50">
          {busy ? 'Checking…' : 'Check code'}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {result && (
        <p className={`mt-2 text-sm ${result.isValid ? 'text-green-700' : 'text-red-700'}`}>
          {result.isValid ? `Valid: ${result.promotion?.name ?? code}` : result.error ?? 'Not valid'}
        </p>
      )}
    </div>
  );
}
