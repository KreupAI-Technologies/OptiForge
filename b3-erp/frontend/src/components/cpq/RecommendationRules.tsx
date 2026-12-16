'use client'

import { useEffect, useState } from 'react'
import { Lightbulb } from 'lucide-react'
import { FieldDef, ColumnDef, opts } from './PricingCrud'
import { guidedSellingCrud, ProductRecommendation } from '@/services/cpq/cpq-guided-selling.service'
import { cpqProductService, CPQProduct } from '@/services/cpq/cpq-product.service'
import { errorText } from '@/services/cpq/http'

/** Shared by the recommendations and cross-sell pages. */
export const RECOMMENDATION_TYPES = opts({
  cross_sell: 'Cross-sell',
  up_sell: 'Up-sell',
  frequently_bought: 'Frequently bought together',
  similar_products: 'Similar products',
  custom: 'Custom',
})

export const recommendationFields = (types = RECOMMENDATION_TYPES): FieldDef[] => [
  { key: 'name', label: 'Rule name', type: 'text', required: true },
  { key: 'recommendationType', label: 'Type', type: 'select', options: types, required: true },
  { key: 'sourceProductId', label: 'When the quote has', type: 'product' },
  { key: 'sourceProductCategory', label: 'Or any product in category', type: 'text' },
  {
    key: 'recommendedProducts',
    label: 'Recommend',
    type: 'rows',
    required: true,
    columns: [
      { key: 'productId', label: 'Product id' },
      { key: 'productName', label: 'Name' },
      { key: 'reason', label: 'Why' },
      { key: 'priority', label: 'Priority', type: 'number' },
      { key: 'discountOffer', label: 'Offer %', type: 'number' },
    ],
  },
  { key: 'priority', label: 'Rule priority', type: 'number' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
]

export const recommendationColumns: ColumnDef[] = [
  { label: 'Rule', render: (r) => r.name },
  { label: 'Type', render: (r) => RECOMMENDATION_TYPES.find((t) => t.value === r.recommendationType)?.label ?? r.recommendationType },
  { label: 'Trigger', render: (r) => r.sourceProductCategory || (r.sourceProductId ? `Product ${r.sourceProductId}` : 'Any') },
  { label: 'Recommends', render: (r) => (r.recommendedProducts ?? []).map((p: { productName?: string; productId: string }) => p.productName || p.productId).join(', ') },
  {
    label: 'Shown / clicked / won',
    render: (r) => `${r.impressionCount ?? 0} / ${r.clickCount ?? 0} / ${r.conversionCount ?? 0}`,
  },
]

/** Asks the engine what it recommends for a product. */
export function TryRecommendations() {
  const [products, setProducts] = useState<CPQProduct[]>([])
  const [productId, setProductId] = useState('')
  const [result, setResult] = useState<ProductRecommendation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    cpqProductService
      .findAllProducts({ isActive: true })
      .then(setProducts)
      .catch((err) => setError(errorText(err)))
  }, [])
  return (
    <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Lightbulb className="h-4 w-4 text-blue-700" />
        <select aria-label="Product" value={productId} onChange={(e) => setProductId(e.target.value)} className="rounded border border-gray-300 px-2 py-1.5">
          <option value="">Pick a product…</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!productId}
          onClick={async () => {
            setError(null)
            try {
              setResult(await guidedSellingCrud.productRecommendations(productId))
            } catch (err) {
              setError(errorText(err))
            }
          }}
          className="rounded-lg bg-blue-600 px-3 py-1.5 text-white disabled:opacity-50"
        >
          Show recommendations
        </button>
      </div>
      {error && <p className="mt-2 text-red-700">{error}</p>}
      {result && (
        <ul className="mt-2 list-disc pl-6 text-gray-800">
          {result.length === 0 && <li>No active rule recommends anything for this product.</li>}
          {result.map((r) => (
            <li key={r.productId}>
              {r.productName || r.productId}: {r.reason}
              {r.discountOffer ? ` (offer ${r.discountOffer}%)` : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

