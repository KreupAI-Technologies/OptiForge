'use client'

import { PricingCrud, opts } from '@/components/cpq/PricingCrud'
import { recommendationColumns, recommendationFields, TryRecommendations } from '@/components/cpq/RecommendationRules'
import { guidedSellingCrud, RecommendationRule } from '@/services/cpq/cpq-guided-selling.service'

const TYPES = opts({ cross_sell: 'Cross-sell', up_sell: 'Up-sell', frequently_bought: 'Frequently bought together' })
const isCrossSell = (r: RecommendationRule) => TYPES.some((t) => t.value === r.recommendationType)

/** Cross-sell and up-sell rules of the recommendation engine. */
const resource = {
  ...guidedSellingCrud.recommendationRules,
  list: async () => (await guidedSellingCrud.recommendationRules.list()).filter(isCrossSell),
}

const rate = (num: number, den: number) => (den ? `${Math.round((num / den) * 1000) / 10}%` : '—')

export default function CrossSellPage() {
  return (
    <PricingCrud<RecommendationRule>
      title="Cross-sell & Up-sell"
      subtitle="Which products to offer alongside, or instead of, what is on the quote"
      noun="cross-sell rule"
      resource={resource}
      fields={recommendationFields(TYPES)}
      columns={[
        ...recommendationColumns,
        { label: 'Conversion', render: (r) => rate(Number(r.conversionCount ?? 0), Number(r.impressionCount ?? 0)) },
      ]}
      defaults={{ recommendationType: 'cross_sell', priority: 100, isActive: true, recommendedProducts: [{ priority: 1 }] }}
      csvName="cpq-cross-sell-rules"
      search={(r) => `${r.name} ${r.sourceProductCategory ?? ''} ${r.description ?? ''}`}
      rowLabel={(r) => `Rule ${r.name}`}
      tabs={[{ label: 'All', filter: () => true }, ...TYPES.map((t) => ({ label: t.label, filter: (r: RecommendationRule) => r.recommendationType === t.value }))]}
      stats={[
        { label: 'Rules', value: (rows) => rows.length },
        { label: 'Times shown', value: (rows) => rows.reduce((s, r) => s + Number(r.impressionCount ?? 0), 0) },
        { label: 'Clicked', value: (rows) => rows.reduce((s, r) => s + Number(r.clickCount ?? 0), 0) },
        { label: 'Converted', value: (rows) => rows.reduce((s, r) => s + Number(r.conversionCount ?? 0), 0) },
      ]}
      toolbar={<TryRecommendations />}
    />
  )
}
