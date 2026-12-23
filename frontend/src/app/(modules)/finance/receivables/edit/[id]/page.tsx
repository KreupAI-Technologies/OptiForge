'use client';

import { use } from 'react';
import {
  ACCOUNT_FIELDS,
  PartyAccountForm,
  type AccountField,
} from '@/components/finance/PartyAccountForm';
import { FinanceService } from '@/services/finance.service';

const FIELDS: AccountField[] = [
  { name: 'customerName', label: 'Customer', required: true },
  { name: 'customerCode', label: 'Customer Code' },
  { name: 'customerCategory', label: 'Category' },
  {
    name: 'creditStatus',
    label: 'Credit Status',
    options: ['approved', 'on-watch', 'on-hold', 'suspended'],
  },
  { name: 'collectionAgent', label: 'Collection Agent' },
  { name: 'collectionPriority', label: 'Collection Priority', options: ['low', 'medium', 'high'] },
  ...ACCOUNT_FIELDS,
];

export default function EditCustomerAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <PartyAccountForm
      key={id}
      title="Edit customer account"
      backTo={`/finance/receivables/view/${id}`}
      fields={FIELDS}
      load={() => FinanceService.getReceivable(id)}
      save={(data) => FinanceService.updateReceivable(id, data)}
    />
  );
}
