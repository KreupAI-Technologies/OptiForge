'use client';

import { PricingCrud, FieldDef, ColumnDef, opts, dateRange } from '@/components/cpq/PricingCrud';
import { cpqPricingService, CustomerPricing } from '@/services/cpq/cpq-pricing.service';
import { companyCurrency } from '@/lib/currency';

const TYPES = opts({ discount_percentage: 'Discount %', fixed_price: 'Fixed price', cost_plus: 'Cost plus %' });

const fields: FieldDef[] = [
  { key: 'customerId', label: 'Customer', type: 'customer', nameKey: 'customerName', required: true },
  { key: 'productId', label: 'Product', type: 'product' },
  { key: 'productCategory', label: 'Product category', type: 'text' },
  { key: 'pricingType', label: 'Pricing type', type: 'select', options: TYPES, required: true },
  { key: 'value', label: 'Value', type: 'number', required: true },
  { key: 'currency', label: 'Currency', type: 'text' },
  { key: 'priority', label: 'Priority (lower wins)', type: 'number' },
  { key: 'effectiveFrom', label: 'Effective from', type: 'date' },
  { key: 'effectiveUntil', label: 'Effective until', type: 'date' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
];

const columns: ColumnDef[] = [
  { label: 'Customer', render: (r) => r.customerName || r.customerId },
  { label: 'Scope', render: (r) => r.productCategory || (r.productId ? `Product ${r.productId}` : 'All products') },
  { label: 'Type', render: (r) => TYPES.find((t) => t.value === r.pricingType)?.label ?? r.pricingType },
  {
    label: 'Value',
    render: (r) => (r.pricingType === 'fixed_price' ? `${r.currency ?? ''} ${Number(r.value)}`.trim() : `${Number(r.value)}%`),
  },
  { label: 'Priority', render: (r) => String(r.priority ?? '') },
  { label: 'Effective', render: (r) => dateRange(r.effectiveFrom, r.effectiveUntil) },
];

export default function CustomerPricingPage() {
  return (
    <PricingCrud<CustomerPricing>
      title="Customer Pricing"
      subtitle="Customer-specific prices and discounts applied ahead of list price"
      noun="customer price"
      resource={cpqPricingService.customerPricing}
      fields={fields}
      columns={columns}
      defaults={{ pricingType: 'discount_percentage', currency: companyCurrency(), priority: 100, isActive: true }}
      csvName="cpq-customer-pricing"
      search={(r) => `${r.customerName ?? ''} ${r.productCategory ?? ''} ${r.notes ?? ''}`}
      rowLabel={(r) => `Pricing for ${r.customerName || r.customerId}`}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Discounts', filter: (r) => r.pricingType === 'discount_percentage' },
        { label: 'Fixed prices', filter: (r) => r.pricingType === 'fixed_price' },
        { label: 'Cost plus', filter: (r) => r.pricingType === 'cost_plus' },
      ]}
      stats={[
        { label: 'Agreements', value: (rows) => rows.length },
        { label: 'Customers', value: (rows) => new Set(rows.map((r) => r.customerId)).size },
        { label: 'Active', value: (rows) => rows.filter((r) => r.isActive).length },
        { label: 'Inactive', value: (rows) => rows.filter((r) => !r.isActive).length },
      ]}
    />
  );
}
