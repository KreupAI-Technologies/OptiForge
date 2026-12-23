'use client';

import { use } from 'react';
import {
  ACCOUNT_FIELDS,
  PartyAccountForm,
  type AccountField,
} from '@/components/finance/PartyAccountForm';
import { FinanceService } from '@/services/finance.service';

const FIELDS: AccountField[] = [
  { name: 'vendorName', label: 'Vendor', required: true },
  { name: 'vendorCode', label: 'Vendor Code' },
  { name: 'vendorCategory', label: 'Category' },
  { name: 'creditPeriod', label: 'Credit Period (days)', type: 'number' },
  ...ACCOUNT_FIELDS,
];

export default function EditVendorAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <PartyAccountForm
      key={id}
      title="Edit vendor account"
      backTo={`/finance/payables/view/${id}`}
      fields={FIELDS}
      load={() => FinanceService.getPayable(id)}
      save={(data) => FinanceService.updatePayable(id, data)}
    />
  );
}
