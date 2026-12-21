'use client';

import { PricingCrud, FieldDef, ColumnDef, opts, dateRange } from '@/components/cpq/PricingCrud';
import { PromoCodeCheck } from '@/components/cpq/PriceCalculator';
import { cpqPricingService, PromotionalPricing } from '@/services/cpq/cpq-pricing.service';

const TYPES = opts({ percentage: 'Percentage off', fixed_amount: 'Fixed amount off', buy_x_get_y: 'Buy X get Y', bundle_discount: 'Bundle discount' });

const fields: FieldDef[] = [
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'promoCode', label: 'Promo code', type: 'text', required: true },
  { key: 'promotionType', label: 'Type', type: 'select', options: TYPES, required: true },
  { key: 'discountValue', label: 'Discount value', type: 'number', required: true },
  {
    key: 'buyXGetY',
    label: 'Buy X get Y',
    type: 'object',
    when: (d) => d.promotionType === 'buy_x_get_y',
    columns: [
      { key: 'buyQuantity', label: 'Buy qty', type: 'number' },
      { key: 'getQuantity', label: 'Get qty', type: 'number' },
      { key: 'getProductId', label: 'Free product id' },
      { key: 'discountOnGet', label: 'Discount on get %', type: 'number' },
    ],
  },
  { key: 'bundleId', label: 'Bundle id', type: 'text', when: (d) => d.promotionType === 'bundle_discount' },
  { key: 'productId', label: 'Product', type: 'product' },
  { key: 'productCategory', label: 'Product category', type: 'text' },
  { key: 'minimumOrderValue', label: 'Minimum order value', type: 'number' },
  { key: 'minimumQuantity', label: 'Minimum quantity', type: 'number' },
  { key: 'maxUsageCount', label: 'Usage limit', type: 'number' },
  { key: 'maxUsagePerCustomer', label: 'Limit per customer', type: 'number' },
  { key: 'eligibleChannels', label: 'Eligible channels', type: 'list', help: 'Comma separated; empty = all' },
  { key: 'eligibleCustomerIds', label: 'Eligible customer ids', type: 'list', help: 'Comma separated; empty = all' },
  { key: 'startDate', label: 'Start date', type: 'date', required: true },
  { key: 'endDate', label: 'End date', type: 'date', required: true },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isStackable', label: 'Stackable with other promotions', type: 'checkbox' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
];

const today = () => new Date().toISOString().slice(0, 10);
const d10 = (v?: string | null) => String(v ?? '').slice(0, 10);

const columns: ColumnDef[] = [
  { label: 'Code', render: (r) => r.promoCode },
  { label: 'Name', render: (r) => r.name },
  { label: 'Type', render: (r) => TYPES.find((t) => t.value === r.promotionType)?.label ?? r.promotionType },
  { label: 'Discount', render: (r) => (r.promotionType === 'percentage' ? `${Number(r.discountValue)}%` : String(Number(r.discountValue))) },
  { label: 'Usage', render: (r) => `${r.currentUsageCount ?? 0} / ${r.maxUsageCount ?? '∞'}` },
  { label: 'Runs', render: (r) => dateRange(r.startDate, r.endDate) },
];

export default function PromotionsPage() {
  return (
    <PricingCrud<PromotionalPricing>
      title="Promotions"
      subtitle="Promo codes and promotional discounts validated by the pricing engine"
      noun="promotion"
      resource={cpqPricingService.promotions}
      fields={fields}
      columns={columns}
      defaults={{ promotionType: 'percentage', isActive: true, isStackable: false, startDate: today() }}
      csvName="cpq-promotions"
      search={(r) => `${r.promoCode} ${r.name} ${r.description ?? ''}`}
      rowLabel={(r) => `Promotion ${r.promoCode}`}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Running', filter: (r) => r.isActive && d10(r.startDate) <= today() && d10(r.endDate) >= today() },
        { label: 'Scheduled', filter: (r) => d10(r.startDate) > today() },
        { label: 'Ended', filter: (r) => d10(r.endDate) < today() },
      ]}
      stats={[
        { label: 'Promotions', value: (rows) => rows.length },
        { label: 'Running', value: (rows) => rows.filter((r) => r.isActive && d10(r.startDate) <= today() && d10(r.endDate) >= today()).length },
        { label: 'Total redemptions', value: (rows) => rows.reduce((s, r) => s + Number(r.currentUsageCount ?? 0), 0) },
        { label: 'Stackable', value: (rows) => rows.filter((r) => r.isStackable).length },
      ]}
      beforeSave={(d) => ({ ...d, promoCode: String(d.promoCode ?? '').trim().toUpperCase() })}
      toolbar={<PromoCodeCheck />}
    />
  );
}
