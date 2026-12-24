'use client';

import { percentOf } from '@/lib/date-text';
import { PricingCrud, FieldDef, ColumnDef, dateRange, pct } from '@/components/cpq/PricingCrud';
import { cpqPricingService, ContractPricing } from '@/services/cpq/cpq-pricing.service';
import { companyCurrency } from '@/lib/currency';

const fields: FieldDef[] = [
  { key: 'contractId', label: 'Contract', type: 'contract', required: true },
  { key: 'productId', label: 'Product', type: 'product' },
  { key: 'productCategory', label: 'Product category', type: 'text' },
  { key: 'contractPrice', label: 'Contract unit price', type: 'number', help: 'Or give a discount % below' },
  { key: 'discountPercentage', label: 'Discount %', type: 'number' },
  { key: 'currency', label: 'Currency', type: 'text' },
  { key: 'minQuantity', label: 'Min quantity', type: 'number' },
  { key: 'maxQuantity', label: 'Max quantity', type: 'number' },
  { key: 'committedVolume', label: 'Committed volume', type: 'number' },
  { key: 'startDate', label: 'Start date', type: 'date', required: true },
  { key: 'endDate', label: 'End date', type: 'date', required: true },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
];

const today = () => new Date().toISOString().slice(0, 10);
const utilisation = (r: ContractPricing) =>
  r.committedVolume ? `${percentOf(Number(r.utilizedVolume ?? 0), Number(r.committedVolume))}%` : '—';

const columns: ColumnDef[] = [
  { label: 'Contract', render: (r) => r.contractNumber },
  { label: 'Scope', render: (r) => r.productCategory || (r.productId ? `Product ${r.productId}` : 'All products') },
  {
    label: 'Price',
    render: (r) => (r.contractPrice != null ? `${r.currency ?? ''} ${Number(r.contractPrice)}`.trim() : pct(r.discountPercentage)),
  },
  { label: 'Volume used', render: (r) => `${Number(r.utilizedVolume ?? 0)} / ${r.committedVolume ?? '—'} (${utilisation(r as ContractPricing)})` },
  { label: 'Term', render: (r) => dateRange(r.startDate, r.endDate) },
];

export default function ContractPricingPage() {
  return (
    <PricingCrud<ContractPricing>
      title="Contract Pricing"
      subtitle="Negotiated prices tied to a CPQ contract; they win over every other price"
      noun="contract price"
      resource={cpqPricingService.contractPricing}
      fields={fields}
      columns={columns}
      defaults={{ currency: companyCurrency(), isActive: true }}
      csvName="cpq-contract-pricing"
      search={(r) => `${r.contractNumber} ${r.productCategory ?? ''}`}
      rowLabel={(r) => `Contract price ${r.contractNumber}`}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Current', filter: (r) => r.isActive && String(r.startDate).slice(0, 10) <= today() && String(r.endDate).slice(0, 10) >= today() },
        { label: 'Expired', filter: (r) => String(r.endDate).slice(0, 10) < today() },
        { label: 'Inactive', filter: (r) => !r.isActive },
      ]}
      beforeSave={(d) => {
        if (d.contractPrice == null && d.discountPercentage == null) throw new Error('Give a contract price or a discount %');
        return d;
      }}
    />
  );
}
