'use client';

import React, { useEffect, useState } from 'react';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

export interface PickedCustomer {
  customerId: string;
  customerName: string;
}

/** CRM customer, or a typed name for someone not in the CRM. */
export function CustomerPicker({ value, onChange }: { value: PickedCustomer; onChange: (v: PickedCustomer) => void }) {
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  useEffect(() => {
    customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
  }, []);
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="text-sm">
        Customer
        <select className={input} value={value.customerId} onChange={(e) => onChange({ ...value, customerId: e.target.value })}>
          <option value="">Not in CRM (type the name)</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.customerName}
            </option>
          ))}
        </select>
      </label>
      {!value.customerId && (
        <label className="text-sm">
          Customer name
          <input className={input} value={value.customerName} onChange={(e) => onChange({ ...value, customerName: e.target.value })} />
        </label>
      )}
    </div>
  );
}

export const customerBody = (v: PickedCustomer) =>
  v.customerId ? { customerId: v.customerId } : { customerName: (v.customerName ?? '').trim() || undefined };
