'use client'

import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { costEstimateService, CostEstimateItem } from '@/services/estimation-cost-estimate.service'
import { ArrowLeft, Save, Plus, Trash2, Calculator } from 'lucide-react';
import { currencySign } from '@/lib/currency';

const companyId = 'default-company-id'

interface EstimateItem {
  id: string
  itemCode: string
  description: string
  category: string
  quantity: number
  unit: string
  rate: number
  amount: number
}

/** Estimate lines from the API as rows of this screen. */
function rowsFromItems(lines: CostEstimateItem[]): EstimateItem[] {
  return lines.map((l, i) => {
    const quantity = Number(l.quantity) || 0
    const rate = Number(l.unitCost) || 0
    return {
      id: l.id || `line-${i}`,
      itemCode: l.itemNumber || '',
      description: l.description || '',
      category: l.category || '',
      quantity,
      unit: l.unit || 'Unit',
      rate,
      amount: Number(l.totalCost) || quantity * rate,
    }
  })
}

export default function EditDraftPage() {
  // The document decides the sign; a new one follows the company.
  const [docCurrency, setDocCurrency] = useState<string>();
  const router = useRouter()
  const params = useParams()
  const draftId = params?.id as string

  const [projectName, setProjectName] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [category, setCategory] = useState('Modular Kitchen')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<EstimateItem[]>([])
  const [saving, setSaving] = useState(false)

  const categories = [
    'Modular Kitchen',
    'Commercial Kitchen',
    'Kitchen Renovation',
    'Builder Package',
    'Island Kitchen',
    'L-Shaped Kitchen',
    'Parallel Kitchen',
    'Compact Kitchen',
    'Institutional Kitchen'
  ]

  const units = ['Unit', 'Sq.Ft', 'Sq.M', 'R.M', 'Set', 'Nos', 'Kg', 'Lit']

  // Load draft data
  useEffect(() => {
    if (!draftId) return
    let mounted = true
    const load = async () => {
      try {
        const est = await costEstimateService.findOne(companyId, draftId)
        setDocCurrency((est as { currency?: string } | null)?.currency);
        if (!mounted || !est) return
        setProjectName(est.title || '')
        setCustomerName(est.customerName || '')
        setContactPerson(est.customerName || '')
        if (est.estimateType) setCategory(est.estimateType)
        setNotes(est.description || '')
        setItems(rowsFromItems(await costEstimateService.findItems(draftId)))
      } catch (err) {
        console.error('Failed to load draft:', err)
      }
    }
    load()
    return () => {
      mounted = false
    }
  }, [draftId])

  const handleAddItem = () => {
    const newItem: EstimateItem = {
      id: Date.now().toString(),
      itemCode: '',
      description: '',
      category: 'Base Cabinets',
      quantity: 1,
      unit: 'Unit',
      rate: 0,
      amount: 0
    }
    setItems([...items, newItem])
  }

  const handleRemoveItem = (id: string) => {
    setItems(items.filter(item => item.id !== id))
  }

  const updateItem = (id: string, field: keyof EstimateItem, value: string | number) => {
    setItems(items.map(item => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value }

        // Recalculate amount when quantity or rate changes
        if (field === 'quantity' || field === 'rate') {
          updatedItem.amount = updatedItem.quantity * updatedItem.rate
        }

        return updatedItem
      }
      return item
    }))
  }

  const calculateTotal = () => {
    return items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  }

  const calculateCompletion = () => {
    let totalFields = 4 // Basic fields: projectName, customerName, contactPerson, category
    let filledFields = 0

    if (projectName) filledFields++
    if (customerName) filledFields++
    if (contactPerson) filledFields++
    if (category) filledFields++

    if (items.length > 0) {
      totalFields += items.length * 4 // Each item has 4 key fields
      items.forEach(item => {
        if (item.itemCode) filledFields++
        if (item.description) filledFields++
        if (item.quantity > 0) filledFields++
        if (item.rate > 0) filledFields++
      })
    }

    return totalFields > 0 ? percentOf(filledFields, totalFields) : 0
  }

  const handleSaveDraft = async () => {
    if (saving) return
    setSaving(true)
    try {
      await costEstimateService.update(companyId, draftId, {
        title: projectName,
        customerName,
        description: notes,
        totalCost: calculateTotal(),
      })
      await costEstimateService.replaceItems(
        draftId,
        items.map((item) => ({
          itemNumber: item.itemCode,
          description: item.description,
          category: item.category,
          unit: item.unit,
          quantity: item.quantity,
          unitCost: item.rate,
          totalCost: item.amount,
        })),
      )
      router.push('/estimation/workflow/drafts')
    } catch (err) {
      console.error('Failed to update draft:', err)
      alert('Failed to save changes. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    router.push('/estimation/workflow/drafts')
  }

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-none bg-white border-b border-gray-200 px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={handleCancel}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Edit Estimate Draft</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-sm text-gray-600">
              Completion: <span className="font-semibold">{calculateCompletion()}%</span>
            </div>
            <Button
              onClick={handleSaveDraft}
              disabled={saving}
            >
              <Save />
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3">
        <div className="space-y-2">
          {/* Basic Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Basic Information
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Project Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g., Luxury Villa - Complete Kitchen Setup"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Prestige Constructions Pvt Ltd"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Contact Person <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="e.g., Mr. Rajesh Kumar"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Add any notes or comments about this estimate"
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Estimate Items */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                Estimate Items ({items.length})
              </h2>
              <Button
                onClick={handleAddItem}
              >
                <Plus />
                Add Item
              </Button>
            </div>

            {items.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="of-table">
                  <thead>
                    <tr>
                      <th>Item Code</th>
                      <th>Description</th>
                      <th>Category</th>
                      <th className="text-right">Qty</th>
                      <th className="text-center">Unit</th>
                      <th className="text-right">Rate</th>
                      <th className="text-right">Amount</th>
                      <th className="text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <input
                            type="text"
                            value={item.itemCode}
                            onChange={(e) => updateItem(item.id, 'itemCode', e.target.value)}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            placeholder="Code"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            placeholder="Description"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.category}
                            onChange={(e) => updateItem(item.id, 'category', e.target.value)}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            placeholder="Category"
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => updateItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                            className="h-8 w-20 text-right rounded border border-gray-300 px-2 text-sm"
                            min="0"
                          />
                        </td>
                        <td>
                          <select
                            value={item.unit}
                            onChange={(e) => updateItem(item.id, 'unit', e.target.value)}
                            className="h-8 w-20 rounded border border-gray-300 px-2 text-sm"
                          >
                            {units.map(u => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            value={item.rate}
                            onChange={(e) => updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                            className="h-8 w-24 text-right rounded border border-gray-300 px-2 text-sm"
                            min="0"
                          />
                        </td>
                        <td>
                          <div className="font-semibold text-gray-900 text-right">
                            {currencySign(docCurrency)}{(item.amount ?? 0).toLocaleString()}
                          </div>
                        </td>
                        <td className="text-center">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-red-700 h-7 w-7"
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                    <tr>
                      <td colSpan={6} className="font-semibold text-gray-900 text-right">
                        Total Estimated Value:
                      </td>
                      <td className="font-semibold text-blue-600 text-right">
                        {currencySign(docCurrency)}{calculateTotal().toLocaleString()}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="text-center py-6 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                <Calculator className="h-5 w-5 text-gray-400 mb-3" />
                <p className="text-gray-600 font-medium mb-2">No items added yet</p>
                <p className="text-sm text-gray-500 mb-2">Start by adding items to your estimate</p>
                <Button
                  onClick={handleAddItem}
                >
                  <Plus />
                  Add First Item
                </Button>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pb-3">
            <Button
              variant="outline"
              onClick={handleCancel}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveDraft}
              disabled={saving}
            >
              <Save />
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
