'use client'

import { useEffect, useMemo, useState } from 'react'
import { PricingCrud, FieldDef, ColumnDef, opts } from '@/components/cpq/PricingCrud'
import { cpqProductService, CPQProduct, ProductOption } from '@/services/cpq/cpq-product.service'
import { errorText } from '@/services/cpq/http'

const SELECTION = opts({ single: 'Pick one (radio)', dropdown: 'Pick one (dropdown)', multiple: 'Pick several', text: 'Free text', number: 'Quantity' })

const fields: FieldDef[] = [
  { key: 'optionGroupName', label: 'Option group', type: 'text', required: true, help: 'e.g. Cabinet material, Countertop' },
  { key: 'optionName', label: 'Option', type: 'text', required: true },
  { key: 'selectionType', label: 'Selection', type: 'select', options: SELECTION, required: true },
  { key: 'priceAdjustment', label: 'Price adjustment', type: 'number', required: true, help: 'Per unit for quantity options' },
  { key: 'priceAdjustmentType', label: 'Adjustment is', type: 'select', options: opts({ fixed: 'Fixed amount', percentage: '% of base price' }), required: true },
  { key: 'sortOrder', label: 'Sort order', type: 'number' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isRequired', label: 'Group is required', type: 'checkbox' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
]

const columns: ColumnDef[] = [
  { label: 'Group', render: (r) => r.optionGroupName },
  { label: 'Option', render: (r) => r.optionName },
  { label: 'Selection', render: (r) => SELECTION.find((s) => s.value === r.selectionType)?.label ?? r.selectionType },
  {
    label: 'Price impact',
    render: (r) => (r.priceAdjustmentType === 'percentage' ? `${Number(r.priceAdjustment)}%` : String(Number(r.priceAdjustment))),
  },
  { label: 'Required', render: (r) => (r.isRequired ? 'Yes' : 'No') },
]

export default function CPQProductsOptionsPage() {
  const [products, setProducts] = useState<CPQProduct[]>([])
  const [productId, setProductId] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('productId')
    cpqProductService
      .findAllProducts()
      .then((list) => {
        setProducts(list)
        setProductId(wanted && list.some((p) => p.id === wanted) ? wanted : list.find((p) => p.isConfigurable)?.id ?? list[0]?.id ?? '')
      })
      .catch((err) => setError(errorText(err, 'Could not load products')))
  }, [])

  const resource = useMemo(() => (productId ? cpqProductService.optionsOf(productId) : null), [productId])
  const product = products.find((p) => p.id === productId)

  const picker = (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white p-3 text-sm">
      <label htmlFor="opt-product" className="font-medium text-gray-700">
        Product
      </label>
      <select id="opt-product" value={productId} onChange={(e) => setProductId(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {p.sku} — {p.name}
            {p.isConfigurable ? '' : ' (not configurable)'}
          </option>
        ))}
      </select>
      {product && !product.isConfigurable && (
        <span className="text-xs text-amber-700">Mark the product configurable in the catalog to use these options in the configurator.</span>
      )}
      {error && <span className="text-red-700">{error}</span>}
    </div>
  )

  if (!resource)
    return (
      <div className="p-3">
        <h1 className="text-xl font-semibold text-gray-900">Product Options</h1>
        {picker}
        {!error && <p className="text-sm text-gray-500">Add a product to the catalog first.</p>}
      </div>
    )

  return (
    <PricingCrud<ProductOption>
      key={productId}
      title="Product Options"
      subtitle={`Configurable options and their price impact${product ? ` for ${product.name}` : ''}`}
      noun="option"
      resource={resource}
      fields={fields}
      columns={columns}
      defaults={{ selectionType: 'single', priceAdjustment: 0, priceAdjustmentType: 'fixed', sortOrder: 0, isRequired: false, isActive: true }}
      csvName={`cpq-options-${product?.sku ?? productId}`}
      search={(r) => `${r.optionGroupName} ${r.optionName} ${r.description ?? ''}`}
      rowLabel={(r) => `${r.optionGroupName}: ${r.optionName}`}
      toolbar={picker}
    />
  )
}
