'use client'

import { PricingCrud, FieldDef, ColumnDef, opts } from '@/components/cpq/PricingCrud'
import { cpqCompatibilityService, CPQCompatibilityEntry } from '@/services/cpq/cpq-orphans.service'

const SEVERITY = opts({ critical: 'Critical', warning: 'Warning', info: 'Info' })

const fields: FieldDef[] = [
  { key: 'product1', label: 'Product / family', type: 'text', required: true },
  { key: 'product2', label: 'With product / family', type: 'text', required: true },
  { key: 'compatible', label: 'Compatible', type: 'checkbox' },
  { key: 'severity', label: 'Severity', type: 'select', options: SEVERITY },
  { key: 'reason', label: 'Reason', type: 'textarea' },
]

const columns: ColumnDef[] = [
  { label: 'Product', render: (r) => r.product1 },
  { label: 'With', render: (r) => r.product2 },
  {
    label: 'Compatible',
    render: (r) => (
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.compatible ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
        {r.compatible ? 'Compatible' : 'Not compatible'}
      </span>
    ),
    csv: (r) => (r.compatible ? 'yes' : 'no'),
  },
  { label: 'Severity', render: (r) => r.severity ?? '' },
  { label: 'Reason', render: (r) => r.reason ?? '' },
]

type Entry = CPQCompatibilityEntry & { isActive?: boolean }

export default function CPQProductsCompatibilityPage() {
  return (
    <PricingCrud<Entry>
      title="Compatibility Matrix"
      subtitle="Which products and families can and cannot be sold together"
      noun="compatibility rule"
      resource={cpqCompatibilityService}
      fields={fields}
      columns={columns}
      defaults={{ compatible: true, severity: 'info' }}
      csvName="cpq-compatibility-matrix"
      search={(r) => `${r.product1} ${r.product2} ${r.reason ?? ''}`}
      rowLabel={(r) => `${r.product1} / ${r.product2}`}
      noActive
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Incompatible', filter: (r) => !r.compatible },
        { label: 'Compatible', filter: (r) => r.compatible },
        { label: 'Critical', filter: (r) => r.severity === 'critical' },
      ]}
      stats={[
        { label: 'Rules', value: (rows) => rows.length },
        { label: 'Compatible', value: (rows) => rows.filter((r) => r.compatible).length },
        { label: 'Incompatible', value: (rows) => rows.filter((r) => !r.compatible).length },
        { label: 'Products covered', value: (rows) => new Set(rows.flatMap((r) => [r.product1, r.product2])).size },
      ]}
    />
  )
}
