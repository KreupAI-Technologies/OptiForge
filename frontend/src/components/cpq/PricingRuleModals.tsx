'use client'

import { Button } from '@/components/ui/button';
import { useState } from 'react'
import { testRule } from './pricing-rule-eval'
import {
  X,
  Plus,
  Trash2,
  Save,
  Play,
  AlertCircle,
  CheckCircle,
  Code,
  Banknote,
  Percent,
  Calendar,
  Users,
  Package,
} from 'lucide-react'
import type {
  PricingRule,
  RuleType,
  RuleOperator,
  RuleAction,
  RuleCondition,
  RuleActionConfig
} from './PricingRulesEngine'
import { currentActorName } from '@/lib/current-actor';
import { currencySign } from '@/lib/currency';

interface CreateRuleModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (rule: Partial<PricingRule>) => void
}

interface EditRuleModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (rule: PricingRule) => void
  rule: PricingRule | null
}

interface TestRuleModalProps {
  isOpen: boolean
  onClose: () => void
  rule: PricingRule | null
}

export const CreateRuleModal: React.FC<CreateRuleModalProps> = ({ isOpen, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    type: 'discount' as RuleType,
    priority: 1,
    status: 'draft' as 'active' | 'inactive' | 'draft',
    validFrom: '',
    validTo: ''
  })

  const [conditions, setConditions] = useState<RuleCondition[]>([
    {
      id: 'cond-1',
      field: 'quantity',
      operator: 'greater_than' as RuleOperator,
      value: '',
      logicOperator: 'AND'
    }
  ])

  const [actions, setActions] = useState<RuleActionConfig[]>([
    {
      type: 'add_discount' as RuleAction,
      value: 0,
      applyTo: 'total_price'
    }
  ])

  const ruleTypes: { value: RuleType; label: string; icon: any }[] = [
    { value: 'discount', label: 'Discount Rule', icon: Percent },
    { value: 'markup', label: 'Markup Rule', icon: Banknote },
    { value: 'price_override', label: 'Price Override', icon: Code },
    { value: 'bundle', label: 'Bundle Pricing', icon: Package },
    { value: 'volume', label: 'Volume Discount', icon: Users },
    { value: 'time_based', label: 'Time-Based', icon: Calendar }
  ]

  const operators: RuleOperator[] = ['equals', 'greater_than', 'less_than', 'between', 'in', 'contains']
  const actionTypes: RuleAction[] = ['set_price', 'add_discount', 'multiply', 'add_amount', 'set_min', 'set_max']

  const handleAddCondition = () => {
    setConditions([
      ...conditions,
      {
        id: `cond-${conditions.length + 1}`,
        field: 'quantity',
        operator: 'greater_than',
        value: '',
        logicOperator: 'AND'
      }
    ])
  }

  const handleRemoveCondition = (id: string) => {
    if (conditions.length > 1) {
      setConditions(conditions.filter(c => c.id !== id))
    }
  }

  const handleConditionChange = (id: string, field: keyof RuleCondition, value: any) => {
    setConditions(conditions.map(c =>
      c.id === id ? { ...c, [field]: value } : c
    ))
  }

  const handleAddAction = () => {
    setActions([
      ...actions,
      {
        type: 'add_discount',
        value: 0,
        applyTo: 'total_price'
      }
    ])
  }

  const handleRemoveAction = (index: number) => {
    if (actions.length > 1) {
      setActions(actions.filter((_, i) => i !== index))
    }
  }

  const handleActionChange = (index: number, field: keyof RuleActionConfig, value: any) => {
    setActions(actions.map((a, i) =>
      i === index ? { ...a, [field]: value } : a
    ))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const newRule: Partial<PricingRule> = {
      ...formData,
      conditions,
      actions,
      createdBy: currentActorName(),
      createdAt: new Date().toISOString(),
      lastModified: new Date().toISOString(),
      executionCount: 0
    }

    onSave(newRule)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold">Create New Pricing Rule</h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-2">
          {/* Basic Info */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900 border-b pb-2">Basic Information</h3>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rule Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g., Volume Discount - 10% off"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rule Type *</label>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value as RuleType })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {ruleTypes.map(type => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={2}
                placeholder="Brief description of what this rule does..."
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Priority *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status *</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Valid From</label>
                <input
                  type="date"
                  value={formData.validFrom}
                  onChange={(e) => setFormData({ ...formData, validFrom: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Valid To</label>
                <input
                  type="date"
                  value={formData.validTo}
                  onChange={(e) => setFormData({ ...formData, validTo: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Conditions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-semibold text-gray-900">Conditions</h3>
              <Button
                size="sm"
                type="button"
                onClick={handleAddCondition}
              >
                <Plus />
                Add Condition
              </Button>
            </div>

            <div className="space-y-3">
              {conditions.map((condition, index) => (
                <div key={condition.id} className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                  {index > 0 && (
                    <div className="mb-3">
                      <select
                        value={condition.logicOperator}
                        onChange={(e) => handleConditionChange(condition.id, 'logicOperator', e.target.value)}
                        className="h-8 rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="AND">AND</option>
                        <option value="OR">OR</option>
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-12 gap-3 items-center">
                    <div className="col-span-4">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Field</label>
                      <select
                        value={condition.field}
                        onChange={(e) => handleConditionChange(condition.id, 'field', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="quantity">Quantity</option>
                        <option value="total_price">Total Price</option>
                        <option value="customer_segment">Customer Segment</option>
                        <option value="product_category">Product Category</option>
                        <option value="date">Date</option>
                        <option value="order_value">Order Value</option>
                      </select>
                    </div>

                    <div className="col-span-3">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Operator</label>
                      <select
                        value={condition.operator}
                        onChange={(e) => handleConditionChange(condition.id, 'operator', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        {operators.map(op => (
                          <option key={op} value={op}>{op.replace('_', ' ')}</option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-4">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Value</label>
                      <input
                        type="text"
                        value={condition.value}
                        onChange={(e) => handleConditionChange(condition.id, 'value', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="Enter value"
                      />
                    </div>

                    <div className="col-span-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        onClick={() => handleRemoveCondition(condition.id)}
                        disabled={conditions.length === 1}
                        className="text-red-700 mt-3"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-semibold text-gray-900">Actions</h3>
              <Button
                size="sm"
                type="button"
                onClick={handleAddAction}
              >
                <Plus />
                Add Action
              </Button>
            </div>

            <div className="space-y-3">
              {actions.map((action, index) => (
                <div key={index} className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                  <div className="grid grid-cols-12 gap-3 items-center">
                    <div className="col-span-4">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Action Type</label>
                      <select
                        value={action.type}
                        onChange={(e) => handleActionChange(index, 'type', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        {actionTypes.map(at => (
                          <option key={at} value={at}>{at.replace('_', ' ')}</option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-3">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Value</label>
                      <input
                        type="number"
                        value={action.value}
                        onChange={(e) => handleActionChange(index, 'value', parseFloat(e.target.value))}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        step="0.01"
                      />
                    </div>

                    <div className="col-span-4">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Apply To</label>
                      <select
                        value={action.applyTo}
                        onChange={(e) => handleActionChange(index, 'applyTo', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="total_price">Total Price</option>
                        <option value="unit_price">Unit Price</option>
                        <option value="subtotal">Subtotal</option>
                        <option value="specific_item">Specific Item</option>
                      </select>
                    </div>

                    <div className="col-span-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        onClick={() => handleRemoveAction(index)}
                        disabled={actions.length === 1}
                        className="text-red-700 mt-3"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end gap-3 pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
            >
              <Save />
              Create Rule
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export const EditRuleModal: React.FC<EditRuleModalProps> = ({ isOpen, onClose, onSave, rule }) => {
  const [formData, setFormData] = useState<PricingRule | null>(rule)

  if (!isOpen || !rule) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (formData) {
      onSave({
        ...formData,
        lastModified: new Date().toISOString()
      })
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div>
            <h2 className="text-base font-semibold">Edit Pricing Rule</h2>
            <p className="text-sm opacity-90 mt-1">{rule.name}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-3">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-2">
            <p className="text-sm text-blue-800">
              <strong>Note:</strong> This is a simplified edit modal. In production, this would include all fields similar to the Create modal with pre-filled data.
            </p>
          </div>

          <div className="space-y-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Rule Name</label>
              <input
                type="text"
                value={formData?.name || ''}
                onChange={(e) => setFormData(formData ? { ...formData, name: e.target.value } : null)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={formData?.description || ''}
                onChange={(e) => setFormData(formData ? { ...formData, description: e.target.value } : null)}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={3}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                <input
                  type="number"
                  value={formData?.priority || 1}
                  onChange={(e) => setFormData(formData ? { ...formData, priority: parseInt(e.target.value) } : null)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={formData?.status || 'draft'}
                  onChange={(e) => setFormData(formData ? { ...formData, status: e.target.value as any } : null)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 mt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
            >
              <Save />
              Save Changes
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export const TestRuleModal: React.FC<TestRuleModalProps> = ({ isOpen, onClose, rule }) => {
  const [testData, setTestData] = useState({
    quantity: 10,
    totalPrice: 1000,
    customerSegment: 'premium',
    productCategory: 'electronics',
    orderValue: 5000
  })

  const [testResult, setTestResult] = useState<{
    passed: boolean
    message: string
    calculations: { field: string; value: string }[]
  } | null>(null)

  const handleRunTest = () => {
    if (!rule) return

    // Evaluate the rule's own conditions and actions against the test values.
    const result = testRule(rule, testData)
    const failed = (result.checks ?? []).filter((c) => !c.matched).map((c) => `${c.condition.field} ${c.condition.operator} ${String(c.condition.value)}`)

    setTestResult({
      passed: result.matched,
      message: result.matched
        ? 'Rule conditions matched. These actions would be applied.'
        : `Rule conditions did not match${failed.length ? ` (${failed.join('; ')})` : ''}. No actions would be applied.`,
      calculations: [
        { field: 'Original Price', value: `${currencySign()}${(result.originalPrice ?? 0).toLocaleString()}` },
        { field: 'Final Price', value: `${currencySign()}${(result.finalPrice ?? 0).toLocaleString()}` },
        { field: result.difference >= 0 ? 'Savings' : 'Increase', value: `${currencySign()}${Math.abs(result.difference).toLocaleString()}` },
        ...result.checks.map((c) => ({ field: `Condition: ${c.condition.field} ${c.condition.operator} ${String(c.condition.value)}`, value: c.matched ? 'matches' : 'no match' })),
      ]
    })
  }

  if (!isOpen || !rule) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div>
            <h2 className="text-base font-semibold">Test Pricing Rule</h2>
            <p className="text-sm opacity-90 mt-1">{rule.name}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="p-3 space-y-3">
          {/* Rule Info */}
          <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Rule Configuration</h3>
            <div className="space-y-1 text-sm">
              <p><span className="font-medium">Type:</span> {rule.type}</p>
              <p><span className="font-medium">Priority:</span> {rule.priority}</p>
              <p><span className="font-medium">Status:</span> <span className={`inline-block px-2 py-1 rounded text-xs ${
                rule.status === 'active' ? 'bg-green-100 text-green-700' :
                rule.status === 'inactive' ? 'bg-gray-100 text-gray-700' :
                'bg-yellow-100 text-yellow-700'
              }`}>{(rule.status ?? '').toUpperCase()}</span></p>
            </div>
          </div>

          {/* Test Data Input */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">Test Data</h3>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                <input
                  type="number"
                  value={testData.quantity}
                  onChange={(e) => setTestData({ ...testData, quantity: parseInt(e.target.value) })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Total Price ({currencySign()})</label>
                <input
                  type="number"
                  value={testData.totalPrice}
                  onChange={(e) => setTestData({ ...testData, totalPrice: parseFloat(e.target.value) })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Customer Segment</label>
                <select
                  value={testData.customerSegment}
                  onChange={(e) => setTestData({ ...testData, customerSegment: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="standard">Standard</option>
                  <option value="premium">Premium</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Product Category</label>
                <select
                  value={testData.productCategory}
                  onChange={(e) => setTestData({ ...testData, productCategory: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="electronics">Electronics</option>
                  <option value="machinery">Machinery</option>
                  <option value="components">Components</option>
                  <option value="tools">Tools</option>
                </select>
              </div>
            </div>

            <Button
              onClick={handleRunTest}
              className="w-full"
            >
              <Play />
              Run Test
            </Button>
          </div>

          {/* Test Results */}
          {testResult && (
            <div className={`rounded-lg p-3 border-2 ${
              testResult.passed
                ? 'bg-green-50 border-green-200'
                : 'bg-red-50 border-red-200'
            }`}>
              <div className="flex items-start gap-3 mb-2">
                {testResult.passed ? (
                  <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0 mt-1" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-1" />
                )}
                <div>
                  <h4 className={`text-sm font-semibold ${
                    testResult.passed ? 'text-green-900' : 'text-red-900'
                  }`}>
                    {testResult.passed ? 'Test Passed' : 'Test Failed'}
                  </h4>
                  <p className={`text-sm ${
                    testResult.passed ? 'text-green-700' : 'text-red-700'
                  }`}>
                    {testResult.message}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h5 className="text-sm font-semibold text-gray-700">Calculations:</h5>
                <div className="bg-white rounded-lg p-3 space-y-2">
                  {(testResult.calculations ?? []).map((calc, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <span className="text-gray-600">{calc.field}:</span>
                      <span className="font-semibold text-gray-900">{calc.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-3 border-t">
          <Button
            variant="outline"
            onClick={onClose}
            className="w-full"
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}
