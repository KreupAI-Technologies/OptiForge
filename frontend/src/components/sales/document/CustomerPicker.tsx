'use client';

import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import { DocCustomer } from './useSalesMasters';

/** Search-and-pick a customer from the CRM customer master. */
export default function CustomerPicker({
  customers,
  value,
  onChange,
}: {
  customers: DocCustomer[];
  value: DocCustomer | null;
  onChange: (c: DocCustomer | null) => void;
}) {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const q = term.trim().toLowerCase();
  const matches = customers
    .filter((c) => !q || [c.name, c.contactPerson, c.email, c.location].some((v) => v.toLowerCase().includes(q)))
    .slice(0, 30);

  if (value) {
    return (
      <div className="flex items-start justify-between rounded-lg border border-blue-200 bg-blue-50 p-3">
        <div className="text-sm">
          <p className="font-semibold text-gray-900">{value.name}</p>
          <p className="text-xs text-gray-600">{[value.contactPerson, value.email, value.phone].filter(Boolean).join(' · ')}</p>
          <p className="text-xs text-gray-500">{[value.location, value.region].filter(Boolean).join(', ')}</p>
          {value.salesBlock && <p className="text-xs font-semibold text-red-600 mt-1">This customer is blocked for sales.</p>}
        </div>
        <button type="button" onClick={() => onChange(null)} aria-label="Change customer" className="p-1 rounded hover:bg-white">
          <X className="w-4 h-4 text-gray-500" />
        </button>
      </div>
    );
  }
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
      <input
        value={term}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={customers.length ? 'Search customers…' : 'No customers yet: add them in CRM'}
        className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
      />
      {open && matches.length > 0 && (
        <div className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {matches.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => {
                onChange(c);
                setOpen(false);
                setTerm('');
              }}
              className="block w-full text-left px-3 py-2 hover:bg-blue-50 border-b border-gray-100 last:border-0"
            >
              <span className="block text-sm font-medium text-gray-900">{c.name}</span>
              <span className="block text-xs text-gray-500">{[c.contactPerson, c.email, c.location].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
