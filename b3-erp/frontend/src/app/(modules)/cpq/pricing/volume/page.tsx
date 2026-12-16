'use client';

import { PricingCrud, FieldDef, ColumnDef, opts, dateRange } from '@/components/cpq/PricingCrud';
import { cpqPricingService, VolumeDiscount, VolumeTier } from '@/services/cpq/cpq-pricing.service';

const fields: FieldDef[] = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'discountBasis', label: 'Basis', type: 'select', options: opts({ quantity: 'Quantity', value: 'Order value', weight: 'Weight' }), required: true },
  { key: 'productId', label: 'Product', type: 'product' },
  { key: 'productCategory', label: 'Product category', type: 'text' },
  {
    key: 'tiers',
    label: 'Tiers',
    type: 'rows',
    required: true,
    columns: [
      { key: 'minQuantity', label: 'From', type: 'number' },
      { key: 'maxQuantity', label: 'To', type: 'number' },
      { key: 'discountPercentage', label: 'Discount %', type: 'number' },
      { key: 'discountAmount', label: 'Discount amt', type: 'number' },
      { key: 'unitPrice', label: 'Unit price', type: 'number' },
    ],
    help: 'Leave "To" empty on the last tier. Give a discount %, a discount amount or a unit price per tier.',
  },
  { key: 'effectiveFrom', label: 'Effective from', type: 'date' },
  { key: 'effectiveUntil', label: 'Effective until', type: 'date' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isCumulative', label: 'Cumulative across orders', type: 'checkbox' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
];

const tierText = (t: VolumeTier) =>
  `${t.minQuantity}${t.maxQuantity ? `–${t.maxQuantity}` : '+'}: ${
    t.discountPercentage != null ? `${t.discountPercentage}%` : t.discountAmount != null ? `-${t.discountAmount}` : t.unitPrice != null ? `@${t.unitPrice}` : '—'
  }`;

const columns: ColumnDef[] = [
  { label: 'Name', render: (r) => r.name },
  { label: 'Basis', render: (r) => r.discountBasis },
  { label: 'Scope', render: (r) => r.productCategory || (r.productId ? `Product ${r.productId}` : 'All products') },
  { label: 'Tiers', render: (r) => (r.tiers ?? []).map(tierText).join('; ') },
  { label: 'Effective', render: (r) => dateRange(r.effectiveFrom, r.effectiveUntil) },
];

export default function VolumePricingPage() {
  return (
    <PricingCrud<VolumeDiscount>
      title="Volume Pricing"
      subtitle="Quantity, value and weight break discounts used by the pricing engine"
      noun="volume discount"
      resource={cpqPricingService.volumeDiscounts}
      fields={fields}
      columns={columns}
      defaults={{ discountBasis: 'quantity', tiers: [{ minQuantity: 1 }], isCumulative: false, isActive: true }}
      csvName="cpq-volume-discounts"
      search={(r) => `${r.name} ${r.productCategory ?? ''} ${r.description ?? ''}`}
      rowLabel={(r) => r.name}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Active', filter: (r) => r.isActive },
        { label: 'Inactive', filter: (r) => !r.isActive },
      ]}
      beforeSave={(d) => ({ ...d, tiers: [...(d.tiers ?? [])].sort((a, b) => a.minQuantity - b.minQuantity) })}
    />
  );
}
