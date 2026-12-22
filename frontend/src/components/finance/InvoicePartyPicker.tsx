'use client';

import React, { useEffect, useState } from 'react';
import { InvoiceParty, InvoiceService } from '@/services/invoice.service';

interface InvoicePartyPickerProps {
  side?: 'Customer' | 'Vendor';
  value?: string;
  onChange: (party: InvoiceParty | null) => void;
  className?: string;
  id?: string;
  required?: boolean;
}

/**
 * Chooses the customer or vendor an invoice is for, from the core masters, so
 * the invoice carries the party's id (which receipts and statements key on),
 * GSTIN and addresses.
 */
export function InvoicePartyPicker({
  side = 'Customer',
  value,
  onChange,
  className,
  id,
  required,
}: InvoicePartyPickerProps) {
  const [parties, setParties] = useState<InvoiceParty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    InvoiceService.getParties(side)
      .then((rows) => !cancelled && setParties(rows.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [side]);

  return (
    <div>
      <select
        id={id}
        value={value ?? ''}
        required={required}
        disabled={loading}
        onChange={(e) => onChange(parties.find((p) => p.id === e.target.value) ?? null)}
        className={
          className ??
          'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent'
        }
      >
        <option value="">
          {loading ? 'Loading…' : parties.length ? `Select ${side.toLowerCase()}` : `No ${side.toLowerCase()}s yet`}
        </option>
        {parties.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.code ? ` (${p.code})` : ''}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export default InvoicePartyPicker;
