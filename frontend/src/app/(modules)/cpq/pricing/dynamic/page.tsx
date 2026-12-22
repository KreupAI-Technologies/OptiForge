'use client';

import { dateTimeText } from '@/lib/date-text';
import { PricingCrud, FieldDef, ColumnDef, opts } from '@/components/cpq/PricingCrud';
import { cpqPricingService, DynamicPricingRule } from '@/services/cpq/cpq-pricing.service';

const STRATEGIES = opts({
  demand_based: 'Demand based',
  time_based: 'Time based',
  inventory_based: 'Inventory based',
  competitor_based: 'Competitor based',
  custom: 'Custom',
});

const fields: FieldDef[] = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'pricingStrategy', label: 'Strategy', type: 'select', options: STRATEGIES, required: true },
  { key: 'productId', label: 'Product', type: 'product' },
  { key: 'productCategory', label: 'Product category', type: 'text' },
  {
    key: 'rules',
    label: 'Adjustment steps',
    type: 'rows',
    required: true,
    columns: [
      { key: 'condition', label: 'Signal (e.g. stock_level)' },
      { key: 'operator', label: 'Operator', type: 'select', options: opts({ greater_than: '>', less_than: '<', equals: '=', between: 'between' }) },
      { key: 'value', label: 'Value' },
      { key: 'adjustment', label: 'Adjust by', type: 'number' },
      { key: 'adjustmentType', label: 'As', type: 'select', options: opts({ percentage: '%', fixed: 'Amount' }) },
    ],
  },
  { key: 'minPriceFloor', label: 'Price floor', type: 'number' },
  { key: 'maxPriceCeiling', label: 'Price ceiling', type: 'number' },
  { key: 'updateFrequencyMinutes', label: 'Re-evaluate every (minutes)', type: 'number' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
];

const columns: ColumnDef[] = [
  { label: 'Name', render: (r) => r.name },
  { label: 'Strategy', render: (r) => STRATEGIES.find((s) => s.value === r.pricingStrategy)?.label ?? r.pricingStrategy },
  { label: 'Scope', render: (r) => r.productCategory || (r.productId ? `Product ${r.productId}` : 'All products') },
  {
    label: 'Steps',
    render: (r) =>
      (Array.isArray(r.rules) ? r.rules : [])
        .map((s: any) => `${s.condition} ${s.operator} ${s.value} → ${s.adjustment}${s.adjustmentType === 'percentage' ? '%' : ''}`)
        .join('; '),
  },
  { label: 'Floor / ceiling', render: (r) => `${r.minPriceFloor ?? '—'} / ${r.maxPriceCeiling ?? '—'}` },
  { label: 'Last run', render: (r) => (r.lastExecutedAt ? dateTimeText(r.lastExecutedAt) : 'Never') },
];

export default function DynamicPricingPage() {
  return (
    <PricingCrud<DynamicPricingRule>
      title="Dynamic Pricing"
      subtitle="Demand, time, inventory and competitor driven price adjustments"
      noun="dynamic pricing rule"
      resource={cpqPricingService.dynamic}
      fields={fields}
      columns={columns}
      defaults={{ pricingStrategy: 'demand_based', rules: [{ adjustmentType: 'percentage' }], isActive: true }}
      csvName="cpq-dynamic-pricing"
      search={(r) => `${r.name} ${r.productCategory ?? ''} ${r.description ?? ''}`}
      rowLabel={(r) => r.name}
      tabs={[{ label: 'All', filter: () => true }, ...STRATEGIES.map((s) => ({ label: s.label, filter: (r: DynamicPricingRule) => r.pricingStrategy === s.value }))]}
      beforeSave={(d) => {
        if (d.minPriceFloor != null && d.maxPriceCeiling != null && d.minPriceFloor > d.maxPriceCeiling)
          throw new Error('The price floor is above the ceiling');
        return d;
      }}
    />
  );
}
