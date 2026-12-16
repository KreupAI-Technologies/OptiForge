'use client';

import { PricingCrud, FieldDef, ColumnDef, opts, dateRange } from '@/components/cpq/PricingCrud';
import { PriceCalculator } from '@/components/cpq/PriceCalculator';
import { cpqPricingService, PricingRule } from '@/services/cpq/cpq-pricing.service';

const RULE_TYPES = opts({ markup: 'Markup', markdown: 'Markdown', fixed_price: 'Fixed price', formula: 'Formula', tiered: 'Tiered' });
const APPLY_TO = opts({ global: 'All sales', product: 'Product', category: 'Category', customer: 'Customer', channel: 'Channel' });

const fields: FieldDef[] = [
  { key: 'name', label: 'Rule name', type: 'text', required: true },
  { key: 'ruleType', label: 'Rule type', type: 'select', options: RULE_TYPES, required: true },
  { key: 'applyTo', label: 'Applies to', type: 'select', options: APPLY_TO, required: true },
  {
    key: 'targetId',
    label: 'Target (product id, category, customer id or channel)',
    type: 'text',
    when: (d) => d.applyTo && d.applyTo !== 'global',
  },
  { key: 'value', label: 'Value', type: 'number', required: true, when: (d) => d.ruleType !== 'formula' },
  { key: 'valueType', label: 'Value is', type: 'select', options: opts({ percentage: 'Percentage', fixed: 'Fixed amount' }), required: true },
  { key: 'formula', label: 'Formula', type: 'text', when: (d) => d.ruleType === 'formula', help: 'e.g. basePrice * 1.1' },
  { key: 'priority', label: 'Priority (lower runs first)', type: 'number' },
  { key: 'effectiveFrom', label: 'Effective from', type: 'date' },
  { key: 'effectiveUntil', label: 'Effective until', type: 'date' },
  {
    key: 'conditions',
    label: 'Conditions',
    type: 'rows',
    columns: [
      { key: 'field', label: 'Field' },
      { key: 'operator', label: 'Operator', type: 'select', options: opts({ equals: '=', not_equals: '≠', greater_than: '>', less_than: '<', in: 'in' }) },
      { key: 'value', label: 'Value' },
    ],
    help: 'All conditions must hold for the rule to apply.',
  },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
];

const label = (list: { value: string; label: string }[], v: string) => list.find((o) => o.value === v)?.label ?? v;

const columns: ColumnDef[] = [
  { label: 'Rule', render: (r) => r.name },
  { label: 'Type', render: (r) => label(RULE_TYPES, r.ruleType) },
  { label: 'Applies to', render: (r) => `${label(APPLY_TO, r.applyTo)}${r.targetId ? `: ${r.targetId}` : ''}` },
  {
    label: 'Adjustment',
    render: (r) => (r.ruleType === 'formula' ? r.formula ?? '' : r.valueType === 'percentage' ? `${Number(r.value)}%` : String(Number(r.value))),
  },
  { label: 'Priority', render: (r) => String(r.priority ?? '') },
  { label: 'Effective', render: (r) => dateRange(r.effectiveFrom, r.effectiveUntil) },
];

export default function PricingRulesPage() {
  return (
    <PricingCrud<PricingRule>
      title="Pricing Rules"
      subtitle="Markups, markdowns, fixed prices and formulas applied by the pricing engine"
      noun="pricing rule"
      resource={cpqPricingService.rules}
      fields={fields}
      columns={columns}
      defaults={{ ruleType: 'markup', applyTo: 'global', valueType: 'percentage', priority: 100, isActive: true, conditions: [] }}
      csvName="cpq-pricing-rules"
      search={(r) => `${r.name} ${r.description ?? ''} ${r.targetId ?? ''}`}
      rowLabel={(r) => r.name}
      tabs={[
        { label: 'All', filter: () => true },
        { label: 'Active', filter: (r) => r.isActive },
        { label: 'Inactive', filter: (r) => !r.isActive },
      ]}
      stats={[
        { label: 'Rules', value: (rows) => rows.length },
        { label: 'Active', value: (rows) => rows.filter((r) => r.isActive).length },
        { label: 'Markups', value: (rows) => rows.filter((r) => r.ruleType === 'markup').length },
        { label: 'Markdowns', value: (rows) => rows.filter((r) => r.ruleType === 'markdown').length },
      ]}
      toolbar={<PriceCalculator />}
    />
  );
}
