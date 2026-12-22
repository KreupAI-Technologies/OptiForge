'use client'

import React, { useState, useEffect } from 'react'
import {
  User, Building2, FileText, Package, DollarSign, TrendingUp, Bell, Settings,
  Clock, CheckCircle, XCircle, AlertCircle, Upload, Download, Eye, Edit,
  Plus, Search, Filter, Calendar, Mail, Phone, MapPin, Globe, Shield,
  Award, BarChart3, ShoppingCart, Truck, CreditCard, MessageSquare, HelpCircle,
  LogOut, ChevronRight, Star, ArrowUp, ArrowDown, Paperclip, Send, Zap, Target, Activity
} from 'lucide-react'
import Link from 'next/link'
import { procurementPagesService } from '@/services/procurement-pages.service'
import { money, useLoader } from '@/components/ui/LiveTabShell'

/** GET /procurement/supplier-portal/suppliers/:id/performance. Null = no data yet. */
interface PortalPerformance {
  kpis: {
    ordersThisWeek: number
    ordersLastWeek: number
    ordersThisMonth: number
    ordersLastMonth: number
    revenueYtd: number
    revenuePriorYtd: number
    revenueGrowth: number | null
    onTimeRate: number | null
    onTimeChange: number | null
    timedReceipts: number
    acceptanceRate: number | null
    evaluationScore: number | null
    qualityScore: number | null
    evaluatedAt: string | null
    messages: number
    responseRate: number | null
    avgResponseHours: number | null
  }
  monthly: Array<{ month: string; receipts: number; onTimeRate: number | null; acceptanceRate: number | null }>
  activity: Array<{ kind: 'receipt' | 'invoice' | 'quote' | 'evaluation' | 'message'; date: string; text: string }>
  nextSteps: Array<{ kind: 'overdue-po' | 'document' | 'invoice' | 'message'; text: string; tab: string }>
  openInvoices: number
}

const pctText = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n}%`)

function Delta({ cur, prev, label }: { cur: number; prev: number; label: string }) {
  const diff = cur - prev
  if (diff === 0) return <span className="text-sm text-gray-500">Same as {label}</span>
  return (
    <span className={`text-sm flex items-center gap-1 ${diff > 0 ? 'text-green-600' : 'text-red-600'}`}>
      {diff > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
      {Math.abs(diff)} vs {label}
    </span>
  )
}

const ACTIVITY_ICON = {
  receipt: { icon: Truck, className: 'text-green-600' },
  invoice: { icon: DollarSign, className: 'text-blue-600' },
  quote: { icon: FileText, className: 'text-purple-600' },
  evaluation: { icon: Star, className: 'text-amber-600' },
  message: { icon: MessageSquare, className: 'text-teal-600' },
} as const
import apiClient from '@/lib/api-client'
import { exportToCsv } from '@/lib/export'

interface PortalSupplier {
  id: string
  name: string
  code: string
  status: string
  category: string
  rating: number
  totalSpend: number
  activeOrders: number
  contact: { name: string; email: string; phone: string }
}

interface PortalDocument {
  id: string
  documentType: string
  fileName: string
  fileUrl?: string | null
  expiryDate?: string | null
  status: string
}

interface PortalMessage {
  id: string
  subject: string
  message: string
  type: string
  status: string
  createdAt: string
  respondedAt?: string | null
}

const OPEN_PO = ['draft', 'submitted', 'approved', 'in progress', 'partially received', 'pending']

interface SupplierPurchaseOrder {
  uuid: string
  id: string
  date: string
  items: number
  value: number
  status: string
  delivery: string
}

export default function SupplierPortal() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [showProfileEdit, setShowProfileEdit] = useState(false)
  const [showQuoteModal, setShowQuoteModal] = useState(false)
  const [showInvoiceModal, setShowInvoiceModal] = useState(false)
  const [showRealTimeMonitoring, setShowRealTimeMonitoring] = useState(true)
  const [showNextSteps, setShowNextSteps] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')

  // Suppliers the buyer can view the portal as (real vendor rows).
  const [suppliers, setSuppliers] = useState<PortalSupplier[]>([])
  const [supplierId, setSupplierId] = useState('')
  useEffect(() => {
    procurementPagesService
      .getSupplierPortalSuppliers()
      .then((rows) => {
        const list = (rows ?? []) as PortalSupplier[]
        setSuppliers(list)
        setSupplierId((cur) => cur || (list.find((x) => x.status === 'active') ?? list[0])?.id || '')
      })
      .catch(() => setSuppliers([]))
  }, [])
  const supplier = suppliers.find((x) => x.id === supplierId)
  const supplierInfo = {
    name: supplier?.name ?? 'No supplier selected',
    id: supplier?.id ?? '',
    code: supplier?.code || supplier?.id?.slice(0, 8) || '—',
    rating: supplier?.rating ?? 0,
    status: supplier?.status ?? '—',
    category: supplier?.category ?? '',
  }

  // Purchase Orders
  const [purchaseOrders, setPurchaseOrders] = useState<SupplierPurchaseOrder[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!supplierId) {
      setPurchaseOrders([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setLoadError(null)
    procurementPagesService
      .getSupplierPortalPurchaseOrders(supplierId)
      .then((rows) => {
        if (cancelled) return
        const mapped: SupplierPurchaseOrder[] = (rows ?? []).map((r: any) => ({
          uuid: r.id ?? '',
          id: r.poNumber ?? r.id ?? '',
          date: (r.poDate ?? '').toString().split('T')[0] || '',
          items: Number(r.lineItemCount ?? r.itemCount ?? r.items ?? 0) || 0,
          value: Number(r.totalAmount ?? 0) || 0,
          status: r.status ?? '',
          delivery: (r.deliveryDate ?? '').toString().split('T')[0] || '',
        }))
        setPurchaseOrders(mapped)
      })
      .catch((err) => {
        if (cancelled) return
        setLoadError(err?.message ?? 'Failed to load purchase orders')
        setPurchaseOrders([])
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [supplierId])

  // RFQs (loaded from API)
  const [rfqs, setRfqs] = useState<Array<{ id: string; title: string; deadline: string; items: number; status: string }>>([])

  // Invoices (loaded from API)
  const [allInvoices, setInvoices] = useState<Array<{ uuid: string; vendorId: string; id: string; poNumber: string; date: string; amount: number; status: string; dueDate: string }>>([])
  const invoices = allInvoices.filter((i) => !supplierId || i.vendorId === supplierId)

  useEffect(() => {
    let cancelled = false
    procurementPagesService
      .getRfqs()
      .then((rows) => {
        if (cancelled) return
        setRfqs(
          (rows ?? []).map((r: any) => ({
            id: r.rfqNumber ?? r.id ?? '',
            title: r.title ?? r.subject ?? r.description ?? '',
            deadline: (r.submissionDeadline ?? r.dueDate ?? r.closingDate ?? '').toString().split('T')[0] || '',
            items: Number(r.lineItemCount ?? r.itemCount ?? (Array.isArray(r.items) ? (r.items ?? []).length : 0)) || 0,
            status: r.status ?? '',
          })),
        )
      })
      .catch(() => {
        if (!cancelled) setRfqs([])
      })
    procurementPagesService
      .getPurchaseInvoices()
      .then((rows) => {
        if (cancelled) return
        setInvoices(
          (rows ?? []).map((r: any) => ({
            uuid: r.id ?? '',
            vendorId: String(r.vendorId ?? ''),
            id: r.invoiceNumber ?? r.id ?? '',
            poNumber: r.poNumber ?? r.purchaseOrderNumber ?? '',
            date: (r.invoiceDate ?? r.date ?? '').toString().split('T')[0] || '',
            amount: Number(r.totalAmount ?? r.amount ?? 0) || 0,
            status: r.status ?? '',
            dueDate: (r.dueDate ?? '').toString().split('T')[0] || '',
          })),
        )
      })
      .catch(() => {
        if (!cancelled) setInvoices([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Dashboard metrics from the selected supplier's live records.
  const performance = useLoader<PortalPerformance | null>(
    () => (supplierId ? procurementPagesService.getSupplierPortalPerformance<PortalPerformance>(supplierId) : Promise.resolve(null)),
    [supplierId],
  )
  const perf = performance.data
  const metrics = {
    activePos: purchaseOrders.filter((po) => OPEN_PO.includes((po.status ?? '').toLowerCase())).length,
    pendingInvoices: invoices.filter((i) => !['paid', 'cancelled', 'rejected', 'draft'].includes((i.status ?? '').toLowerCase())).length,
  }

  // Documents and messages exchanged with the selected supplier.
  const [documents, setDocuments] = useState<PortalDocument[]>([])
  const [messages, setMessages] = useState<PortalMessage[]>([])
  const reloadSupplierRecords = React.useCallback(async () => {
    if (!supplierId) {
      setDocuments([])
      setMessages([])
      return
    }
    try {
      const [docs, msgs] = await Promise.all([
        procurementPagesService.getSupplierPortalDocuments(supplierId),
        procurementPagesService.getSupplierPortalMessages(supplierId),
      ])
      setDocuments(docs as PortalDocument[])
      setMessages(msgs as PortalMessage[])
    } catch {
      setDocuments([])
      setMessages([])
    }
  }, [supplierId])
  useEffect(() => {
    void reloadSupplierRecords()
  }, [reloadSupplierRecords])
  const markAnswered = async (id: string) => {
    setActionError(null)
    try {
      await procurementPagesService.respondToSupplierPortalMessage(id)
      await reloadSupplierRecords()
      performance.retry()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update the message')
    }
  }

  const [poStatusFilter, setPoStatusFilter] = useState('all')
  const [poSearch, setPoSearch] = useState('')
  const visiblePos = purchaseOrders.filter(
    (po) =>
      (poStatusFilter === 'all' || po.status === poStatusFilter) &&
      (!poSearch.trim() || (po.id ?? '').toLowerCase().includes(poSearch.trim().toLowerCase())),
  )
  const exportPos = (rows: SupplierPurchaseOrder[], name: string) =>
    exportToCsv(
      name,
      rows.map((po) => ({ poNumber: po.id, date: po.date, items: po.items, value: po.value, status: po.status, delivery: po.delivery })),
    )

  const [viewRfq, setViewRfq] = useState<{ id: string; title: string; deadline: string; items: number; status: string } | null>(null)
  const [viewInvoice, setViewInvoice] = useState<(typeof invoices)[number] | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionNotice, setActionNotice] = useState<string | null>(null)

  const submitInvoiceForApproval = async (invoice: (typeof invoices)[number]) => {
    setActionError(null)
    setActionNotice(null)
    try {
      await apiClient.post(`/procurement/purchase-invoices/${invoice.uuid}/submit`)
      await reloadInvoices()
      setActionNotice(`Invoice ${invoice.id} submitted for approval.`)
    } catch (err: any) {
      setActionError(err?.response?.data?.message ?? err?.message ?? 'Failed to submit the invoice')
    }
  }

  // Profile edit -> vendor master through the vendor API.
  const [profileForm, setProfileForm] = useState({ name: '', category: '' })
  useEffect(() => {
    setProfileForm({ name: supplier?.name ?? '', category: supplier?.category ?? '' })
  }, [supplier?.name, supplier?.category])
  const [profileSaving, setProfileSaving] = useState(false)
  const saveProfile = async () => {
    if (!supplier) return
    if (!profileForm.name.trim()) {
      setActionError('Company name is required.')
      return
    }
    setProfileSaving(true)
    setActionError(null)
    try {
      await procurementPagesService.updateVendor(supplier.id, {
        legalName: (profileForm.name ?? '').trim(),
        categories: (profileForm.category ?? '').trim() ? [(profileForm.category ?? '').trim()] : [],
      })
      setSuppliers((prev) =>
        prev.map((x) => (x.id === supplier.id ? { ...x, name: (profileForm.name ?? '').trim(), category: (profileForm.category ?? '').trim() } : x)),
      )
      setShowProfileEdit(false)
      setActionNotice('Profile saved to the vendor record.')
    } catch (err: any) {
      setActionError(err?.message ?? 'Failed to save the profile')
    } finally {
      setProfileSaving(false)
    }
  }

  // Document upload (record with a file reference) and support messages.
  const [showDocModal, setShowDocModal] = useState(false)
  const [docForm, setDocForm] = useState({ documentType: '', fileName: '', fileUrl: '', expiryDate: '' })
  const [showMessageModal, setShowMessageModal] = useState(false)
  const [messageForm, setMessageForm] = useState({ subject: '', message: '', type: 'support' })
  const [modalBusy, setModalBusy] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const submitDocument = async () => {
    if (!supplier) return
    if (!docForm.documentType.trim() || !docForm.fileName.trim()) {
      setModalError('Document type and file name are required.')
      return
    }
    setModalBusy(true)
    setModalError(null)
    try {
      await procurementPagesService.createSupplierPortalDocument({
        supplierId: supplier.id,
        supplierName: supplier.name,
        documentType: (docForm.documentType ?? '').trim(),
        fileName: (docForm.fileName ?? '').trim(),
        fileUrl: (docForm.fileUrl ?? '').trim() || undefined,
        expiryDate: docForm.expiryDate || undefined,
      })
      setShowDocModal(false)
      setDocForm({ documentType: '', fileName: '', fileUrl: '', expiryDate: '' })
      await reloadSupplierRecords()
    } catch (err: any) {
      setModalError(err?.message ?? 'Failed to save the document')
    } finally {
      setModalBusy(false)
    }
  }
  const submitMessage = async () => {
    if (!supplier) return
    if (!messageForm.subject.trim() || !messageForm.message.trim()) {
      setModalError('Subject and message are required.')
      return
    }
    setModalBusy(true)
    setModalError(null)
    try {
      await procurementPagesService.createSupplierPortalMessage({
        supplierId: supplier.id,
        supplierName: supplier.name,
        type: messageForm.type,
        subject: (messageForm.subject ?? '').trim(),
        message: (messageForm.message ?? '').trim(),
      })
      setShowMessageModal(false)
      setMessageForm({ subject: '', message: '', type: 'support' })
      await reloadSupplierRecords()
    } catch (err: any) {
      setModalError(err?.message ?? 'Failed to send the message')
    } finally {
      setModalBusy(false)
    }
  }

  // Reload invoices/RFQs after a mutation.
  const reloadInvoices = React.useCallback(async () => {
    try {
      const rows = await procurementPagesService.getPurchaseInvoices()
      setInvoices(
        (rows ?? []).map((r: any) => ({
            uuid: r.id ?? '',
            vendorId: String(r.vendorId ?? ''),
          id: r.invoiceNumber ?? r.internalInvoiceNumber ?? r.id ?? '',
          poNumber: r.poNumber ?? r.purchaseOrderNumber ?? '',
          date: (r.invoiceDate ?? r.date ?? '').toString().split('T')[0] || '',
          amount: Number(r.totalAmount ?? r.amount ?? 0) || 0,
          status: r.status ?? '',
          dueDate: (r.dueDate ?? '').toString().split('T')[0] || '',
        })),
      )
    } catch {
      /* keep existing state on failure */
    }
  }, [])

  // ---- Quote submission form (POST /procurement/vendor-quotations) ----
  const emptyQuoteForm = {
    rfqId: '',
    quotationDate: new Date().toISOString().split('T')[0],
    validUntil: '',
    itemDescription: '',
    quantity: '1',
    unitPrice: '',
    currency: 'USD',
    paymentTerms: '',
    deliveryDays: '',
    notes: '',
  }
  const [quoteForm, setQuoteForm] = useState({ ...emptyQuoteForm })
  const [quoteSubmitting, setQuoteSubmitting] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)

  const handleSubmitQuote = async () => {
    setQuoteError(null)
    const selectedRfq = rfqs.find((r) => r.id === quoteForm.rfqId)
    if (!selectedRfq) {
      setQuoteError('Please select an RFQ.')
      return
    }
    if (!quoteForm.validUntil) {
      setQuoteError('Please provide a "valid until" date.')
      return
    }
    const quantity = Number(quoteForm.quantity) || 0
    const unitPrice = Number(quoteForm.unitPrice) || 0
    if (quantity <= 0 || unitPrice <= 0) {
      setQuoteError('Quantity and unit price must be greater than zero.')
      return
    }
    setQuoteSubmitting(true)
    try {
      await procurementPagesService.createVendorQuotation({
        quotationDate: quoteForm.quotationDate,
        validUntil: quoteForm.validUntil,
        rfqId: selectedRfq.id,
        rfqNumber: selectedRfq.id,
        vendorId: supplierInfo.id,
        vendorName: supplierInfo.name,
        items: [
          {
            description: quoteForm.itemDescription || selectedRfq.title,
            quantity,
            unitPrice,
            totalAmount: quantity * unitPrice,
          },
        ],
        currency: quoteForm.currency,
        paymentTerms: quoteForm.paymentTerms || undefined,
        deliveryDays: quoteForm.deliveryDays ? Number(quoteForm.deliveryDays) : undefined,
        notes: quoteForm.notes || undefined,
      })
      setShowQuoteModal(false)
      setQuoteForm({ ...emptyQuoteForm })
    } catch (err: any) {
      setQuoteError(err?.message ?? 'Failed to submit quotation.')
    } finally {
      setQuoteSubmitting(false)
    }
  }

  // ---- Invoice creation form (POST /procurement/purchase-invoices) ----
  const emptyInvoiceForm = {
    vendorInvoiceNumber: '',
    invoiceDate: new Date().toISOString().split('T')[0],
    dueDate: '',
    purchaseOrderId: '',
    itemDescription: '',
    quantity: '1',
    unitPrice: '',
    currency: 'USD',
    paymentTerms: '',
    notes: '',
  }
  const [invoiceForm, setInvoiceForm] = useState({ ...emptyInvoiceForm })
  const [invoiceSubmitting, setInvoiceSubmitting] = useState(false)
  const [invoiceError, setInvoiceError] = useState<string | null>(null)

  const handleCreateInvoice = async () => {
    setInvoiceError(null)
    if (!invoiceForm.vendorInvoiceNumber.trim()) {
      setInvoiceError('Please provide your invoice number.')
      return
    }
    if (!invoiceForm.dueDate) {
      setInvoiceError('Please provide a due date.')
      return
    }
    const quantity = Number(invoiceForm.quantity) || 0
    const unitPrice = Number(invoiceForm.unitPrice) || 0
    if (quantity <= 0 || unitPrice <= 0) {
      setInvoiceError('Quantity and unit price must be greater than zero.')
      return
    }
    const selectedPo = purchaseOrders.find((po) => po.id === invoiceForm.purchaseOrderId)
    setInvoiceSubmitting(true)
    try {
      await procurementPagesService.createPurchaseInvoice({
        vendorInvoiceNumber: (invoiceForm.vendorInvoiceNumber ?? '').trim(),
        invoiceDate: invoiceForm.invoiceDate,
        dueDate: invoiceForm.dueDate,
        invoiceType: 'Standard',
        purchaseOrderId: selectedPo?.id || undefined,
        purchaseOrderNumber: selectedPo?.id || undefined,
        vendorId: supplierInfo.id,
        vendorName: supplierInfo.name,
        items: [
          {
            description: invoiceForm.itemDescription || `Invoice ${invoiceForm.vendorInvoiceNumber}`,
            quantity,
            unitPrice,
            totalAmount: quantity * unitPrice,
          },
        ],
        currency: invoiceForm.currency,
        paymentTerms: invoiceForm.paymentTerms || undefined,
        notes: invoiceForm.notes || undefined,
      })
      setShowInvoiceModal(false)
      setInvoiceForm({ ...emptyInvoiceForm })
      await reloadInvoices()
    } catch (err: any) {
      setInvoiceError(err?.message ?? 'Failed to create invoice.')
    } finally {
      setInvoiceSubmitting(false)
    }
  }

  const renderDashboard = () => (
    <div className="space-y-3">
      {/* Welcome Section */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-lg p-3 text-white">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-2xl font-bold mb-2">Welcome back, {supplierInfo.name}</h2>
            <p className="opacity-90">Your supplier dashboard for all business operations</p>
            <div className="flex items-center gap-2 mt-4">
              <div className="flex items-center gap-2">
                <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                <span className="font-semibold">{supplierInfo.rating} Rating</span>
              </div>
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5" />
                <span className="capitalize">{supplierInfo.status}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Link href="/procurement/notifications" className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/20 rounded-lg hover:bg-white/30 transition-colors">
              <Bell className="h-5 w-5" />
              <span>Notifications</span>
            </Link>
            <button onClick={() => setActiveTab('profile')} className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/20 rounded-lg hover:bg-white/30 transition-colors">
              <Settings className="h-5 w-5" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      {performance.error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2 flex items-center justify-between">
          <span>Could not load supplier performance: {performance.error}</span>
          <button onClick={performance.retry} className="underline">Retry</button>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="bg-white rounded-lg shadow-sm p-3 border">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-blue-100 rounded-lg">
              <ShoppingCart className="h-6 w-6 text-blue-600" />
            </div>
            <span className="text-sm text-gray-500">Open now</span>
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{metrics.activePos}</h3>
          <p className="text-sm text-gray-600 mt-1">Active Purchase Orders</p>
          <div className="flex items-center gap-2 mt-3">
            {perf ? (
              <>
                <span className="text-sm text-gray-600">{perf.kpis.ordersThisMonth} placed this month</span>
                <Delta cur={perf.kpis.ordersThisMonth} prev={perf.kpis.ordersLastMonth} label="last month" />
              </>
            ) : (
              <span className="text-sm text-gray-400">—</span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-3 border">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-green-100 rounded-lg">
              <DollarSign className="h-6 w-6 text-green-600" />
            </div>
            <span className="text-sm text-gray-500">YTD</span>
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{money(perf?.kpis.revenueYtd ?? 0)}</h3>
          <p className="text-sm text-gray-600 mt-1">Committed order value this year</p>
          <div className="flex items-center gap-2 mt-3">
            {perf?.kpis.revenueGrowth != null ? (
              <span className={`text-sm flex items-center gap-1 ${perf.kpis.revenueGrowth >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {perf.kpis.revenueGrowth >= 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                {Math.abs(perf.kpis.revenueGrowth)}% vs same period last year
              </span>
            ) : (
              <span className="text-sm text-gray-500">No orders in the same period last year</span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-3 border">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-purple-100 rounded-lg">
              <Truck className="h-6 w-6 text-purple-600" />
            </div>
            <span className="text-sm text-gray-500">Last 90 days</span>
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{pctText(perf?.kpis.onTimeRate)}</h3>
          <p className="text-sm text-gray-600 mt-1">On-time deliveries ({perf?.kpis.timedReceipts ?? 0} receipts against a due date)</p>
          <div className="w-full bg-gray-200 rounded-full h-2 mt-3">
            <div className="bg-purple-600 h-2 rounded-full" style={{ width: `${perf?.kpis.onTimeRate ?? 0}%` }} />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-3 border">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-amber-100 rounded-lg">
              <Award className="h-6 w-6 text-amber-600" />
            </div>
            <span className="text-sm text-gray-500">{perf?.kpis.evaluatedAt ? `Evaluated ${perf.kpis.evaluatedAt}` : 'Not evaluated'}</span>
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{perf?.kpis.qualityScore ?? '—'}</h3>
          <p className="text-sm text-gray-600 mt-1">Quality score (overall {perf?.kpis.evaluationScore ?? '—'})</p>
          <div className="w-full bg-gray-200 rounded-full h-2 mt-3">
            <div className="bg-amber-600 h-2 rounded-full" style={{ width: `${perf?.kpis.qualityScore ?? 0}%` }} />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-3 border">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-red-100 rounded-lg">
              <FileText className="h-6 w-6 text-red-600" />
            </div>
            <span className="text-sm text-gray-500">Pending</span>
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{metrics.pendingInvoices}</h3>
          <p className="text-sm text-gray-600 mt-1">Pending Invoices</p>
          <button onClick={() => setActiveTab('invoices')} className="text-sm text-blue-600 hover:text-blue-700 mt-3">View all →</button>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-3 border">
          <div className="flex items-center justify-between mb-2">
            <div className="p-3 bg-teal-100 rounded-lg">
              <MessageSquare className="h-6 w-6 text-teal-600" />
            </div>
            <span className="text-sm text-gray-500">Last 90 days</span>
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{pctText(perf?.kpis.responseRate)}</h3>
          <p className="text-sm text-gray-600 mt-1">Messages answered ({perf?.kpis.messages ?? 0} messages)</p>
          <div className="text-sm text-gray-600 mt-3">
            {perf?.kpis.avgResponseHours != null ? `Average response ${perf.kpis.avgResponseHours} h` : 'No answered messages'}
          </div>
        </div>
      </div>

      {/* Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white rounded-lg shadow-sm border">
          <div className="p-6 border-b">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Clock className="h-5 w-5 text-blue-600" />
              Recent Purchase Orders
            </h3>
          </div>
          <div className="p-6">
            <div className="space-y-2">
              {purchaseOrders.length === 0 && <p className="text-sm text-gray-500">No purchase orders.</p>}
              {purchaseOrders.slice(0, 3).map((po) => (
                <div key={po.uuid || po.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <div>
                    <div className="font-medium text-gray-900">{po.id}</div>
                    <div className="text-sm text-gray-500 mt-1">{po.items} items • {money(po.value)}</div>
                  </div>
                  <div className="text-right">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${['Fully Received', 'Closed'].includes(po.status) ? 'bg-green-100 text-green-700' :
                      ['In Progress', 'Approved', 'Partially Received'].includes(po.status) ? 'bg-blue-100 text-blue-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                      {po.status}
                    </span>
                    <div className="text-xs text-gray-500 mt-1">Due: {po.delivery || '—'}</div>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={() => setActiveTab('orders')} className="w-full mt-4 text-blue-600 hover:text-blue-700 text-sm font-medium">
              View All Orders →
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border">
          <div className="p-6 border-b">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-green-600" />
              Delivery Trend
            </h3>
            <p className="text-xs text-gray-500 mt-1">Goods receipts per month: on time against the PO delivery date, accepted value</p>
          </div>
          <div className="p-6">
            <div className="space-y-2">
              {(perf?.monthly ?? []).map((m) => (
                <div key={m.month} className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-gray-900">{m.month}</div>
                    <div className="text-sm text-gray-500">{m.receipts} receipt(s)</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <div className="text-sm font-medium text-gray-900">{pctText(m.onTimeRate)}</div>
                      <div className="text-xs text-gray-500">On-time</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium text-gray-900">{pctText(m.acceptanceRate)}</div>
                      <div className="text-xs text-gray-500">Accepted</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <Link href="/procurement/vendor-performance" className="block text-center w-full mt-4 text-blue-600 hover:text-blue-700 text-sm font-medium">
              View Full Report →
            </Link>
          </div>
        </div>
      </div>
    </div>
  )

  const renderPurchaseOrders = () => (
    <div className="space-y-3">
      <div className="bg-white rounded-lg shadow-sm border p-3">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-lg font-semibold">Purchase Orders</h3>
          <div className="flex gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={poSearch}
                onChange={(e) => setPoSearch(e.target.value)}
                placeholder="Search orders..."
                className="pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <select
              value={poStatusFilter}
              onChange={(e) => setPoStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="px-3 py-2 border rounded-lg"
            >
              <option value="all">All statuses</option>
              {Array.from(new Set(purchaseOrders.map((po) => po.status))).map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            <button onClick={() => exportPos(visiblePos, 'supplier-purchase-orders.csv')} className="inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg hover:bg-gray-50">
              <Download className="h-4 w-4 text-gray-600" />
              <span className="text-gray-700">Download</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b">
                <th className="text-left py-3 px-4 font-medium text-gray-700">PO Number</th>
                <th className="text-left py-3 px-4 font-medium text-gray-700">Date</th>
                <th className="text-left py-3 px-4 font-medium text-gray-700">Items</th>
                <th className="text-right py-3 px-4 font-medium text-gray-700">Value</th>
                <th className="text-left py-3 px-4 font-medium text-gray-700">Status</th>
                <th className="text-left py-3 px-4 font-medium text-gray-700">Delivery Date</th>
                <th className="text-center py-3 px-4 font-medium text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visiblePos.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-sm text-gray-500">
                    {isLoading ? 'Loading…' : loadError ?? 'No purchase orders for this supplier.'}
                  </td>
                </tr>
              )}
              {visiblePos.map((po) => (
                <tr key={po.id} className="border-b hover:bg-gray-50">
                  <td className="py-3 px-4">
                    <div className="font-medium text-gray-900">{po.id}</div>
                  </td>
                  <td className="py-3 px-4 text-gray-600">{po.date}</td>
                  <td className="py-3 px-4 text-gray-600">{po.items}</td>
                  <td className="py-3 px-4 text-right font-medium">${(po.value ?? 0).toLocaleString()}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${po.status === 'Delivered' ? 'bg-green-100 text-green-700' :
                      po.status === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                      {po.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-gray-600">{po.delivery}</td>
                  <td className="py-3 px-4">
                    <div className="flex justify-center gap-2">
                      <Link href={`/procurement/purchase-orders/view/${po.uuid}`} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                        <Eye className="h-4 w-4 text-gray-600" />
                        <span className="text-gray-700">View</span>
                      </Link>
                      <button onClick={() => exportPos([po], `${po.id}.csv`)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                        <Download className="h-4 w-4 text-gray-600" />
                        <span className="text-gray-700">Download</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )

  const renderRFQs = () => (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Request for Quotations</h3>
        <button
          onClick={() => setShowQuoteModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          New Quote
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {rfqs.map((rfq) => (
          <div key={rfq.id} className="bg-white rounded-lg shadow-sm border p-3">
            <div className="flex justify-between items-start mb-2">
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${rfq.status === 'Open' ? 'bg-green-100 text-green-700' :
                'bg-blue-100 text-blue-700'
                }`}>
                {rfq.status}
              </span>
              <button onClick={() => setViewRfq(rfq)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                <Eye className="h-4 w-4 text-gray-600" />
                <span className="text-gray-700">View</span>
              </button>
            </div>
            <h4 className="font-semibold text-gray-900 mb-2">{rfq.id}</h4>
            <p className="text-sm text-gray-600 mb-2">{rfq.title}</p>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Items:</span>
                <span className="font-medium">{rfq.items}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Deadline:</span>
                <span className="font-medium text-red-600">{rfq.deadline}</span>
              </div>
            </div>
            {rfq.status === 'Open' && (
              <button
                onClick={() => {
                  setQuoteForm({ ...emptyQuoteForm, rfqId: rfq.id })
                  setShowQuoteModal(true)
                }}
                className="w-full mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Submit Quote
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )

  const renderInvoices = () => (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">Invoices</h3>
        <button
          onClick={() => setShowInvoiceModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Create Invoice
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-6">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4 font-medium text-gray-700">Invoice #</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-700">PO Number</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-700">Date</th>
                  <th className="text-right py-3 px-4 font-medium text-gray-700">Amount</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-700">Due Date</th>
                  <th className="text-left py-3 px-4 font-medium text-gray-700">Status</th>
                  <th className="text-center py-3 px-4 font-medium text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-b hover:bg-gray-50">
                    <td className="py-3 px-4 font-medium text-gray-900">{invoice.id}</td>
                    <td className="py-3 px-4 text-gray-600">{invoice.poNumber}</td>
                    <td className="py-3 px-4 text-gray-600">{invoice.date}</td>
                    <td className="py-3 px-4 text-right font-medium">${(invoice.amount ?? 0).toLocaleString()}</td>
                    <td className="py-3 px-4 text-gray-600">{invoice.dueDate}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${invoice.status === 'Paid' ? 'bg-green-100 text-green-700' :
                        invoice.status === 'Pending' ? 'bg-amber-100 text-amber-700' :
                          'bg-red-100 text-red-700'
                        }`}>
                        {invoice.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => setViewInvoice(invoice)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                          <Eye className="h-4 w-4 text-gray-600" />
                          <span className="text-gray-700">View</span>
                        </button>
                        <button
                          onClick={() =>
                            exportToCsv(`${invoice.id}.csv`, [
                              { invoice: invoice.id, poNumber: invoice.poNumber, date: invoice.date, amount: invoice.amount, dueDate: invoice.dueDate, status: invoice.status },
                            ])
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                        >
                          <Download className="h-4 w-4 text-gray-600" />
                          <span className="text-gray-700">Download</span>
                        </button>
                        {['Draft', 'Rejected'].includes(invoice.status) && (
                          <button onClick={() => submitInvoiceForApproval(invoice)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-blue-300 rounded-lg hover:bg-blue-50 text-sm">
                            <Send className="h-4 w-4 text-blue-600" />
                            <span className="text-blue-600">Submit</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )

  const renderProfile = () => (
    <div className="space-y-3">
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-6 border-b">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-semibold">Company Profile</h3>
            <button
              onClick={() => setShowProfileEdit(!showProfileEdit)}
              className="px-4 py-2 border rounded-lg hover:bg-gray-50 flex items-center gap-2"
            >
              <Edit className="h-4 w-4" />
              Edit Profile
            </button>
          </div>
        </div>
        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Company Name</label>
              <input
                type="text"
                value={showProfileEdit ? profileForm.name : supplierInfo.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                disabled={!showProfileEdit}
                className="w-full px-3 py-2 border rounded-lg bg-gray-50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Supplier ID</label>
              <input
                type="text"
                value={supplierInfo.code}
                disabled
                className="w-full px-3 py-2 border rounded-lg bg-gray-50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <input
                type="text"
                value={showProfileEdit ? profileForm.category : supplierInfo.category}
                onChange={(e) => setProfileForm({ ...profileForm, category: e.target.value })}
                disabled={!showProfileEdit}
                className="w-full px-3 py-2 border rounded-lg bg-gray-50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <input
                type="text"
                value={supplierInfo.status}
                disabled
                className="w-full px-3 py-2 border rounded-lg bg-gray-50"
              />
            </div>
          </div>

          <div className="mt-6">
            <h4 className="font-medium text-gray-900 mb-3">Primary Contact</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="flex items-center gap-3">
                <User className="h-4 w-4 text-gray-400" />
                <span className="text-gray-600">{supplier?.contact?.name || '—'}</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-gray-400" />
                <span className="text-gray-600">{supplier?.contact?.email || '—'}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-gray-400" />
                <span className="text-gray-600">{supplier?.contact?.phone || '—'}</span>
              </div>
            </div>
            {supplier && (
              <Link href={`/procurement/vendors/${supplier.id}`} className="inline-block mt-3 text-sm text-blue-600 hover:underline">
                Open full vendor record →
              </Link>
            )}
          </div>

          {showProfileEdit && (
            <div className="mt-6 flex gap-3">
              <button onClick={saveProfile} disabled={profileSaving} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {profileSaving ? 'Saving…' : 'Save Changes'}
              </button>
              <button
                onClick={() => setShowProfileEdit(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-6 border-b">
          <h3 className="text-lg font-semibold">Documents</h3>
        </div>
        <div className="p-6">
          <div className="space-y-3">
            {documents.length === 0 && <p className="text-sm text-gray-500">No documents on file for this supplier.</p>}
            {documents.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-gray-600" />
                  <div>
                    <div className="font-medium text-gray-900">{doc.documentType} — {doc.fileName}</div>
                    <div className="text-sm text-gray-500">
                      {doc.expiryDate ? `Expires: ${String(doc.expiryDate).slice(0, 10)}` : 'No expiry'} · {doc.status}
                    </div>
                  </div>
                </div>
                {doc.fileUrl ? (
                  <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="p-2 hover:bg-white rounded-lg" title="Open document">
                    <Download className="h-4 w-4 text-gray-600" />
                  </a>
                ) : (
                  <span className="text-xs text-gray-400">No file link</span>
                )}
              </div>
            ))}
          </div>
          <button
            onClick={() => {
              setModalError(null)
              setShowDocModal(true)
            }}
            disabled={!supplier}
            className="w-full mt-4 px-4 py-2 border border-dashed border-gray-300 rounded-lg hover:border-gray-400 flex items-center justify-center gap-2">
            <Upload className="h-4 w-4" />
            Upload Document
          </button>
        </div>
      </div>
    </div>
  )

  const renderSupport = () => (
    <div className="space-y-3">
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-6 border-b">
          <h3 className="text-lg font-semibold">Help & Support</h3>
        </div>
        <div className="p-6">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm text-gray-600">Messages between procurement and {supplierInfo.name}.</p>
            <button
              onClick={() => {
                setModalError(null)
                setShowMessageModal(true)
              }}
              disabled={!supplier}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <MessageSquare className="h-4 w-4" /> New Message
            </button>
          </div>
          <div className="space-y-2">
            {messages.length === 0 && <p className="text-sm text-gray-500">No messages yet.</p>}
            {messages.map((m) => (
              <div key={m.id} className="p-3 bg-gray-50 rounded-lg">
                <div className="flex justify-between">
                  <span className="font-medium text-gray-900">{m.subject}</span>
                  <span className="text-xs text-gray-500">
                    {String(m.createdAt).slice(0, 10)} · {m.status}
                    {m.respondedAt ? ` · answered ${String(m.respondedAt).slice(0, 10)}` : ''}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-1 whitespace-pre-line">{m.message}</p>
                {!m.respondedAt && (
                  <button onClick={() => markAnswered(m.id)} className="mt-2 text-xs text-blue-600 hover:underline">
                    Mark answered
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border">
        <div className="p-6 border-b">
          <h3 className="text-lg font-semibold">Frequently Asked Questions</h3>
        </div>
        <div className="p-6 space-y-2">
          <div className="border-b pb-4">
            <h4 className="font-medium text-gray-900 mb-2">How do I submit a quotation?</h4>
            <p className="text-sm text-gray-600">Navigate to the RFQ section and click on any open RFQ to view details and submit your quote.</p>
          </div>
          <div className="border-b pb-4">
            <h4 className="font-medium text-gray-900 mb-2">When will I receive payment for invoices?</h4>
            <p className="text-sm text-gray-600">Payments are processed according to the agreed terms, typically within 30 days of invoice approval.</p>
          </div>
          <div className="border-b pb-4">
            <h4 className="font-medium text-gray-900 mb-2">How can I update my company information?</h4>
            <p className="text-sm text-gray-600">Go to the Profile section and click Edit Profile to update your company details.</p>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="w-full px-3">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center gap-3">
              <Building2 className="h-8 w-8 text-blue-600" />
              <div>
                <h1 className="text-xl font-bold text-gray-900">Supplier Portal</h1>
                <p className="text-sm text-gray-500">Supplier: {supplierInfo.code}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                aria-label="Supplier"
                className="px-3 py-2 border rounded-lg text-sm max-w-xs"
              >
                {suppliers.length === 0 && <option value="">No suppliers</option>}
                {suppliers.map((x) => (
                  <option key={x.id} value={x.id}>{x.name}</option>
                ))}
              </select>
              <Link href="/procurement/notifications" className="p-2 hover:bg-gray-100 rounded-lg" title="Notifications">
                <Bell className="h-5 w-5 text-gray-600" />
              </Link>
              <button onClick={() => setActiveTab('support')} className="p-2 hover:bg-gray-100 rounded-lg" title="Support">
                <HelpCircle className="h-5 w-5 text-gray-600" />
              </button>
              <button onClick={() => setActiveTab('profile')} className="p-2 hover:bg-gray-100 rounded-lg" title="Profile">
                <User className="h-5 w-5 text-gray-600" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border-b">
        <div className="w-full px-3">
          <nav className="flex space-x-8">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
              { id: 'orders', label: 'Purchase Orders', icon: ShoppingCart },
              { id: 'rfqs', label: 'RFQs', icon: FileText },
              { id: 'invoices', label: 'Invoices', icon: CreditCard },
              { id: 'profile', label: 'Profile', icon: Building2 },
              { id: 'support', label: 'Support', icon: HelpCircle },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${activeTab === tab.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Recent activity with this supplier */}
      {showRealTimeMonitoring && supplierId && (
        <div className="w-full px-3 py-2">
          <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl shadow-lg p-3 border border-indigo-200 mb-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <Activity className="h-5 w-5 text-indigo-600" />
                This Week
              </h3>
              <div className="flex items-center gap-3">
                <button onClick={performance.retry} className="text-sm text-indigo-700 hover:underline">Refresh</button>
                <button onClick={() => setShowRealTimeMonitoring(false)} className="text-gray-400 hover:text-gray-600">
                  <XCircle className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
              <div className="bg-white rounded-lg p-3 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">Orders This Week</span>
                  <ShoppingCart className="h-5 w-5 text-blue-600" />
                </div>
                <div className="text-2xl font-bold text-gray-900">{perf?.kpis.ordersThisWeek ?? '—'}</div>
                {perf && <div className="text-xs text-gray-600 mt-1">{perf.kpis.ordersLastWeek} last week</div>}
              </div>

              <div className="bg-white rounded-lg p-3 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">On-Time Delivery (90 days)</span>
                  <Truck className="h-5 w-5 text-green-600" />
                </div>
                <div className="text-2xl font-bold text-gray-900">{pctText(perf?.kpis.onTimeRate)}</div>
                {perf?.kpis.onTimeChange != null && (
                  <div className={`text-xs mt-1 ${perf.kpis.onTimeChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {perf.kpis.onTimeChange >= 0 ? '+' : ''}{perf.kpis.onTimeChange} pts vs the 90 days before
                  </div>
                )}
              </div>

              <div className="bg-white rounded-lg p-3 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">Response Time</span>
                  <Clock className="h-5 w-5 text-purple-600" />
                </div>
                <div className="text-2xl font-bold text-gray-900">{perf?.kpis.avgResponseHours != null ? `${perf.kpis.avgResponseHours}h` : '—'}</div>
                <div className="text-xs text-gray-600 mt-1">Average to answer a portal message</div>
              </div>

              <div className="bg-white rounded-lg p-3 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">Accepted on Receipt</span>
                  <Award className="h-5 w-5 text-amber-600" />
                </div>
                <div className="text-2xl font-bold text-gray-900">{pctText(perf?.kpis.acceptanceRate)}</div>
                <div className="text-xs text-gray-600 mt-1">Share of received value accepted (90 days)</div>
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 shadow-sm">
              <h4 className="text-sm font-semibold text-gray-900 mb-3">Recent Activity</h4>
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {(perf?.activity ?? []).length === 0 && <p className="text-sm text-gray-500">No activity recorded yet.</p>}
                {(perf?.activity ?? []).map((a, i) => {
                  const st = ACTIVITY_ICON[a.kind]
                  const Icon = st.icon
                  return (
                    <div key={`${a.kind}-${i}`} className="flex items-center gap-3 text-sm">
                      <Icon className={`h-4 w-4 flex-shrink-0 ${st.className}`} />
                      <span className="text-gray-600">{a.text}</span>
                      <span className="text-gray-400 text-xs ml-auto">{a.date}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Things that need attention, from the supplier's records */}
      {showNextSteps && (perf?.nextSteps ?? []).length > 0 && (
        <div className="w-full px-3 pb-6">
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl shadow-lg p-3 border border-amber-200 mb-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-600" />
                Needs Attention
              </h3>
              <button onClick={() => setShowNextSteps(false)} className="text-gray-400 hover:text-gray-600">
                <XCircle className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              {(perf?.nextSteps ?? []).map((step, i) => (
                <button
                  key={`${step.kind}-${i}`}
                  onClick={() => setActiveTab(step.tab)}
                  className="w-full text-left flex items-start gap-3 p-2 bg-white rounded hover:bg-amber-50"
                >
                  {step.kind === 'overdue-po' && <Truck className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />}
                  {step.kind === 'document' && <Shield className="h-4 w-4 text-amber-600 mt-0.5 flex-shrink-0" />}
                  {step.kind === 'invoice' && <DollarSign className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />}
                  {step.kind === 'message' && <MessageSquare className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />}
                  <span className="text-sm text-gray-700">{step.text}</span>
                  <ChevronRight className="h-4 w-4 text-gray-400 ml-auto mt-0.5" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="w-full px-3 py-2">
        {isLoading && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading purchase orders…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {loadError}
          </div>
        )}
        {actionError && (
          <div className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{actionError}</div>
        )}
        {actionNotice && (
          <div className="mb-3 text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">{actionNotice}</div>
        )}
        {activeTab === 'dashboard' && renderDashboard()}
        {activeTab === 'orders' && renderPurchaseOrders()}
        {activeTab === 'rfqs' && renderRFQs()}
        {activeTab === 'invoices' && renderInvoices()}
        {activeTab === 'profile' && renderProfile()}
        {activeTab === 'support' && renderSupport()}
      </div>

      {/* Quote Modal */}
      {showQuoteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">Submit Quotation</h3>
            </div>
            <div className="p-6 space-y-4">
              {quoteError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{quoteError}</div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">RFQ *</label>
                <select
                  value={quoteForm.rfqId}
                  onChange={(e) => setQuoteForm({ ...quoteForm, rfqId: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Select an RFQ</option>
                  {rfqs.map((r) => (
                    <option key={r.id} value={r.id}>{r.id} — {r.title}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Quotation Date *</label>
                  <input type="date" value={quoteForm.quotationDate} onChange={(e) => setQuoteForm({ ...quoteForm, quotationDate: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Valid Until *</label>
                  <input type="date" value={quoteForm.validUntil} onChange={(e) => setQuoteForm({ ...quoteForm, validUntil: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Item / Description</label>
                <input type="text" value={quoteForm.itemDescription} onChange={(e) => setQuoteForm({ ...quoteForm, itemDescription: e.target.value })} placeholder="Defaults to RFQ title" className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Quantity *</label>
                  <input type="number" min="1" value={quoteForm.quantity} onChange={(e) => setQuoteForm({ ...quoteForm, quantity: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Unit Price *</label>
                  <input type="number" min="0" step="0.01" value={quoteForm.unitPrice} onChange={(e) => setQuoteForm({ ...quoteForm, unitPrice: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                  <input type="text" value={quoteForm.currency} onChange={(e) => setQuoteForm({ ...quoteForm, currency: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Terms</label>
                  <input type="text" value={quoteForm.paymentTerms} onChange={(e) => setQuoteForm({ ...quoteForm, paymentTerms: e.target.value })} placeholder="e.g. Net 30" className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Delivery (days)</label>
                  <input type="number" min="0" value={quoteForm.deliveryDays} onChange={(e) => setQuoteForm({ ...quoteForm, deliveryDays: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} rows={2} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="flex gap-3">
                <button onClick={handleSubmitQuote} disabled={quoteSubmitting} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {quoteSubmitting ? 'Submitting…' : 'Submit Quote'}
                </button>
                <button onClick={() => { setShowQuoteModal(false); setQuoteError(null) }} className="px-4 py-2 border rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Modal */}
      {showInvoiceModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b">
              <h3 className="text-lg font-semibold">Create Invoice</h3>
            </div>
            <div className="p-6 space-y-4">
              {invoiceError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{invoiceError}</div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Invoice Number *</label>
                  <input type="text" value={invoiceForm.vendorInvoiceNumber} onChange={(e) => setInvoiceForm({ ...invoiceForm, vendorInvoiceNumber: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Order</label>
                  <select value={invoiceForm.purchaseOrderId} onChange={(e) => setInvoiceForm({ ...invoiceForm, purchaseOrderId: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm">
                    <option value="">None</option>
                    {purchaseOrders.map((po) => (
                      <option key={po.id} value={po.id}>{po.id}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Invoice Date *</label>
                  <input type="date" value={invoiceForm.invoiceDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoiceDate: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Due Date *</label>
                  <input type="date" value={invoiceForm.dueDate} onChange={(e) => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Item / Description</label>
                <input type="text" value={invoiceForm.itemDescription} onChange={(e) => setInvoiceForm({ ...invoiceForm, itemDescription: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Quantity *</label>
                  <input type="number" min="1" value={invoiceForm.quantity} onChange={(e) => setInvoiceForm({ ...invoiceForm, quantity: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Unit Price *</label>
                  <input type="number" min="0" step="0.01" value={invoiceForm.unitPrice} onChange={(e) => setInvoiceForm({ ...invoiceForm, unitPrice: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                  <input type="text" value={invoiceForm.currency} onChange={(e) => setInvoiceForm({ ...invoiceForm, currency: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Payment Terms</label>
                <input type="text" value={invoiceForm.paymentTerms} onChange={(e) => setInvoiceForm({ ...invoiceForm, paymentTerms: e.target.value })} placeholder="e.g. Net 30" className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea value={invoiceForm.notes} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} rows={2} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div className="flex gap-3">
                <button onClick={handleCreateInvoice} disabled={invoiceSubmitting} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {invoiceSubmitting ? 'Creating…' : 'Create Invoice'}
                </button>
                <button onClick={() => { setShowInvoiceModal(false); setInvoiceError(null) }} className="px-4 py-2 border rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {(viewRfq || viewInvoice || showDocModal || showMessageModal) && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => {
            setViewRfq(null)
            setViewInvoice(null)
            setShowDocModal(false)
            setShowMessageModal(false)
          }}
        >
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            {modalError && (showDocModal || showMessageModal) && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{modalError}</div>
            )}
            {viewRfq && (
              <>
                <h3 className="text-lg font-semibold">{viewRfq.id}</h3>
                <p className="text-gray-700">{viewRfq.title || 'No title'}</p>
                <div className="text-sm space-y-1">
                  <div>Status: <span className="font-medium">{viewRfq.status}</span></div>
                  <div>Items: <span className="font-medium">{viewRfq.items}</span></div>
                  <div>Deadline: <span className="font-medium">{viewRfq.deadline || '—'}</span></div>
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setViewRfq(null)} className="px-4 py-2 border rounded-lg">Close</button>
                  <button
                    onClick={() => {
                      setQuoteForm({ ...emptyQuoteForm, rfqId: viewRfq.id })
                      setViewRfq(null)
                      setShowQuoteModal(true)
                    }}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    Submit Quote
                  </button>
                </div>
              </>
            )}
            {viewInvoice && (
              <>
                <h3 className="text-lg font-semibold">Invoice {viewInvoice.id}</h3>
                <div className="text-sm space-y-1">
                  <div>PO: <span className="font-medium">{viewInvoice.poNumber || '—'}</span></div>
                  <div>Date: <span className="font-medium">{viewInvoice.date}</span></div>
                  <div>Due: <span className="font-medium">{viewInvoice.dueDate}</span></div>
                  <div>Amount: <span className="font-medium">{(viewInvoice.amount ?? 0).toLocaleString()}</span></div>
                  <div>Status: <span className="font-medium">{viewInvoice.status}</span></div>
                </div>
                <div className="flex justify-end">
                  <button onClick={() => setViewInvoice(null)} className="px-4 py-2 border rounded-lg">Close</button>
                </div>
              </>
            )}
            {showDocModal && (
              <>
                <h3 className="text-lg font-semibold">Add Document for {supplierInfo.name}</h3>
                <input className="w-full px-3 py-2 border rounded-lg" placeholder="Document type (e.g. ISO 9001 certificate)" value={docForm.documentType} onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })} />
                <input className="w-full px-3 py-2 border rounded-lg" placeholder="File name" value={docForm.fileName} onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })} />
                <input className="w-full px-3 py-2 border rounded-lg" placeholder="Link to the file (optional)" value={docForm.fileUrl} onChange={(e) => setDocForm({ ...docForm, fileUrl: e.target.value })} />
                <label className="block text-sm text-gray-600">
                  Expiry date
                  <input type="date" className="w-full px-3 py-2 border rounded-lg mt-1" value={docForm.expiryDate} onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })} />
                </label>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setShowDocModal(false)} className="px-4 py-2 border rounded-lg">Cancel</button>
                  <button onClick={submitDocument} disabled={modalBusy} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                    {modalBusy ? 'Saving…' : 'Save Document'}
                  </button>
                </div>
              </>
            )}
            {showMessageModal && (
              <>
                <h3 className="text-lg font-semibold">Message about {supplierInfo.name}</h3>
                <select className="w-full px-3 py-2 border rounded-lg" value={messageForm.type} onChange={(e) => setMessageForm({ ...messageForm, type: e.target.value })}>
                  <option value="support">Support</option>
                  <option value="order">Order</option>
                  <option value="invoice">Invoice</option>
                  <option value="general">General</option>
                </select>
                <input className="w-full px-3 py-2 border rounded-lg" placeholder="Subject" value={messageForm.subject} onChange={(e) => setMessageForm({ ...messageForm, subject: e.target.value })} />
                <textarea rows={4} className="w-full px-3 py-2 border rounded-lg" placeholder="Message" value={messageForm.message} onChange={(e) => setMessageForm({ ...messageForm, message: e.target.value })} />
                <div className="flex justify-end gap-2">
                  <button onClick={() => setShowMessageModal(false)} className="px-4 py-2 border rounded-lg">Cancel</button>
                  <button onClick={submitMessage} disabled={modalBusy} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                    {modalBusy ? 'Sending…' : 'Send Message'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
