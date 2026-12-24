'use client'

import { listStart } from '@/lib/option-lists';
import { useRouter } from 'next/navigation'
import { Copy, Settings2 } from 'lucide-react'
import { PricingCrud, FieldDef, ColumnDef } from '@/components/cpq/PricingCrud'
import { cpqProductService, CPQProduct } from '@/services/cpq/cpq-product.service'
import { companyCurrency } from '@/lib/currency';

const fields: FieldDef[] = [
  { key: 'sku', label: 'SKU', type: 'text', required: true },
  { key: 'name', label: 'Name', type: 'text', required: true },
  { key: 'category', label: 'Category', type: 'text', required: true },
  { key: 'subCategory', label: 'Sub-category', type: 'text' },
  { key: 'basePrice', label: 'Base price', type: 'number', required: true },
  { key: 'currency', label: 'Currency', type: 'text', required: true },
  { key: 'unit', label: 'Unit', type: 'text' },
  { key: 'leadTimeDays', label: 'Lead time (days)', type: 'number' },
  { key: 'manufacturerPartNumber', label: 'Manufacturer part no.', type: 'text' },
  { key: 'weight', label: 'Weight', type: 'number' },
  {
    key: 'specifications',
    label: 'Specifications',
    type: 'rows',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'value', label: 'Value' },
      { key: 'unit', label: 'Unit' },
    ],
  },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isConfigurable', label: 'Configurable (has options)', type: 'checkbox' },
  { key: 'isActive', label: 'Active (sellable)', type: 'checkbox' },
]

const inr = (v: unknown, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency || companyCurrency(), maximumFractionDigits: 2 }).format(Number(v) || 0)

const columns: ColumnDef[] = [
  { label: 'SKU', render: (r) => r.sku },
  { label: 'Name', render: (r) => r.name },
  { label: 'Category', render: (r) => [r.category, r.subCategory].filter(Boolean).join(' / ') },
  { label: 'Base price', render: (r) => inr(r.basePrice, r.currency), csv: (r) => Number(r.basePrice) },
  { label: 'Unit', render: (r) => r.unit ?? '' },
  { label: 'Lead time', render: (r) => (r.leadTimeDays != null ? `${r.leadTimeDays} d` : '—'), csv: (r) => r.leadTimeDays ?? '' },
  { label: 'Configurable', render: (r) => (r.isConfigurable ? 'Yes' : 'No') },
]

export default function CPQProductsCatalogPage() {
  const router = useRouter()
  return (
    <PricingCrud<CPQProduct>
      title="Product Catalog"
      subtitle="Products the CPQ engine can quote, price and configure"
      noun="product"
      resource={cpqProductService.products}
      fields={fields}
      columns={columns}
      defaults={{ currency: companyCurrency(), unit: listStart('units'), isActive: true, isConfigurable: false, specifications: [] }}
      csvName="cpq-product-catalog"
      search={(r) => `${r.sku} ${r.name} ${r.category} ${r.subCategory ?? ''}`}
      rowLabel={(r) => `${r.sku} ${r.name}`}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Active', filter: (r) => r.isActive },
        { label: 'Configurable', filter: (r) => r.isConfigurable },
        { label: 'Inactive', filter: (r) => !r.isActive },
      ]}
      stats={[
        { label: 'Products', value: (rows) => rows.length },
        { label: 'Active', value: (rows) => rows.filter((r) => r.isActive).length },
        { label: 'Configurable', value: (rows) => rows.filter((r) => r.isConfigurable).length },
        { label: 'Categories', value: (rows) => new Set(rows.map((r) => r.category)).size },
      ]}
      rowActions={(r) => [
        ...(r.isConfigurable
          ? [{ label: 'Configure options', icon: <Settings2 className="inline h-4 w-4" />, run: () => router.push(`/cpq/products/configurator?productId=${r.id}`) }]
          : []),
        {
          label: 'Duplicate',
          icon: <Copy className="inline h-4 w-4" />,
          done: `${r.sku} duplicated as an inactive copy`,
          run: () => {
            const { id: _id, companyId: _c, createdAt: _a, updatedAt: _u, createdBy: _b, ...rest } = r
            return cpqProductService.products.create({ ...rest, sku: `${r.sku}-COPY`, name: `${r.name} (Copy)`, isActive: false })
          },
        },
      ]}
    />
  )
}
