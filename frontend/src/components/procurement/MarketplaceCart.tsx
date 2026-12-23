'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { procurementPagesService } from '@/services/procurement-pages.service';

export interface CartLine {
  id: string; // catalogue item id
  name: string;
  supplier: string;
  price: number;
  unit: string;
  quantity: number;
}

const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * The marketplace cart: change quantities, remove lines, and check out. Checkout
 * creates a draft purchase requisition (priced from the catalogue on the
 * server) and hands its id back so the caller can open it.
 */
export function MarketplaceCartModal({
  open,
  lines,
  onChange,
  onClose,
  onCheckedOut,
}: {
  open: boolean;
  lines: CartLine[];
  onChange: (lines: CartLine[]) => void;
  onClose: () => void;
  onCheckedOut: (pr: { id: string; prNumber: string }) => void;
}) {
  const [purpose, setPurpose] = useState('');
  const [department, setDepartment] = useState('');
  const [requiredByDate, setRequiredByDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = lines.reduce((s, l) => s + l.price * l.quantity, 0);

  const setQty = (id: string, quantity: number) =>
    onChange(lines.map((l) => (l.id === id ? { ...l, quantity: Math.max(1, quantity) } : l)));

  const checkout = async () => {
    if (lines.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const pr = await procurementPagesService.marketplaceCheckout({
        items: lines.map((l) => ({ catalogItemId: l.id, quantity: l.quantity })),
        purpose: purpose.trim() || undefined,
        department: department.trim() || undefined,
        requiredByDate: requiredByDate || undefined,
      });
      onChange([]);
      setPurpose('');
      onCheckedOut(pr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalWrapper
      isOpen={open}
      onClose={onClose}
      title={`Cart (${lines.length})`}
      description="Checking out creates a draft purchase requisition for approval."
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full">
          <span className="font-semibold">Estimated total: {money(total)}</span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Continue shopping</Button>
            <Button
              onClick={checkout}
              disabled={busy || lines.length === 0}
            >
              {busy ? 'Creating requisition…' : 'Create requisition'}
            </Button>
          </div>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {lines.length === 0 ? (
        <p className="text-sm text-gray-500">Your cart is empty. Add catalogue items from the Marketplace tab.</p>
      ) : (
        <>
          <table className="of-table mb-3">
            <thead>
              <tr className="text-gray-500">
                <th>Item</th><th>Supplier</th><th>Unit price</th><th>Quantity</th><th>Line total</th><th />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-t">
                  <td>{l.name}</td>
                  <td>{l.supplier}</td>
                  <td>{money(l.price)} / {l.unit}</td>
                  <td>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setQty(l.id, l.quantity - 1)} className="h-7 w-7" title="Decrease">
                        <Minus />
                      </Button>
                      <input
                        type="number"
                        min={1}
                        value={l.quantity}
                        onChange={(e) => setQty(l.id, Number(e.target.value) || 1)}
                        className="h-8 w-16 text-center rounded border border-gray-300 px-2 text-sm"
                        aria-label={`Quantity of ${l.name}`}
                      />
                      <Button variant="ghost" size="icon" onClick={() => setQty(l.id, l.quantity + 1)} className="h-7 w-7" title="Increase">
                        <Plus />
                      </Button>
                    </div>
                  </td>
                  <td>{money(l.price * l.quantity)}</td>
                  <td className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onChange(lines.filter((x) => x.id !== l.id))}
                      className="text-red-700 h-7 w-7"
                      title="Remove"
                    >
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <label className="col-span-3">
              Purpose
              <input
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Why these items are needed"
                className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </label>
            <label>
              Department
              <input value={department} onChange={(e) => setDepartment(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
            <label>
              Required by
              <input
                type="date"
                value={requiredByDate}
                onChange={(e) => setRequiredByDate(e.target.value)}
                className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </label>
          </div>
        </>
      )}
    </ModalWrapper>
  );
}
