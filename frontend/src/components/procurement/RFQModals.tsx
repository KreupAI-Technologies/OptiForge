"use client"

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState } from 'react'
import { X, Plus, CheckCircle, XCircle, FileText, Eye, Edit, Banknote, Users, Send, Download, GitCompare, Award, Clock, Target } from 'lucide-react'
import { exportToCsv } from '@/lib/export'
import { currentActorName } from '@/lib/current-actor';
import { compactMoney, companyCurrency, currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

// ==================== INTERFACES ====================

export interface RFQItem {
  itemId: string
  itemCode: string
  itemName: string
  description: string
  quantity: number
  uom: string
  specifications: string
  deliveryDate: string
  estimatedPrice?: number
}

export interface RFQData {
  id?: string
  rfqNumber: string
  title: string
  description: string
  type: 'RFQ' | 'RFP' | 'RFI'
  category: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  estimatedValue: number
  currency: string
  budgetCode?: string
  publishDate: string
  responseDeadline: string
  qaDeadline?: string
  evaluationPeriod: string
  awardTargetDate: string
  items: RFQItem[]
  invitedSuppliers: string[]
  openToAll: boolean
  evaluationCriteria: {
    priceWeight: number
    qualityWeight: number
    deliveryWeight: number
    technicalWeight: number
    serviceWeight: number
  }
  status: 'draft' | 'published' | 'bidding' | 'evaluation' | 'awarded' | 'cancelled'
  owner: string
  createdDate: string
  documents?: File[]
  termsAndConditions?: string
}

/** An RFQ as stored: the weights are absent when none were set. */
export type StoredRFQ = Omit<RFQData, 'evaluationCriteria'> & Partial<Pick<RFQData, 'evaluationCriteria'>>

export interface BidResponse {
  id: string
  rfqId: string
  supplier: string
  supplierCode: string
  submittedDate: string
  totalAmount: number
  leadTime: string
  score: number
  status: 'submitted' | 'under_review' | 'shortlisted' | 'rejected' | 'awarded'
  compliance: number
  technicalScore: number
  commercialScore: number
  items: Array<{
    itemId: string
    unitPrice: number
    totalPrice: number
    deliveryTime: string
    notes?: string
  }>
  documents?: Array<{
    name: string
    type: string
    size: string
  }>
}

export interface EvaluationData {
  bidId: string
  evaluator: string
  evaluationDate: string
  criteriaScores: {
    technical: number
    commercial: number
    quality: number
    delivery: number
    service: number
  }
  totalScore: number
  comments: string
  recommendation: 'award' | 'shortlist' | 'reject'
  conditionalApproval?: boolean
  conditions?: string
}

// ==================== CREATE RFQ MODAL ====================

interface CreateRFQModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: RFQData) => void
}

export const CreateRFQModal: React.FC<CreateRFQModalProps> = ({
  isOpen,
  onClose,
  onSubmit
}) => {
  const [currentStep, setCurrentStep] = useState(1)
  const [formData, setFormData] = useState<RFQData>({
    rfqNumber: `RFQ-${Date.now()}`,
    title: '',
    description: '',
    type: 'RFQ',
    category: '',
    priority: 'medium',
    estimatedValue: 0,
    currency: companyCurrency(),
    publishDate: '',
    responseDeadline: '',
    evaluationPeriod: '',
    awardTargetDate: '',
    items: [],
    invitedSuppliers: [],
    openToAll: false,
    evaluationCriteria: {
      priceWeight: 40,
      qualityWeight: 25,
      deliveryWeight: 20,
      technicalWeight: 10,
      serviceWeight: 5
    },
    status: 'draft',
    owner: currentActorName(),
    createdDate: new Date().toISOString().split('T')[0]
  })

  const [currentItem, setCurrentItem] = useState<RFQItem>({
    itemId: '',
    itemCode: '',
    itemName: '',
    description: '',
    quantity: 0,
    uom: '',
    specifications: '',
    deliveryDate: ''
  })

  const [currentSupplier, setCurrentSupplier] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const addItem = () => {
    if (!currentItem.itemName || currentItem.quantity <= 0) {
      setErrors({ item: 'Please fill in all item details' })
      return
    }

    setFormData({
      ...formData,
      items: [...formData.items, { ...currentItem, itemId: `ITEM-${Date.now()}` }]
    })
    setCurrentItem({
      itemId: '',
      itemCode: '',
      itemName: '',
      description: '',
      quantity: 0,
      uom: '',
      specifications: '',
      deliveryDate: ''
    })
    setErrors({})
  }

  const removeItem = (index: number) => {
    setFormData({
      ...formData,
      items: (formData.items ?? []).filter((_, i) => i !== index)
    })
  }

  const addSupplier = () => {
    if (!currentSupplier.trim()) return
    setFormData({
      ...formData,
      invitedSuppliers: [...formData.invitedSuppliers, currentSupplier]
    })
    setCurrentSupplier('')
  }

  const removeSupplier = (index: number) => {
    setFormData({
      ...formData,
      invitedSuppliers: (formData.invitedSuppliers ?? []).filter((_, i) => i !== index)
    })
  }

  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {}

    if (step === 1) {
      if (!formData.title) newErrors.title = 'Title is required'
      if (!formData.category) newErrors.category = 'Category is required'
      if (!formData.publishDate) newErrors.publishDate = 'Publish date is required'
      if (!formData.responseDeadline) newErrors.responseDeadline = 'Response deadline is required'
    } else if (step === 2) {
      if ((formData.items ?? []).length === 0) newErrors.items = 'Add at least one item'
    } else if (step === 3) {
      const totalWeight = Object.values(formData.evaluationCriteria).reduce((sum, val) => sum + val, 0)
      if (totalWeight !== 100) newErrors.criteria = `Weights must total 100% (currently ${totalWeight}%)`
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(currentStep + 1)
    }
  }

  const handleSubmit = () => {
    if (validateStep(4)) {
      onSubmit(formData)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <FileText className="w-4 h-4" />
            <div>
              <h2 className="text-base font-semibold">Create New {formData.type}</h2>
              <p className="text-sm opacity-90">{formData.rfqNumber}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-center gap-2 py-3 bg-gray-50 border-b">
          {[1, 2, 3, 4].map(step => (
            <div key={step} className={`flex items-center gap-2 ${currentStep >= step ? 'text-purple-600' : 'text-gray-400'}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= step ? 'bg-purple-600 text-white' : 'bg-gray-300'}`}>
                {step}
              </div>
              <span className="font-medium text-sm">
                {step === 1 ? 'Basic Info' : step === 2 ? 'Items' : step === 3 ? 'Evaluation' : 'Suppliers'}
              </span>
              {step < 4 && <div className="w-8 h-0.5 bg-gray-300 mx-2"></div>}
            </div>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3">
          {/* Step 1: Basic Information */}
          {currentStep === 1 && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Document Type</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="RFQ">RFQ - Request for Quotation</option>
                    <option value="RFP">RFP - Request for Proposal</option>
                    <option value="RFI">RFI - Request for Information</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                  <ListSelect list="priority_urgent"
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className={`w-full px-3 py-2 border rounded-lg ${
                      errors.title ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="e.g., Annual IT Infrastructure Upgrade"
                  />
                  {errors.title && <p className="text-red-500 text-xs mt-1">{errors.title}</p>}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Detailed description of requirements..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
                  <input
                    type="text"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className={`w-full px-3 py-2 border rounded-lg ${
                      errors.category ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="e.g., IT Services, Raw Materials"
                  />
                  {errors.category && <p className="text-red-500 text-xs mt-1">{errors.category}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Estimated Value</label>
                  <input
                    type="number"
                    value={formData.estimatedValue}
                    onChange={(e) => setFormData({ ...formData, estimatedValue: parseFloat(e.target.value) || 0 })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    min="0"
                    step="0.01"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Publish Date *</label>
                  <input
                    type="date"
                    value={formData.publishDate}
                    onChange={(e) => setFormData({ ...formData, publishDate: e.target.value })}
                    className={`w-full px-3 py-2 border rounded-lg ${
                      errors.publishDate ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                  {errors.publishDate && <p className="text-red-500 text-xs mt-1">{errors.publishDate}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Response Deadline *</label>
                  <input
                    type="date"
                    value={formData.responseDeadline}
                    onChange={(e) => setFormData({ ...formData, responseDeadline: e.target.value })}
                    className={`w-full px-3 py-2 border rounded-lg ${
                      errors.responseDeadline ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                  {errors.responseDeadline && <p className="text-red-500 text-xs mt-1">{errors.responseDeadline}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Award Target Date</label>
                  <input
                    type="date"
                    value={formData.awardTargetDate}
                    onChange={(e) => setFormData({ ...formData, awardTargetDate: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Budget Code</label>
                  <input
                    type="text"
                    value={formData.budgetCode || ''}
                    onChange={(e) => setFormData({ ...formData, budgetCode: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Items/Requirements */}
          {currentStep === 2 && (
            <div className="space-y-2">
              {/* Add Item Form */}
              <div className="border border-gray-300 rounded-lg p-3">
                <h4 className="font-semibold text-gray-700 mb-2">Add Item/Requirement</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Item Code</label>
                    <input
                      type="text"
                      value={currentItem.itemCode}
                      onChange={(e) => setCurrentItem({ ...currentItem, itemCode: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="ITEM-001"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Item Name</label>
                    <input
                      type="text"
                      value={currentItem.itemName}
                      onChange={(e) => setCurrentItem({ ...currentItem, itemName: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Item description"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                    <input
                      type="number"
                      value={currentItem.quantity}
                      onChange={(e) => setCurrentItem({ ...currentItem, quantity: parseFloat(e.target.value) || 0 })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      min="0"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">UOM</label>
                    <ListSelect list="units"
                      value={currentItem.uom}
                      onChange={(e) => setCurrentItem({ ...currentItem, uom: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Specifications</label>
                    <textarea
                      value={currentItem.specifications}
                      onChange={(e) => setCurrentItem({ ...currentItem, specifications: e.target.value })}
                      rows={2}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Technical specifications and requirements..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Required Delivery Date</label>
                    <input
                      type="date"
                      value={currentItem.deliveryDate}
                      onChange={(e) => setCurrentItem({ ...currentItem, deliveryDate: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                {errors.item && <p className="text-red-500 text-xs mb-2">{errors.item}</p>}

                <Button
                  variant="outline"
                  onClick={addItem}
                  className="w-full"
                >
                  <Plus />
                  Add Item
                </Button>
              </div>

              {/* Items List */}
              {(formData.items ?? []).length > 0 && (
                <div>
                  <h4 className="font-semibold text-gray-700 mb-2">Items ({(formData.items ?? []).length})</h4>
                  <div className="space-y-2">
                    {(formData.items ?? []).map((item, index) => (
                      <div key={index} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <h5 className="font-semibold text-gray-900">{item.itemName}</h5>
                            <p className="text-sm text-gray-500">{item.itemCode}</p>
                          </div>
                          <button onClick={() => removeItem(index)} className="text-red-600 hover:text-red-700">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-sm">
                          <div>
                            <p className="text-gray-600">Quantity:</p>
                            <p className="font-semibold">{item.quantity} {item.uom}</p>
                          </div>
                          <div>
                            <p className="text-gray-600">Delivery:</p>
                            <p className="font-semibold">{item.deliveryDate}</p>
                          </div>
                          <div>
                            <p className="text-gray-600">Specs:</p>
                            <p className="font-semibold text-xs">{item.specifications.substring(0, 30)}...</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {errors.items && <p className="text-red-500 text-xs">{errors.items}</p>}
            </div>
          )}

          {/* Step 3: Evaluation Criteria */}
          {currentStep === 3 && (
            <div className="space-y-2">
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 mb-2">
                <h4 className="font-semibold text-purple-900 mb-2">Evaluation Criteria Weights</h4>
                <p className="text-sm text-purple-700">Define how bids will be evaluated. Total must equal 100%.</p>
              </div>

              <div className="space-y-2">
                {[
                  { key: 'priceWeight', label: 'Price / Commercial', icon: Banknote },
                  { key: 'qualityWeight', label: 'Quality Standards', icon: Award },
                  { key: 'deliveryWeight', label: 'Delivery Time', icon: Clock },
                  { key: 'technicalWeight', label: 'Technical Capability', icon: Target },
                  { key: 'serviceWeight', label: 'Service & Support', icon: Users }
                ].map(({ key, label, icon: Icon }) => (
                  <div key={key}>
                    <div className="flex justify-between items-center mb-2">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-purple-600" />
                        <label className="text-sm font-medium text-gray-700">{label}</label>
                      </div>
                      <span className="text-base font-semibold text-purple-600">
                        {formData.evaluationCriteria[key as keyof typeof formData.evaluationCriteria]}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={formData.evaluationCriteria[key as keyof typeof formData.evaluationCriteria]}
                      onChange={(e) => setFormData({
                        ...formData,
                        evaluationCriteria: {
                          ...formData.evaluationCriteria,
                          [key]: parseInt(e.target.value)
                        }
                      })}
                      className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                    />
                  </div>
                ))}
              </div>

              <div className="bg-gray-100 border border-gray-300 rounded-lg p-3 mt-3">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-gray-700">Total Weight:</span>
                  <span className={`text-xl font-semibold ${
                    Object.values(formData.evaluationCriteria).reduce((sum, val) => sum + val, 0) === 100
                      ? 'text-green-600'
                      : 'text-red-600'
                  }`}>
                    {Object.values(formData.evaluationCriteria).reduce((sum, val) => sum + val, 0)}%
                  </span>
                </div>
              </div>

              {errors.criteria && <p className="text-red-500 text-xs">{errors.criteria}</p>}
            </div>
          )}

          {/* Step 4: Suppliers */}
          {currentStep === 4 && (
            <div className="space-y-2">
              <div className="flex items-center gap-3 mb-2">
                <input
                  type="checkbox"
                  checked={formData.openToAll}
                  onChange={(e) => setFormData({ ...formData, openToAll: e.target.checked })}
                  className="text-purple-600 rounded"
                />
                <label className="text-sm text-gray-700">Open to all qualified suppliers (public tender)</label>
              </div>

              {!formData.openToAll && (
                <>
                  {/* Add Supplier */}
                  <div className="border border-gray-300 rounded-lg p-3">
                    <h4 className="font-semibold text-gray-700 mb-2">Invite Suppliers</h4>
                    <div className="flex gap-3">
                      <input
                        type="text"
                        value={currentSupplier}
                        onChange={(e) => setCurrentSupplier(e.target.value)}
                        className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                        placeholder="Enter supplier name or code"
                        onKeyPress={(e) => e.key === 'Enter' && addSupplier()}
                      />
                      <Button
                        onClick={addSupplier}
                      >
                        <Plus />
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Suppliers List */}
                  {(formData.invitedSuppliers ?? []).length > 0 && (
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">
                        Invited Suppliers ({(formData.invitedSuppliers ?? []).length})
                      </h4>
                      <div className="space-y-2">
                        {(formData.invitedSuppliers ?? []).map((supplier, index) => (
                          <div key={index} className="flex justify-between items-center p-3 bg-gray-50 border border-gray-200 rounded-lg">
                            <span className="font-medium text-gray-900">{supplier}</span>
                            <button onClick={() => removeSupplier(index)} className="text-red-600 hover:text-red-700">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Summary */}
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 mt-3">
                <h4 className="font-semibold text-purple-900 mb-2">{formData.type} Summary</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-purple-700">Title:</p>
                    <p className="font-semibold text-gray-900">{formData.title || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-purple-700">Category:</p>
                    <p className="font-semibold text-gray-900">{formData.category || 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-purple-700">Items:</p>
                    <p className="font-semibold text-gray-900">{(formData.items ?? []).length}</p>
                  </div>
                  <div>
                    <p className="text-purple-700">Invited Suppliers:</p>
                    <p className="font-semibold text-gray-900">
                      {formData.openToAll ? 'Open to All' : (formData.invitedSuppliers ?? []).length}
                    </p>
                  </div>
                  <div>
                    <p className="text-purple-700">Response Deadline:</p>
                    <p className="font-semibold text-gray-900">{formData.responseDeadline}</p>
                  </div>
                  <div>
                    <p className="text-purple-700">Estimated Value:</p>
                    <p className="font-semibold text-gray-900">{currencySign(formData.currency)}{(formData.estimatedValue ?? 0).toLocaleString()}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t px-3 py-2 bg-gray-50 flex justify-between">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <div className="flex gap-3">
            {currentStep > 1 && (
              <Button
                variant="outline"
                onClick={() => setCurrentStep(currentStep - 1)}
              >
                Previous
              </Button>
            )}
            {currentStep < 4 ? (
              <Button
                onClick={handleNext}
              >
                Next
              </Button>
            ) : (
              <Button
                onClick={handleSubmit}
              >
                <CheckCircle />
                Create {formData.type}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== VIEW RFQ DETAILS MODAL ====================

interface ViewRFQDetailsModalProps {
  isOpen: boolean
  onClose: () => void
  rfq: StoredRFQ | null
  onEdit?: () => void
  onSend?: () => void
  onCancel?: () => void
}

export const ViewRFQDetailsModal: React.FC<ViewRFQDetailsModalProps> = ({
  isOpen,
  onClose,
  rfq,
  onEdit,
  onSend,
  onCancel
}) => {
  if (!isOpen || !rfq) return null

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'bg-gray-100 text-gray-700'
      case 'published': return 'bg-blue-100 text-blue-700'
      case 'bidding': return 'bg-green-100 text-green-700'
      case 'evaluation': return 'bg-yellow-100 text-yellow-700'
      case 'awarded': return 'bg-purple-100 text-purple-700'
      case 'cancelled': return 'bg-red-100 text-red-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Eye className="w-4 h-4" />
            <div>
              <h2 className="text-base font-semibold">{rfq.type} Details</h2>
              <p className="text-sm opacity-90">{rfq.rfqNumber}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="flex gap-3 mb-2">
            <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${getStatusColor(rfq.status)}`}>
              {(rfq.status ?? '').toUpperCase()}
            </span>
            <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-700">
              {rfq.type}
            </span>
            <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
              rfq.priority === 'urgent' ? 'bg-red-100 text-red-700' :
              rfq.priority === 'high' ? 'bg-orange-100 text-orange-700' :
              'bg-gray-100 text-gray-700'
            }`}>
              {(rfq.priority ?? '').toUpperCase()}
            </span>
          </div>

          <h3 className="text-sm font-semibold text-gray-900 mb-2">{rfq.title}</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-sm text-gray-600 mb-1">Category</p>
              <p className="text-base font-semibold text-gray-900">{rfq.category}</p>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-sm text-gray-600 mb-1">Estimated Value</p>
              <p className="text-base font-semibold text-gray-900">{rfq.currency} {(rfq.estimatedValue ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-sm text-gray-600 mb-1">Response Deadline</p>
              <p className="text-base font-semibold text-gray-900">{rfq.responseDeadline}</p>
            </div>
          </div>

          {rfq.description && (
            <div className="mb-2">
              <h4 className="font-semibold text-gray-700 mb-2">Description</h4>
              <p className="text-gray-600">{rfq.description}</p>
            </div>
          )}

          <div className="mb-2">
            <h4 className="font-semibold text-gray-700 mb-2">Items ({(rfq.items ?? []).length})</h4>
            <div className="overflow-x-auto">
              <DataGrid emptyText={null}>
                <thead>
                  <tr>
                    <th className="border border-gray-300">Item</th>
                    <th className="border border-gray-300 text-center">Quantity</th>
                    <th className="border border-gray-300">Specifications</th>
                    <th className="border border-gray-300 text-center">Delivery</th>
                  </tr>
                </thead>
                <tbody>
                  {(rfq.items ?? []).map((item, index) => (
                    <tr key={index}>
                      <td className="border border-gray-300">
                        <p className="font-semibold">{item.itemName}</p>
                        <p className="text-xs text-gray-500">{item.itemCode}</p>
                      </td>
                      <td className="border border-gray-300 text-center">{item.quantity} {item.uom}</td>
                      <td className="border border-gray-300">{item.specifications}</td>
                      <td className="border border-gray-300 text-center">{item.deliveryDate}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Evaluation Criteria</h4>
              {!rfq.evaluationCriteria ? (
                <p className="text-sm text-gray-600">No weights were set.</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Price / Commercial:</span>
                    <span className="font-semibold">{rfq.evaluationCriteria.priceWeight}%</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Quality Standards:</span>
                    <span className="font-semibold">{rfq.evaluationCriteria.qualityWeight}%</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Delivery Time:</span>
                    <span className="font-semibold">{rfq.evaluationCriteria.deliveryWeight}%</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Technical Capability:</span>
                    <span className="font-semibold">{rfq.evaluationCriteria.technicalWeight}%</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Service & Support:</span>
                    <span className="font-semibold">{rfq.evaluationCriteria.serviceWeight}%</span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Invited Suppliers</h4>
              {rfq.openToAll ? (
                <p className="text-sm text-gray-600">Open to all qualified suppliers</p>
              ) : (
                <div className="space-y-1">
                  {(rfq.invitedSuppliers ?? []).map((supplier, index) => (
                    <div key={index} className="text-sm text-gray-700">{supplier}</div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="border-t px-3 py-2 bg-gray-50 flex justify-between">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <div className="flex gap-3">
            {onEdit && rfq.status === 'draft' && (
              <Button onClick={onEdit}>
                <Edit />
                Edit
              </Button>
            )}
            {onSend && (rfq.status === 'draft' || rfq.status === 'published') && (
              <Button onClick={onSend}>
                <Send />
                Send to Suppliers
              </Button>
            )}
            {onCancel && rfq.status !== 'awarded' && rfq.status !== 'cancelled' && (
              <Button variant="destructive" onClick={onCancel}>
                <XCircle />
                Cancel {rfq.type}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== SEND RFQ TO SUPPLIERS MODAL ====================

interface SendRFQToSuppliersModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: any) => void
  rfq: RFQData | null
}

export const SendRFQToSuppliersModal: React.FC<SendRFQToSuppliersModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  rfq
}) => {
  const [formData, setFormData] = useState({
    sendEmail: true,
    sendPortalNotification: true,
    emailSubject: '',
    emailMessage: '',
    includeAttachments: true,
    requestReadConfirmation: true,
    setReminders: true,
    reminderDays: 3
  })

  const [errors, setErrors] = useState<Record<string, string>>({})

  React.useEffect(() => {
    if (rfq) {
      setFormData(prev => ({
        ...prev,
        emailSubject: `${rfq.type}: ${rfq.title}`,
        emailMessage: `Dear Supplier,\n\nYou are invited to submit a bid for the following ${rfq.type}:\n\nTitle: ${rfq.title}\nCategory: ${rfq.category}\nResponse Deadline: ${rfq.responseDeadline}\n\nPlease review the attached documents and submit your response through our supplier portal.\n\nBest regards,\n${rfq.owner}`
      }))
    }
  }, [rfq])

  const handleSubmit = () => {
    const newErrors: Record<string, string> = {}
    if (!formData.emailSubject) newErrors.emailSubject = 'Email subject is required'
    if (!formData.emailMessage) newErrors.emailMessage = 'Email message is required'

    setErrors(newErrors)
    if (Object.keys(newErrors).length === 0) {
      onSubmit(formData)
    }
  }

  if (!isOpen || !rfq) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Send className="w-4 h-4" />
            <div>
              <h2 className="text-base font-semibold">Send {rfq.type} to Suppliers</h2>
              <p className="text-sm opacity-90">{rfq.rfqNumber}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="font-semibold text-blue-900">Recipients</p>
            <p className="text-sm text-blue-700 mt-1">
              {rfq.openToAll ? 'All qualified suppliers in the portal' : `${(rfq.invitedSuppliers ?? []).length} invited suppliers`}
            </p>
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.sendEmail}
                onChange={(e) => setFormData({ ...formData, sendEmail: e.target.checked })}
                className="text-blue-500 rounded"
              />
              <span className="text-sm text-gray-700">Send email notification</span>
            </label>

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.sendPortalNotification}
                onChange={(e) => setFormData({ ...formData, sendPortalNotification: e.target.checked })}
                className="text-blue-500 rounded"
              />
              <span className="text-sm text-gray-700">Send supplier portal notification</span>
            </label>

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.includeAttachments}
                onChange={(e) => setFormData({ ...formData, includeAttachments: e.target.checked })}
                className="text-blue-500 rounded"
              />
              <span className="text-sm text-gray-700">Include all attachments and documents</span>
            </label>

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.requestReadConfirmation}
                onChange={(e) => setFormData({ ...formData, requestReadConfirmation: e.target.checked })}
                className="text-blue-500 rounded"
              />
              <span className="text-sm text-gray-700">Request read confirmation</span>
            </label>

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.setReminders}
                onChange={(e) => setFormData({ ...formData, setReminders: e.target.checked })}
                className="text-blue-500 rounded"
              />
              <span className="text-sm text-gray-700">Set automatic reminders</span>
            </label>
          </div>

          {formData.setReminders && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Send reminder (days before deadline)</label>
              <input
                type="number"
                value={formData.reminderDays}
                onChange={(e) => setFormData({ ...formData, reminderDays: parseInt(e.target.value) || 3 })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                min="1"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email Subject *</label>
            <input
              type="text"
              value={formData.emailSubject}
              onChange={(e) => setFormData({ ...formData, emailSubject: e.target.value })}
              className={`w-full px-3 py-2 border rounded-lg ${
                errors.emailSubject ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            {errors.emailSubject && <p className="text-red-500 text-xs mt-1">{errors.emailSubject}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email Message *</label>
            <textarea
              value={formData.emailMessage}
              onChange={(e) => setFormData({ ...formData, emailMessage: e.target.value })}
              rows={8}
              className={`w-full px-3 py-2 border rounded-lg ${
                errors.emailMessage ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            {errors.emailMessage && <p className="text-red-500 text-xs mt-1">{errors.emailMessage}</p>}
          </div>
        </div>

        <div className="border-t px-3 py-2 bg-gray-50 flex justify-between">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
          >
            <Send />
            Send to Suppliers
          </Button>
        </div>
      </div>
    </div>
  )
}

// ==================== COMPARE BIDS MODAL ====================

/** A bid as the RFQ screen lists it. */
export interface ComparedBid {
  id: string
  rfqNumber: string
  supplier: string
  submittedDate: string
  totalAmount: number
  status: string
  notes?: string
}

interface CompareBidsModalProps {
  isOpen: boolean
  onClose: () => void
  bids: ComparedBid[]
  money: (value: number) => string
}

export const CompareBidsModal: React.FC<CompareBidsModalProps> = ({ isOpen, onClose, bids, money }) => {
  if (!isOpen) return null

  const lowest = Math.min(...bids.map((b) => Number(b.totalAmount) || 0))
  const aboveLowest = (bid: ComparedBid) => (Number(bid.totalAmount) || 0) - lowest
  const rows: { label: string; value: (bid: ComparedBid) => React.ReactNode }[] = [
    { label: 'RFQ', value: (b) => b.rfqNumber },
    { label: 'Total Amount', value: (b) => <span className="font-semibold">{money(b.totalAmount)}</span> },
    {
      label: 'Above Lowest',
      value: (b) =>
        aboveLowest(b) === 0 ? (
          <span className="font-semibold text-green-700">Lowest</span>
        ) : (
          `+${money(aboveLowest(b))}${lowest > 0 ? ` (${((aboveLowest(b) / lowest) * 100).toFixed(1)}%)` : ''}`
        ),
    },
    { label: 'Submitted', value: (b) => b.submittedDate || '—' },
    { label: 'Status', value: (b) => (b.status ?? '').replace('_', ' ') },
    { label: 'Notes', value: (b) => b.notes || '—' },
  ]

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitCompare className="w-4 h-4" />
            <div>
              <h2 className="text-base font-semibold">Compare Bids</h2>
              <p className="text-sm opacity-90">{bids.length} bids side by side</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>

        <div className="flex-1 overflow-auto p-3">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th className="border border-gray-300">Supplier</th>
                {bids.map((bid) => (
                  <th key={bid.id} className="border border-gray-300 text-center">
                    {bid.supplier}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td className="border border-gray-300 font-semibold bg-gray-50">{row.label}</td>
                  {bids.map((bid) => (
                    <td key={bid.id} className="border border-gray-300 text-center">
                      {row.value(bid)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        <div className="border-t px-3 py-2 bg-gray-50 flex justify-between">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            onClick={() =>
              exportToCsv(
                'bid-comparison',
                bids.map((bid) => ({ ...bid, aboveLowest: aboveLowest(bid) })),
                [
                  { key: 'supplier', label: 'Supplier' },
                  { key: 'rfqNumber', label: 'RFQ' },
                  { key: 'totalAmount', label: 'Total Amount' },
                  { key: 'aboveLowest', label: 'Above Lowest' },
                  { key: 'submittedDate', label: 'Submitted' },
                  { key: 'status', label: 'Status' },
                  { key: 'notes', label: 'Notes' },
                ],
              )
            }
          >
            <Download />
            Export Comparison
          </Button>
        </div>
      </div>
    </div>
  )
}

// ==================== AWARD BID MODAL ====================

interface AwardBidModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: any) => void
  bid: BidResponse | null
  rfq: RFQData | null
}

export const AwardBidModal: React.FC<AwardBidModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  bid,
  rfq
}) => {
  const [formData, setFormData] = useState({
    awardDate: new Date().toISOString().split('T')[0],
    awardValue: bid?.totalAmount || 0,
    awardJustification: '',
    createPO: true,
    notifyWinner: true,
    notifyOthers: true,
    poNumber: `PO-${Date.now()}`,
    contractRequired: false,
    approvalRequired: true,
    approver: ''
  })

  const [errors, setErrors] = useState<Record<string, string>>({})

  React.useEffect(() => {
    if (bid) {
      setFormData(prev => ({ ...prev, awardValue: bid.totalAmount }))
    }
  }, [bid])

  const handleSubmit = () => {
    const newErrors: Record<string, string> = {}
    if (!formData.awardJustification) newErrors.awardJustification = 'Award justification is required'

    setErrors(newErrors)
    if (Object.keys(newErrors).length === 0) {
      onSubmit(formData)
    }
  }

  if (!isOpen || !bid || !rfq) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Award className="w-4 h-4" />
            <div>
              <h2 className="text-base font-semibold">Award {rfq.type}</h2>
              <p className="text-sm opacity-90">{rfq.rfqNumber}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
            <p className="font-semibold text-purple-900">Winning Supplier</p>
            <div className="grid grid-cols-2 gap-2 mt-2 text-sm">
              <div>
                <p className="text-purple-700">Supplier:</p>
                <p className="font-semibold text-gray-900">{bid.supplier}</p>
              </div>
              <div>
                <p className="text-purple-700">Total Amount:</p>
                <p className="font-semibold text-gray-900">{compactMoney(Number(bid.totalAmount) || 0)}</p>
              </div>
              <div>
                <p className="text-purple-700">Overall Score:</p>
                <p className="font-semibold text-green-600">{bid.score}/100</p>
              </div>
              <div>
                <p className="text-purple-700">Lead Time:</p>
                <p className="font-semibold text-gray-900">{bid.leadTime}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Award Date</label>
              <input
                type="date"
                value={formData.awardDate}
                onChange={(e) => setFormData({ ...formData, awardDate: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Award Value</label>
              <input
                type="number"
                value={formData.awardValue}
                onChange={(e) => setFormData({ ...formData, awardValue: parseFloat(e.target.value) || 0 })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                min="0"
                step="0.01"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Award Justification *</label>
            <textarea
              value={formData.awardJustification}
              onChange={(e) => setFormData({ ...formData, awardJustification: e.target.value })}
              rows={5}
              className={`w-full px-3 py-2 border rounded-lg ${
                errors.awardJustification ? 'border-red-500' : 'border-gray-300'
              }`}
              placeholder="Provide detailed justification for awarding to this supplier..."
            />
            {errors.awardJustification && <p className="text-red-500 text-xs mt-1">{errors.awardJustification}</p>}
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.createPO}
                onChange={(e) => setFormData({ ...formData, createPO: e.target.checked })}
                className="text-purple-500 rounded"
              />
              <span className="text-sm text-gray-700">Create Purchase Order automatically</span>
            </label>

            {formData.createPO && (
              <div className="ml-8">
                <label className="block text-sm font-medium text-gray-700 mb-1">PO Number</label>
                <input
                  type="text"
                  value={formData.poNumber}
                  onChange={(e) => setFormData({ ...formData, poNumber: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            )}

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.contractRequired}
                onChange={(e) => setFormData({ ...formData, contractRequired: e.target.checked })}
                className="text-purple-500 rounded"
              />
              <span className="text-sm text-gray-700">Contract execution required</span>
            </label>

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.notifyWinner}
                onChange={(e) => setFormData({ ...formData, notifyWinner: e.target.checked })}
                className="text-purple-500 rounded"
              />
              <span className="text-sm text-gray-700">Notify winning supplier</span>
            </label>

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.notifyOthers}
                onChange={(e) => setFormData({ ...formData, notifyOthers: e.target.checked })}
                className="text-purple-500 rounded"
              />
              <span className="text-sm text-gray-700">Send regret letters to unsuccessful bidders</span>
            </label>

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData.approvalRequired}
                onChange={(e) => setFormData({ ...formData, approvalRequired: e.target.checked })}
                className="text-purple-500 rounded"
              />
              <span className="text-sm text-gray-700">Requires approval before award</span>
            </label>

            {formData.approvalRequired && (
              <div className="ml-8">
                <label className="block text-sm font-medium text-gray-700 mb-1">Approver</label>
                <input
                  type="text"
                  value={formData.approver}
                  onChange={(e) => setFormData({ ...formData, approver: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter approver name"
                />
              </div>
            )}
          </div>
        </div>

        <div className="border-t px-3 py-2 bg-gray-50 flex justify-between">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
          >
            <Award />
            Award {rfq.type}
          </Button>
        </div>
      </div>
    </div>
  )
}

// ==================== EXPORT RFQ MODAL ====================

interface ExportRFQModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: any) => void
}

export const ExportRFQModal: React.FC<ExportRFQModalProps> = ({
  isOpen,
  onClose,
  onSubmit
}) => {
  const [formData, setFormData] = useState({
    format: 'excel',
    includeItems: true,
    includeBids: true,
    includeEvaluation: true,
    includeDocuments: false,
    dateRange: 'all',
    startDate: '',
    endDate: '',
    status: 'all',
    category: 'all'
  })

  const handleSubmit = () => {
    onSubmit(formData)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Download className="w-4 h-4" />
            <h2 className="text-base font-semibold">Export RFQ/RFP Data</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Export Format</label>
            <div className="grid grid-cols-3 gap-2">
              {['excel', 'pdf', 'csv'].map(format => (
                <button
                  key={format}
                  onClick={() => setFormData({ ...formData, format })}
                  className={`px-4 py-3 border-2 rounded-lg font-medium ${
                    formData.format === format
                      ? 'border-green-500 bg-green-50 text-green-700'
                      : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
                  }`}
                >
                  {format.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Include in Export</label>
            <div className="space-y-2">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={formData.includeItems}
                  onChange={(e) => setFormData({ ...formData, includeItems: e.target.checked })}
                  className="text-green-500 rounded"
                />
                <span className="text-sm text-gray-700">Item details and specifications</span>
              </label>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={formData.includeBids}
                  onChange={(e) => setFormData({ ...formData, includeBids: e.target.checked })}
                  className="text-green-500 rounded"
                />
                <span className="text-sm text-gray-700">Bid responses and pricing</span>
              </label>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={formData.includeEvaluation}
                  onChange={(e) => setFormData({ ...formData, includeEvaluation: e.target.checked })}
                  className="text-green-500 rounded"
                />
                <span className="text-sm text-gray-700">Evaluation scores and comments</span>
              </label>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={formData.includeDocuments}
                  onChange={(e) => setFormData({ ...formData, includeDocuments: e.target.checked })}
                  className="text-green-500 rounded"
                />
                <span className="text-sm text-gray-700">Attached documents (PDF only)</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date Range</label>
              <select
                value={formData.dateRange}
                onChange={(e) => setFormData({ ...formData, dateRange: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Time</option>
                <option value="month">This Month</option>
                <option value="quarter">This Quarter</option>
                <option value="year">This Year</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="bidding">Bidding</option>
                <option value="evaluation">Evaluation</option>
                <option value="awarded">Awarded</option>
              </select>
            </div>
          </div>
        </div>

        <div className="border-t px-3 py-2 bg-gray-50 flex justify-between">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
          >
            <Download />
            Export Data
          </Button>
        </div>
      </div>
    </div>
  )
}
