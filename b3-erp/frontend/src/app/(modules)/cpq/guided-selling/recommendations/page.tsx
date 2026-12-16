'use client'

import { PricingCrud } from '@/components/cpq/PricingCrud'
import { RECOMMENDATION_TYPES, recommendationColumns, recommendationFields, TryRecommendations } from '@/components/cpq/RecommendationRules'
import { guidedSellingCrud, RecommendationRule } from '@/services/cpq/cpq-guided-selling.service'

export default function RecommendationsPage() {
  return (
    <PricingCrud<RecommendationRule>
      title="Product Recommendations"
      subtitle="Rules that suggest products while a quote is built"
      noun="recommendation rule"
      resource={guidedSellingCrud.recommendationRules}
      fields={recommendationFields()}
      columns={recommendationColumns}
      defaults={{ recommendationType: 'cross_sell', priority: 100, isActive: true, recommendedProducts: [{ priority: 1 }] }}
      csvName="cpq-recommendation-rules"
      search={(r) => `${r.name} ${r.sourceProductCategory ?? ''} ${r.description ?? ''}`}
      rowLabel={(r) => `Rule ${r.name}`}
      tabs={[{ label: 'All', filter: () => true }, ...RECOMMENDATION_TYPES.map((t) => ({ label: t.label, filter: (r: RecommendationRule) => r.recommendationType === t.value }))]}
      toolbar={<TryRecommendations />}
    />
  )
}
