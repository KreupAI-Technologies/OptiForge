'use client'

import { Button } from '@/components/ui/button';
import React, { useState } from 'react'
import {
  X,
  Share2,
  MessageCircle,
  Users,
  Calendar,
  Upload,
  Plus,
  Trash2,
  Bell,
  Clock,
  TrendingUp,
  DollarSign,
  Target,
  Search,
  Send,
  Paperclip,
  Image,
  Save,
  Download,
  Edit3,
  CheckCircle,
  AlertCircle,
  Globe,
  Phone,
  Video,
  Shield,
} from 'lucide-react';

// ========================
// Type Definitions
// ========================

export interface SupplierData {
  id: string
  name: string
  contact: string
  email: string
  phone?: string
  status: 'active' | 'inactive' | 'pending'
  tier?: 'strategic' | 'preferred' | 'approved'
  rating?: number
}

export interface ForecastData {
  product: string
  quantity: number
  period: string
  notes?: string
}

export interface QuoteRequest {
  items: Array<{
    description: string
    quantity: number
    targetPrice?: number
  }>
  deadline: string
  requirements?: string
}

// ========================
// 1. Share Forecast Modal
// ========================

interface ShareForecastModalProps {
  isOpen: boolean
  onClose: () => void
  supplier?: SupplierData
  onSubmit: (data: any) => void
}

export function ShareForecastModal({ isOpen, onClose, supplier, onSubmit }: ShareForecastModalProps) {
  const [selectedSuppliers, setSelectedSuppliers] = useState<string[]>(supplier ? [supplier.id] : [])
  const [forecastPeriod, setForecastPeriod] = useState('Q1-2025')
  const [forecastType, setForecastType] = useState('demand')
  const [includeHistorical, setIncludeHistorical] = useState(true)
  const [shareConfidential, setShareConfidential] = useState(false)
  const [forecastItems, setForecastItems] = useState([
    { product: '', quantity: '', unit: 'units', period: 'monthly' }
  ])
  const [message, setMessage] = useState('')
  const [notifySuppliers, setNotifySuppliers] = useState(true)

  if (!isOpen) return null

  const handleAddItem = () => {
    setForecastItems([...forecastItems, { product: '', quantity: '', unit: 'units', period: 'monthly' }])
  }

  const handleRemoveItem = (index: number) => {
    setForecastItems(forecastItems.filter((_, i) => i !== index))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      suppliers: selectedSuppliers,
      period: forecastPeriod,
      type: forecastType,
      items: forecastItems,
      includeHistorical,
      shareConfidential,
      message,
      notifySuppliers
    })
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Share2 className="w-4 h-4" />
              <div>
                <h2 className="text-base font-semibold">Share Forecast with Suppliers</h2>
                <p className="text-gray-600 text-sm mt-1">
                  {supplier ? `Sharing with ${supplier.name}` : 'Share demand forecast for better planning'}
                </p>
              </div>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg transition">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          {/* Forecast Configuration */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              Forecast Configuration
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Forecast Period *
                </label>
                <select
                  value={forecastPeriod}
                  onChange={(e) => setForecastPeriod(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                >
                  <option value="Q1-2025">Q1 2025</option>
                  <option value="Q2-2025">Q2 2025</option>
                  <option value="H1-2025">H1 2025</option>
                  <option value="2025">Full Year 2025</option>
                  <option value="custom">Custom Period</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Forecast Type
                </label>
                <select
                  value={forecastType}
                  onChange={(e) => setForecastType(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="demand">Demand Forecast</option>
                  <option value="capacity">Capacity Planning</option>
                  <option value="procurement">Procurement Schedule</option>
                  <option value="inventory">Inventory Planning</option>
                </select>
              </div>
            </div>
          </div>

          {/* Forecast Items */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                Forecast Items
              </h3>
              <button
                type="button"
                onClick={handleAddItem}
                className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add Item
              </button>
            </div>

            {forecastItems.map((item, index) => (
              <div key={index} className="flex items-center gap-2 bg-white p-3 rounded-lg">
                <input
                  type="text"
                  value={item.product}
                  onChange={(e) => {
                    const newItems = [...forecastItems]
                    newItems[index].product = e.target.value
                    setForecastItems(newItems)
                  }}
                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                  placeholder="Product/Part Number"
                  required
                />
                <input
                  type="number"
                  value={item.quantity}
                  onChange={(e) => {
                    const newItems = [...forecastItems]
                    newItems[index].quantity = e.target.value
                    setForecastItems(newItems)
                  }}
                  className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
                  placeholder="Quantity"
                  required
                />
                <select
                  value={item.period}
                  onChange={(e) => {
                    const newItems = [...forecastItems]
                    newItems[index].period = e.target.value
                    setForecastItems(newItems)
                  }}
                  className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                  <option value="quarterly">Quarterly</option>
                </select>
                {forecastItems.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    type="button"
                    onClick={() => handleRemoveItem(index)}
                    className="text-red-700"
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            ))}
          </div>

          {/* Additional Options */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-3">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              Sharing Options
            </h3>
            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeHistorical}
                  onChange={(e) => setIncludeHistorical(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <TrendingUp className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-700">Include historical data for context</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={shareConfidential}
                  onChange={(e) => setShareConfidential(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <Shield className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-700">Mark as confidential (requires NDA)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={notifySuppliers}
                  onChange={(e) => setNotifySuppliers(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <Bell className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-700">Send notification to suppliers</span>
              </label>
            </div>
          </div>

          {/* Message */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              Message to Suppliers
            </h3>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              rows={4}
              placeholder="Add a message to explain the forecast context, assumptions, or requests..."
            />
          </div>

          {/* Footer */}
          <div className="flex justify-between items-center pt-3 border-t">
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
              <Share2 />
              Share Forecast
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ========================
// 2. Request Quotes Modal
// ========================

interface RequestQuotesModalProps {
  isOpen: boolean
  onClose: () => void
  supplier?: SupplierData
  onSubmit: (data: any) => void
}

export function RequestQuotesModal({ isOpen, onClose, supplier, onSubmit }: RequestQuotesModalProps) {
  const [selectedSuppliers, setSelectedSuppliers] = useState<string[]>(supplier ? [supplier.id] : [])
  const [rfqTitle, setRfqTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [quoteItems, setQuoteItems] = useState([
    { description: '', quantity: '', unit: 'each', targetPrice: '' }
  ])
  const [requirements, setRequirements] = useState('')
  const [attachments, setAttachments] = useState<string[]>([])
  const [paymentTerms, setPaymentTerms] = useState('net30')
  const [deliveryRequired, setDeliveryRequired] = useState('')
  const [allowCounterOffers, setAllowCounterOffers] = useState(true)

  if (!isOpen) return null

  const handleAddItem = () => {
    setQuoteItems([...quoteItems, { description: '', quantity: '', unit: 'each', targetPrice: '' }])
  }

  const handleRemoveItem = (index: number) => {
    setQuoteItems(quoteItems.filter((_, i) => i !== index))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      suppliers: selectedSuppliers,
      title: rfqTitle,
      deadline,
      items: quoteItems,
      requirements,
      attachments,
      paymentTerms,
      deliveryRequired,
      allowCounterOffers
    })
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <DollarSign className="w-4 h-4" />
              <div>
                <h2 className="text-base font-semibold">Request Quotes (RFQ)</h2>
                <p className="text-gray-600 text-sm mt-1">
                  {supplier ? `Request quote from ${supplier.name}` : 'Send RFQ to multiple suppliers'}
                </p>
              </div>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg transition">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          {/* RFQ Details */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              RFQ Information
            </h3>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                RFQ Title *
              </label>
              <input
                type="text"
                value={rfqTitle}
                onChange={(e) => setRfqTitle(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="e.g., Electronic Components Q1 2025"
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Response Deadline *
                </label>
                <input
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Payment Terms
                </label>
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="net30">Net 30</option>
                  <option value="net60">Net 60</option>
                  <option value="net90">Net 90</option>
                  <option value="immediate">Immediate</option>
                  <option value="custom">Custom Terms</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Delivery Required By
                </label>
                <input
                  type="date"
                  value={deliveryRequired}
                  onChange={(e) => setDeliveryRequired(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Quote Items */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                Items to Quote
              </h3>
              <button
                type="button"
                onClick={handleAddItem}
                className="text-sm text-purple-600 hover:text-purple-700 flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add Item
              </button>
            </div>

            <div className="space-y-2">
              {quoteItems.map((item, index) => (
                <div key={index} className="flex items-center gap-2 bg-white p-3 rounded-lg">
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) => {
                      const newItems = [...quoteItems]
                      newItems[index].description = e.target.value
                      setQuoteItems(newItems)
                    }}
                    className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                    placeholder="Item description / Part number"
                    required
                  />
                  <input
                    type="number"
                    value={item.quantity}
                    onChange={(e) => {
                      const newItems = [...quoteItems]
                      newItems[index].quantity = e.target.value
                      setQuoteItems(newItems)
                    }}
                    className="h-8 w-24 rounded border border-gray-300 px-2 text-sm"
                    placeholder="Qty"
                    required
                  />
                  <select
                    value={item.unit}
                    onChange={(e) => {
                      const newItems = [...quoteItems]
                      newItems[index].unit = e.target.value
                      setQuoteItems(newItems)
                    }}
                    className="h-8 w-28 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="each">Each</option>
                    <option value="kg">Kg</option>
                    <option value="lbs">Lbs</option>
                    <option value="m">Meters</option>
                    <option value="ft">Feet</option>
                    <option value="box">Box</option>
                  </select>
                  <input
                    type="number"
                    value={item.targetPrice}
                    onChange={(e) => {
                      const newItems = [...quoteItems]
                      newItems[index].targetPrice = e.target.value
                      setQuoteItems(newItems)
                    }}
                    className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
                    placeholder="Target $"
                  />
                  {quoteItems.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      onClick={() => handleRemoveItem(index)}
                      className="text-red-700"
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Requirements & Specifications */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              Requirements & Specifications
            </h3>
            <textarea
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              rows={4}
              placeholder="Specify quality standards, certifications, packaging requirements, delivery conditions, etc."
            />
          </div>

          {/* Options */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={allowCounterOffers}
                onChange={(e) => setAllowCounterOffers(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">Allow suppliers to submit counter-offers</span>
            </label>
          </div>

          {/* Footer */}
          <div className="flex justify-between items-center pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <div className="flex gap-3">
              <Button
                variant="outline"
                type="button"
              >
                Save Draft
              </Button>
              <Button
                type="submit"
              >
                <Send />
                Send RFQ
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

// ========================
// 3. Collaborate on Design Modal
// ========================

interface CollaborateDesignModalProps {
  isOpen: boolean
  onClose: () => void
  supplier?: SupplierData
  onSubmit: (data: any) => void
}

export function CollaborateDesignModal({ isOpen, onClose, supplier, onSubmit }: CollaborateDesignModalProps) {
  const [projectTitle, setProjectTitle] = useState('')
  const [projectType, setProjectType] = useState('cost-reduction')
  const [description, setDescription] = useState('')
  const [objectives, setObjectives] = useState('')
  const [timeline, setTimeline] = useState('')
  const [budget, setBudget] = useState('')
  const [teamMembers, setTeamMembers] = useState<string[]>([''])
  const [requiredExpertise, setRequiredExpertise] = useState<string[]>([])
  const [setupMeeting, setSetupMeeting] = useState(true)
  const [meetingDate, setMeetingDate] = useState('')

  if (!isOpen) return null

  const expertiseOptions = [
    'Product Design',
    'Manufacturing Engineering',
    'Quality Assurance',
    'Supply Chain',
    'Materials Science',
    'Cost Engineering',
    'Sustainability'
  ]

  const toggleExpertise = (expertise: string) => {
    if (requiredExpertise.includes(expertise)) {
      setRequiredExpertise(requiredExpertise.filter(e => e !== expertise))
    } else {
      setRequiredExpertise([...requiredExpertise, expertise])
    }
  }

  const handleAddTeamMember = () => {
    setTeamMembers([...teamMembers, ''])
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      title: projectTitle,
      type: projectType,
      supplier: supplier?.id,
      description,
      objectives,
      timeline,
      budget,
      teamMembers: teamMembers.filter(m => m.trim()),
      requiredExpertise,
      setupMeeting,
      meetingDate
    })
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Users className="w-4 h-4" />
              <div>
                <h2 className="text-base font-semibold">Start Design Collaboration</h2>
                <p className="text-gray-600 text-sm mt-1">
                  {supplier ? `Collaborate with ${supplier.name}` : 'Initiate joint design project'}
                </p>
              </div>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg transition">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          {/* Project Details */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              Project Information
            </h3>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Project Title *
              </label>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="e.g., Product Cost Reduction Initiative"
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Project Type
                </label>
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="cost-reduction">Cost Reduction</option>
                  <option value="innovation">Innovation/R&D</option>
                  <option value="quality-improvement">Quality Improvement</option>
                  <option value="sustainability">Sustainability</option>
                  <option value="process-optimization">Process Optimization</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Timeline
                </label>
                <input
                  type="text"
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g., 3-6 months"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Estimated Budget
                </label>
                <input
                  type="text"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="$50,000"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Project Description *
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={3}
                placeholder="Describe the collaboration project..."
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Key Objectives
              </label>
              <textarea
                value={objectives}
                onChange={(e) => setObjectives(e.target.value)}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={3}
                placeholder="List the key objectives and success metrics..."
              />
            </div>
          </div>

          {/* Required Expertise */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              Required Expertise
            </h3>

            <div className="grid grid-cols-2 gap-2">
              {expertiseOptions.map((expertise) => (
                <button
                  key={expertise}
                  type="button"
                  onClick={() => toggleExpertise(expertise)}
                  className={`p-3 rounded-lg border-2 transition text-left ${
                    requiredExpertise.includes(expertise)
                      ? 'border-green-600 bg-green-50'
                      : 'border-gray-300 bg-white hover:border-gray-400'
                  }`}
                >
                  <span className="text-sm font-medium">{expertise}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Kickoff Meeting */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="setupMeeting"
                checked={setupMeeting}
                onChange={(e) => setSetupMeeting(e.target.checked)}
                className="rounded border-gray-300"
              />
              <label htmlFor="setupMeeting" className="text-sm font-medium text-gray-700 flex items-center gap-2">
                <Video className="w-4 h-4 text-blue-600" />
                Schedule kickoff meeting
              </label>
            </div>

            {setupMeeting && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Preferred Meeting Date/Time
                </label>
                <input
                  type="datetime-local"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-between items-center pt-3 border-t">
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
              <Users />
              Start Collaboration
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ========================
// 4. Message Suppliers Modal
// ========================

interface MessageSuppliersModalProps {
  isOpen: boolean
  onClose: () => void
  supplier?: SupplierData
  onSubmit: (data: any) => void
}

export function MessageSuppliersModal({ isOpen, onClose, supplier, onSubmit }: MessageSuppliersModalProps) {
  const [selectedSuppliers, setSelectedSuppliers] = useState<string[]>(supplier ? [supplier.id] : [])
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [priority, setPriority] = useState('normal')
  const [category, setCategory] = useState('general')
  const [attachments, setAttachments] = useState<File[]>([])
  const [requestResponse, setRequestResponse] = useState(false)
  const [responseDeadline, setResponseDeadline] = useState('')

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      suppliers: selectedSuppliers,
      subject,
      message,
      priority,
      category,
      attachments,
      requestResponse,
      responseDeadline
    })
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 p-3 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <MessageCircle className="w-4 h-4" />
              <div>
                <h2 className="text-base font-semibold">Message Suppliers</h2>
                <p className="text-gray-600 text-sm mt-1">
                  {supplier ? `Send message to ${supplier.name}` : 'Send message to selected suppliers'}
                </p>
              </div>
            </div>
            <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg transition">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          {/* Message Details */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              Message Details
            </h3>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Subject *
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Enter message subject"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="general">General Inquiry</option>
                  <option value="order">Order Related</option>
                  <option value="quality">Quality Issue</option>
                  <option value="delivery">Delivery/Logistics</option>
                  <option value="pricing">Pricing Discussion</option>
                  <option value="technical">Technical Question</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Message *
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={8}
                placeholder="Type your message here..."
                required
              />
            </div>
          </div>

          {/* Response Options */}
          <div className="bg-gray-50 p-3 rounded-lg space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="requestResponse"
                checked={requestResponse}
                onChange={(e) => setRequestResponse(e.target.checked)}
                className="rounded border-gray-300"
              />
              <label htmlFor="requestResponse" className="text-sm font-medium text-gray-700">
                Request response from suppliers
              </label>
            </div>

            {requestResponse && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Response Deadline
                </label>
                <input
                  type="datetime-local"
                  value={responseDeadline}
                  onChange={(e) => setResponseDeadline(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-between items-center pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <div className="flex gap-3">
              <Button
                variant="outline"
                type="button"
              >
                Save Draft
              </Button>
              <Button
                type="submit"
              >
                <Send />
                Send Message
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
