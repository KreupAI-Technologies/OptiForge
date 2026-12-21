'use client'

import { useRouter } from 'next/navigation'
import { Play } from 'lucide-react'
import { PricingCrud, FieldDef, ColumnDef } from '@/components/cpq/PricingCrud'
import { guidedSellingCrud, SalesPlaybook } from '@/services/cpq/cpq-guided-selling.service'

const split = (v: unknown) =>
  String(v ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)

const fields: FieldDef[] = [
  { key: 'name', label: 'Playbook name', type: 'text', required: true },
  { key: 'industry', label: 'Industry', type: 'text' },
  { key: 'customerSegment', label: 'Customer segment', type: 'text' },
  { key: 'productCategory', label: 'Product category', type: 'text' },
  {
    key: 'stages',
    label: 'Stages',
    type: 'rows',
    required: true,
    columns: [
      { key: 'stageName', label: 'Stage' },
      { key: 'description', label: 'Description' },
      { key: 'objectives', label: 'Objectives (; separated)' },
      { key: 'exitCriteria', label: 'Exit criteria (; separated)' },
    ],
  },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
]

const columns: ColumnDef[] = [
  { label: 'Playbook', render: (r) => r.name },
  { label: 'Industry', render: (r) => r.industry ?? '' },
  { label: 'Segment', render: (r) => r.customerSegment ?? '' },
  { label: 'Stages', render: (r) => (r.stages ?? []).map((s: { stageName: string }) => s.stageName).join(' → ') },
  { label: 'Used', render: (r) => String(r.usageCount ?? 0) },
  { label: 'Success rate', render: (r) => (r.successRate != null ? `${Number(r.successRate)}%` : '—') },
]

/** Stage arrays are edited as '; '-separated text. */
const resource = {
  ...guidedSellingCrud.playbooks,
  list: async () =>
    (await guidedSellingCrud.playbooks.list()).map((p) => ({
      ...p,
      stages: (p.stages ?? []).map((s) => ({
        ...s,
        objectives: (s.objectives ?? []).join('; '),
        exitCriteria: (s.exitCriteria ?? []).join('; '),
      })),
    })),
}

export default function SalesPlaybooksPage() {
  const router = useRouter()
  return (
    <PricingCrud<SalesPlaybook>
      title="Sales Playbooks"
      subtitle="Stage-by-stage selling guides; using one records it and opens a new quote"
      noun="playbook"
      resource={resource as never}
      fields={fields}
      columns={columns}
      defaults={{ isActive: true, stages: [{ stageName: 'Discovery' }] }}
      csvName="cpq-playbooks"
      search={(r) => `${r.name} ${r.industry ?? ''} ${r.customerSegment ?? ''}`}
      rowLabel={(r) => `Playbook ${r.name}`}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Active', filter: (r) => r.isActive },
        { label: 'Archived', filter: (r) => !r.isActive },
      ]}
      stats={[
        { label: 'Playbooks', value: (rows) => rows.length },
        { label: 'Active', value: (rows) => rows.filter((r) => r.isActive).length },
        { label: 'Times used', value: (rows) => rows.reduce((s, r) => s + Number(r.usageCount ?? 0), 0) },
        { label: 'Industries', value: (rows) => new Set(rows.map((r) => r.industry).filter(Boolean)).size },
      ]}
      beforeSave={(d) => ({
        ...d,
        stages: (d.stages ?? []).map((s: Record<string, unknown>, i: number) => ({
          stageNumber: i + 1,
          stageName: String(s.stageName ?? ''),
          description: String(s.description ?? ''),
          objectives: split(s.objectives),
          exitCriteria: split(s.exitCriteria),
          suggestedContent: [],
        })),
      })}
      rowActions={(r) =>
        r.isActive
          ? [
              {
                label: 'Use playbook: start a quote',
                icon: <Play className="inline h-4 w-4" />,
                run: async () => {
                  await guidedSellingCrud.recordPlaybookUsage(r.id)
                  router.push('/cpq/quotes/create')
                },
              },
            ]
          : []
      }
    />
  )
}
