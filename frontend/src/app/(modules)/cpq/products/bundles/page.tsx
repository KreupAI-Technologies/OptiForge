'use client'

import { PricingCrud, FieldDef, ColumnDef, opts, dateRange } from '@/components/cpq/PricingCrud'
import { cpqProductService, ProductBundle } from '@/services/cpq/cpq-product.service'
import { companyCurrency } from '@/lib/currency';

const fields: FieldDef[] = [
  { key: 'bundleCode', label: 'Bundle code', type: 'text', required: true },
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'bundleType', label: 'Type', type: 'select', options: opts({ fixed: 'Fixed', configurable: 'Configurable', dynamic: 'Dynamic' }), required: true },
  { key: 'basePrice', label: 'Bundle base price', type: 'number', help: 'Leave 0 to price from the items' },
  { key: 'discountPercentage', label: 'Bundle discount %', type: 'number' },
  { key: 'currency', label: 'Currency', type: 'text' },
  { key: 'validFrom', label: 'Valid from', type: 'date' },
  { key: 'validUntil', label: 'Valid until', type: 'date' },
  {
    key: 'items',
    label: 'Items',
    type: 'rows',
    required: true,
    columns: [
      { key: 'productId', label: 'Product', type: 'product' },
      { key: 'quantity', label: 'Qty', type: 'number' },
      { key: 'itemDiscountPercentage', label: 'Item disc. %', type: 'number' },
      { key: 'isOptional', label: 'Optional', type: 'select', options: opts({ false: 'No', true: 'Yes' }) },
    ],
  },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
]

const columns: ColumnDef[] = [
  { label: 'Code', render: (r) => r.bundleCode },
  { label: 'Name', render: (r) => r.name },
  { label: 'Type', render: (r) => r.bundleType },
  { label: 'Base price', render: (r) => String(Number(r.basePrice ?? 0)) },
  { label: 'Discount', render: (r) => `${Number(r.discountPercentage ?? 0)}%` },
  { label: 'Valid', render: (r) => dateRange(r.validFrom, r.validUntil) },
]

/** Bundle items are edited with the bundle; the list loads them on edit. */
const resource = {
  ...cpqProductService.bundles,
  list: async () => {
    const bundles = await cpqProductService.bundles.list()
    return Promise.all(
      bundles.map(async (b) => ({
        ...b,
        items: (await cpqProductService.findBundleItems(b.id)).map((i) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          itemDiscountPercentage: i.itemDiscountPercentage != null ? Number(i.itemDiscountPercentage) : undefined,
          isOptional: String(!!i.isOptional),
        })),
      })),
    )
  },
}

export default function CPQProductsBundlesPage() {
  return (
    <PricingCrud<ProductBundle & { items?: unknown[] }>
      title="Product Bundles"
      subtitle="Packages of catalog products sold together at a bundle price"
      noun="bundle"
      resource={resource as never}
      fields={fields}
      columns={columns}
      defaults={{ bundleType: 'fixed', basePrice: 0, discountPercentage: 0, currency: companyCurrency(), isActive: true, items: [{ quantity: 1, isOptional: 'false' }] }}
      csvName="cpq-bundles"
      search={(r) => `${r.bundleCode} ${r.name} ${r.description ?? ''}`}
      rowLabel={(r) => `Bundle ${r.bundleCode}`}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Active', filter: (r) => r.isActive },
        { label: 'Inactive', filter: (r) => !r.isActive },
      ]}
      beforeSave={(d) => ({
        ...d,
        items: (d.items ?? []).map((i: Record<string, unknown>) => ({
          ...i,
          quantity: Number(i.quantity) || 1,
          isOptional: i.isOptional === 'true',
        })),
      })}
    />
  )
}
