'use client'

import { useState, useEffect } from 'react'
import {
  Plus,
  Search,
  Filter,
  Download,
  Upload,
  Eye,
  Edit,
  Trash2,
  FileText,
  Calendar,
  AlertCircle,
  CheckCircle,
  Clock,
  Building2,
  DollarSign,
  User,
  Shield,
  AlertTriangle,
  MoreVertical,
  Paperclip,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Activity,
  Bell,
  Copy,
  Archive,
  Send,
  Key,
  Scale,
  ChevronDown,
  ChevronRight,
  File,
  FileCheck,
  FilePlus,
  FileX,
  Briefcase,
  Award,
  Timer,
  CalendarCheck
} from 'lucide-react'

// Import Contract Modals
import {
  CreateContractModal,
  ViewContractDetailsModal,
  RenewContractModal,
  AmendContractModal,
  TerminateContractModal,
  ContractData,
  RenewContractData,
  AmendContractData,
  TerminateContractData
} from '@/components/procurement/ContractModals'
import {
  procurementContractService,
  toBackendContractType,
  type VendorContractRecord,
} from '@/services/procurement-contract.service'
import { AttachmentsService } from '@/services/attachments.service'
import { exportToCsv } from '@/lib/export'
import { openUrl } from '@/lib/safe-url';

const CONTRACT_ENTITY = 'vendor_contract'

interface Contract {
  id: string
  contractNumber: string
  title: string
  vendorName: string
  vendorCode: string
  type: 'purchase' | 'service' | 'maintenance' | 'lease' | 'nda' | 'framework'
  status: 'draft' | 'active' | 'expired' | 'terminated' | 'renewed' | 'under_review'
  value: number
  currency: string
  startDate: string
  endDate: string
  renewalDate?: string
  department: string
  owner: string
  category: string
  paymentTerms: string
  autoRenew: boolean
  renewalNotice: number // days
  compliance: number // percentage
  risk: 'low' | 'medium' | 'high'
  documents: {
    id?: string
    url?: string
    type: string
    name: string
    uploadDate: string
    size: string
  }[]
  milestones: {
    title: string
    date: string
    status: 'pending' | 'completed' | 'overdue'
    value?: number
  }[]
  amendments: number
  lastReviewDate?: string
  nextReviewDate?: string
  tags?: string[]
  terminationReason?: string
  history?: VendorContractRecord['lifecycleHistory']
}

interface ContractStats {
  total: number
  active: number
  expiringSoon: number
  expired: number
  totalValue: number
  avgCompliance: number
  highRisk: number
  pendingRenewal: number
}

export default function ContractsPage() {
  const [contracts, setContracts] = useState<Contract[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isActioning, setIsActioning] = useState(false)

  const loadContracts = async (): Promise<void> => {
      setIsLoading(true)
      setLoadError(null)
      try {
        // Backend (NestJS vendor_contracts) returns raw ORM shape
        // (contractType/totalValue/autoRenewal/timestamps); map to the page model.
        const raw = (await procurementContractService.getContracts()) as Array<VendorContractRecord & Record<string, any>>
        const typeMap: Record<string, Contract['type']> = {
          purchase: 'purchase', service: 'service', maintenance: 'maintenance',
          lease: 'lease', nda: 'nda', framework: 'framework',
          rate: 'framework', quantity: 'framework', value: 'framework',
        }
        const statusMap: Record<string, Contract['status']> = {
          draft: 'draft', active: 'active', expired: 'expired',
          terminated: 'terminated', renewed: 'renewed',
          pending_approval: 'under_review', suspended: 'under_review',
        }
        const toDate = (v: any) => (v ? String(v).split('T')[0] : '')
        const mapped: Contract[] = (raw || []).map((c: any) => ({
          id: String(c?.id ?? ''),
          contractNumber: c?.contractNumber ?? '',
          title: c?.title ?? '',
          vendorName: c?.vendorName ?? '',
          vendorCode: c?.vendorCode ?? '',
          type: typeMap[c?.contractType] ?? 'framework',
          status: statusMap[c?.status] ?? 'draft',
          value: Number(c?.totalValue ?? 0),
          currency: c?.currency ?? 'INR',
          startDate: toDate(c?.startDate),
          endDate: toDate(c?.endDate),
          renewalDate: c?.terminationDate ? toDate(c?.terminationDate) : undefined,
          department: c?.department ?? '',
          terminationReason: c?.terminationReason ?? undefined,
          history: Array.isArray(c?.lifecycleHistory) ? c.lifecycleHistory : [],
          owner: c?.createdBy ?? '',
          category: c?.category ?? '',
          paymentTerms: c?.paymentTerms ?? '',
          autoRenew: Boolean(c?.autoRenewal),
          renewalNotice: Number(c?.renewalNoticeDays ?? 0),
          compliance: Number(c?.utilizationPercentage ?? 0),
          risk: 'low',
          documents: Array.isArray(c?.documents) ? c.documents : [],
          milestones: Array.isArray(c?.milestones) ? c.milestones : [],
          amendments: Array.isArray(c?.priceRevisionHistory) ? (c.priceRevisionHistory ?? []).length : 0,
          lastReviewDate: c?.approvedAt ? toDate(c?.approvedAt) : undefined,
          nextReviewDate: undefined,
          tags: Array.isArray(c?.tags) ? c.tags : undefined,
        }))
        setContracts(mapped)
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load contracts')
        setContracts([])
      } finally {
        setIsLoading(false)
      }
  }

  useEffect(() => {
    loadContracts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [selectedStatus, setSelectedStatus] = useState('all')
  const [selectedType, setSelectedType] = useState('all')
  const [selectedRisk, setSelectedRisk] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [expandedContract, setExpandedContract] = useState<string | null>(null)
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null)

  // Modal state management
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false)
  const [isAmendModalOpen, setIsAmendModalOpen] = useState(false)
  const [isTerminateModalOpen, setIsTerminateModalOpen] = useState(false)

  // Contract mutation handlers (wired to procurementContractService)
  const runAction = async (fn: () => Promise<unknown>, closeModal: () => void) => {
    setIsActioning(true)
    setActionError(null)
    try {
      await fn()
      closeModal()
      await loadContracts()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed. Please try again.')
    } finally {
      setIsActioning(false)
    }
  }

  const handleCreateContract = (data: ContractData) =>
    runAction(
      () =>
        procurementContractService.createContract({
          title: data.title,
          contractType: toBackendContractType(data.type),
          vendorId: data.vendorCode || data.vendorName,
          vendorName: data.vendorName,
          vendorCode: data.vendorCode || undefined,
          startDate: data.startDate,
          endDate: data.endDate,
          totalValue: Number(data.value) || 0,
          currency: (data.currency || 'INR').slice(0, 3),
          paymentTerms: data.paymentTerms || undefined,
          department: data.department || undefined,
          autoRenewal: Boolean(data.autoRenew),
          renewalNoticeDays: Number(data.renewalNotice) || 0,
          description: data.category ? `Category: ${data.category}` : undefined,
        }),
      () => setIsCreateModalOpen(false)
    )

  const handleRenewContract = (data: RenewContractData) => {
    if (!selectedContract) return
    return runAction(
      () =>
        procurementContractService.renewContract(selectedContract.id, {
          newEndDate: data.newEndDate,
          newStartDate: data.newStartDate || undefined,
          newValue: Number.isFinite(Number(data.newValue)) && data.newValue ? Number(data.newValue) : undefined,
          renewalType: data.renewalType,
          notes: [data.valueChangeReason, data.changesDescription].filter(Boolean).join(' | ') || undefined,
        }),
      () => setIsRenewModalOpen(false)
    )
  }

  const handleAmendContract = (data: AmendContractData) => {
    if (!selectedContract) return
    const valueChange = (data.changes ?? []).find((c) => /value|amount|price/i.test(c.field) && c.newValue)
    const endChange = (data.changes ?? []).find((c) => /end/i.test(c.field) && c.newValue)
    const termsChange = (data.changes ?? []).find((c) => /payment/i.test(c.field) && c.newValue)
    const summary = data.changes
      .filter((c) => c.field)
      .map((c) => `${c.field}: ${c.oldValue} -> ${c.newValue}${c.reason ? ` (${c.reason})` : ''}`)
      .join('; ')
    return runAction(
      () =>
        procurementContractService.amendContract(selectedContract.id, {
          amendmentType: data.amendmentType,
          description: [data.description, summary].filter(Boolean).join(' - ') || 'Amendment',
          effectiveDate: data.effectiveDate || undefined,
          newValue: valueChange && Number.isFinite(Number(valueChange.newValue)) ? Number(valueChange.newValue) : undefined,
          newEndDate: endChange && !Number.isNaN(Date.parse(endChange.newValue)) ? endChange.newValue : undefined,
          paymentTerms: termsChange ? termsChange.newValue : undefined,
        }),
      () => setIsAmendModalOpen(false)
    )
  }

  const handleTerminateContract = (data: TerminateContractData) => {
    if (!selectedContract) return
    return runAction(
      () =>
        procurementContractService.terminateContract(selectedContract.id, {
          reason: [data.reason, data.exitObligations].filter(Boolean).join(' - ') || 'Terminated',
          terminationDate: data.terminationDate || undefined,
          terminationType: data.terminationType,
          penaltyAmount: data.penaltyApplicable && data.penaltyAmount ? Number(data.penaltyAmount) : undefined,
        }),
      () => setIsTerminateModalOpen(false)
    )
  }

  const handleSendForReview = (contract: Contract) =>
    runAction(
      () => procurementContractService.submitContract(contract.id),
      () => {}
    )

  const handleApprove = (contract: Contract) =>
    runAction(() => procurementContractService.approveContract(contract.id), () => {})

  const handleReject = (contract: Contract) => {
    const reason = window.prompt(`Why is ${contract.contractNumber} being sent back to draft?`)
    if (!reason || !reason.trim()) return
    return runAction(() => procurementContractService.rejectContract(contract.id, reason.trim()), () => {})
  }

  // ---- Documents (stored as attachments of the contract) ----
  const [documents, setDocuments] = useState<Record<string, Contract['documents']>>({})
  const [uploadFiles, setUploadFiles] = useState<File[]>([])

  const loadDocuments = async (contractId: string) => {
    try {
      const list = await AttachmentsService.list(CONTRACT_ENTITY, contractId)
      setDocuments((prev) => ({
        ...prev,
        [contractId]: list.map((a) => ({
          id: a.id,
          type: a.mimeType,
          name: a.fileName,
          uploadDate: a.createdAt?.slice(0, 10) ?? '',
          size: `${Math.max(1, Math.round(a.size / 1024))} KB`,
          url: AttachmentsService.downloadUrl(a.id),
        })),
      }))
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load documents')
    }
  }

  const toggleExpanded = (contractId: string) => {
    const next = expandedContract === contractId ? null : contractId
    setExpandedContract(next)
    if (next && !documents[next]) void loadDocuments(next)
  }

  const handleUploadDocuments = async () => {
    if (!selectedContract || uploadFiles.length === 0) return
    await runAction(
      () => Promise.all(uploadFiles.map((f) => AttachmentsService.upload(f, CONTRACT_ENTITY, selectedContract.id))),
      () => {
        setShowUploadModal(false)
        setUploadFiles([])
      }
    )
    await loadDocuments(selectedContract.id)
  }

  const handleExport = () =>
    exportToCsv(
      'vendor-contracts',
      filteredContracts.map((c) => ({
        contractNumber: c.contractNumber,
        title: c.title,
        vendor: c.vendorName,
        vendorCode: c.vendorCode,
        type: c.type,
        status: c.status,
        value: c.value,
        currency: c.currency,
        startDate: c.startDate,
        endDate: c.endDate,
        department: c.department,
        paymentTerms: c.paymentTerms,
        autoRenew: c.autoRenew ? 'yes' : 'no',
      }))
    )

  /** Import contracts from a spreadsheet: one draft per row. */
  const handleImport = async (file: File | undefined) => {
    if (!file) return
    await runAction(async () => {
      const { rows } = await AttachmentsService.parseSpreadsheet(file)
      const pick = (r: Record<string, string>, ...keys: string[]) => {
        const k = Object.keys(r).find((h) => keys.includes(h.toLowerCase().replace(/[^a-z]/g, '')))
        return k ? String(r[k]).trim() : ''
      }
      const errors: string[] = []
      let created = 0
      for (const [i, r] of rows.entries()) {
        const title = pick(r, 'title', 'contract', 'contracttitle')
        const vendorName = pick(r, 'vendor', 'vendorname', 'supplier')
        const vendorCode = pick(r, 'vendorcode', 'vendorid', 'suppliercode')
        const startDate = pick(r, 'startdate', 'start')
        const endDate = pick(r, 'enddate', 'end')
        if (!title || !vendorName || !startDate || !endDate) {
          errors.push(`row ${i + 2}: title, vendor, start date and end date are required`)
          continue
        }
        try {
          await procurementContractService.createContract({
            title,
            vendorId: vendorCode || vendorName,
            vendorName,
            vendorCode: vendorCode || undefined,
            startDate,
            endDate,
            totalValue: Number(pick(r, 'value', 'totalvalue', 'amount')) || 0,
            currency: (pick(r, 'currency') || 'INR').slice(0, 3),
            contractType: toBackendContractType(pick(r, 'type', 'contracttype').toLowerCase()),
            department: pick(r, 'department') || undefined,
            paymentTerms: pick(r, 'paymentterms') || undefined,
          })
          created++
        } catch (err) {
          errors.push(`row ${i + 2}: ${err instanceof Error ? err.message : 'failed'}`)
        }
      }
      if (errors.length) {
        throw new Error(`Imported ${created} of ${rows.length} contracts. ${errors.slice(0, 5).join('; ')}`)
      }
    }, () => {})
  }

  const stats: ContractStats = {
    total: contracts.length,
    active: contracts.filter(c => c.status === 'active').length,
    expiringSoon: contracts.filter(c => {
      if (c.status !== 'active') return false
      const endDate = new Date(c.endDate)
      const today = new Date()
      const daysUntilExpiry = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
      return daysUntilExpiry <= 90 && daysUntilExpiry > 0
    }).length,
    expired: contracts.filter(c => c.status === 'expired').length,
    totalValue: contracts.reduce((sum, c) => sum + (Number(c.value) || 0), 0),
    avgCompliance: Math.round(contracts.reduce((sum, c) => sum + (Number(c.compliance) || 0), 0) / (contracts.length || 1)),
    highRisk: contracts.filter(c => c.risk === 'high').length,
    pendingRenewal: contracts.filter(c => {
      if (!c.renewalDate) return false
      const renewalDate = new Date(c.renewalDate)
      const today = new Date()
      return renewalDate <= today && c.status === 'active'
    }).length
  }

  const getStatusColor = (status: string) => {
    const colors = {
      draft: 'bg-gray-100 text-gray-700 border-gray-300',
      active: 'bg-green-100 text-green-700 border-green-300',
      expired: 'bg-red-100 text-red-700 border-red-300',
      terminated: 'bg-orange-100 text-orange-700 border-orange-300',
      renewed: 'bg-blue-100 text-blue-700 border-blue-300',
      under_review: 'bg-yellow-100 text-yellow-700 border-yellow-300'
    }
    return colors[status as keyof typeof colors] || colors.draft
  }

  const getRiskColor = (risk: string) => {
    const colors = {
      low: 'bg-green-100 text-green-700',
      medium: 'bg-yellow-100 text-yellow-700',
      high: 'bg-red-100 text-red-700'
    }
    return colors[risk as keyof typeof colors] || colors.low
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'purchase':
        return <FileText className="h-4 w-4" />
      case 'service':
        return <Briefcase className="h-4 w-4" />
      case 'maintenance':
        return <Shield className="h-4 w-4" />
      case 'lease':
        return <Building2 className="h-4 w-4" />
      case 'nda':
        return <Key className="h-4 w-4" />
      case 'framework':
        return <Scale className="h-4 w-4" />
      default:
        return <FileText className="h-4 w-4" />
    }
  }

  const calculateDaysUntilExpiry = (endDate: string) => {
    const end = new Date(endDate)
    const today = new Date()
    const days = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    return days
  }

  const filteredContracts = contracts.filter(contract => {
    const matchesStatus = selectedStatus === 'all' || contract.status === selectedStatus
    const matchesType = selectedType === 'all' || contract.type === selectedType
    const matchesRisk = selectedRisk === 'all' || contract.risk === selectedRisk
    const matchesSearch =
      (contract.contractNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (contract.title ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (contract.vendorName ?? '').toLowerCase().includes(searchTerm.toLowerCase())

    return matchesStatus && matchesType && matchesRisk && matchesSearch
  })

  return (
    <div className="p-6 space-y-3">
      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading contracts…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {actionError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {actionError}
          <button onClick={() => setActionError(null)} className="ml-auto text-red-600 hover:text-red-800">Dismiss</button>
        </div>
      )}
      {!isLoading && !loadError && contracts.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
          No contracts found.
        </div>
      )}
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Contract Management</h1>
          <p className="text-gray-500 mt-1">Manage vendor contracts, track compliance and renewals</p>
        </div>
        <div className="flex gap-3">
          <label
            className={`px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 cursor-pointer ${isActioning ? 'opacity-50 pointer-events-none' : ''}`}
            title="Spreadsheet with title, vendor, vendor code, start date, end date, value columns"
          >
            <Upload className="h-4 w-4" />
            Import
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                void handleImport(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          <button
            onClick={handleExport}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            New Contract
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-8 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <FileText className="h-8 w-8 text-gray-400" />
          </div>
          <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
          <p className="text-sm text-gray-500 mt-1">Total Contracts</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-8 w-8 text-green-500" />
          </div>
          <p className="text-2xl font-bold text-green-600">{stats.active}</p>
          <p className="text-sm text-gray-500 mt-1">Active</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="h-8 w-8 text-yellow-500" />
            {stats.expiringSoon > 0 && (
              <span className="animate-pulse">
                <Bell className="h-4 w-4 text-yellow-600" />
              </span>
            )}
          </div>
          <p className="text-2xl font-bold text-yellow-600">{stats.expiringSoon}</p>
          <p className="text-sm text-gray-500 mt-1">Expiring Soon</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <FileX className="h-8 w-8 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-600">{stats.expired}</p>
          <p className="text-sm text-gray-500 mt-1">Expired</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="h-8 w-8 text-purple-500" />
          </div>
          <p className="text-2xl font-bold text-purple-600">${((Number(stats.totalValue) || 0) / 1000000).toFixed(1)}M</p>
          <p className="text-sm text-gray-500 mt-1">Total Value</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Shield className="h-8 w-8 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-blue-600">{stats.avgCompliance}%</p>
          <p className="text-sm text-gray-500 mt-1">Compliance</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-600">{stats.highRisk}</p>
          <p className="text-sm text-gray-500 mt-1">High Risk</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <RefreshCw className="h-8 w-8 text-orange-500" />
            {stats.pendingRenewal > 0 && (
              <span className="animate-pulse">
                <Bell className="h-4 w-4 text-orange-600" />
              </span>
            )}
          </div>
          <p className="text-2xl font-bold text-orange-600">{stats.pendingRenewal}</p>
          <p className="text-sm text-gray-500 mt-1">Due Renewal</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex flex-col lg:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search contracts, vendors..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="terminated">Terminated</option>
              <option value="renewed">Renewed</option>
              <option value="under_review">Under Review</option>
            </select>

            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Types</option>
              <option value="purchase">Purchase</option>
              <option value="service">Service</option>
              <option value="maintenance">Maintenance</option>
              <option value="lease">Lease</option>
              <option value="nda">NDA</option>
              <option value="framework">Framework</option>
            </select>

            <select
              value={selectedRisk}
              onChange={(e) => setSelectedRisk(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Risk Levels</option>
              <option value="low">Low Risk</option>
              <option value="medium">Medium Risk</option>
              <option value="high">High Risk</option>
            </select>
          </div>
        </div>
      </div>

      {/* Contracts List */}
      <div className="space-y-2">
        {filteredContracts.map((contract) => {
          const daysUntilExpiry = calculateDaysUntilExpiry(contract.endDate)
          const isExpanded = expandedContract === contract.id

          return (
            <div key={contract.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              {/* Contract Header */}
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-2 flex-1">
                    <div className="p-2 bg-gray-100 rounded-lg">
                      {getTypeIcon(contract.type)}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="font-semibold text-gray-900">{contract.title}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(contract.status)}`}>
                          {contract.status}
                        </span>
                        {contract.autoRenew && (
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs flex items-center gap-1">
                            <RefreshCw className="h-3 w-3" />
                            Auto-Renew
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${getRiskColor(contract.risk)}`}>
                          {contract.risk} risk
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                        <span className="flex items-center gap-1">
                          <Building2 className="h-3 w-3" />
                          {contract.vendorName}
                        </span>
                        <span className="flex items-center gap-1">
                          <FileText className="h-3 w-3" />
                          {contract.contractNumber}
                        </span>
                        <span className="flex items-center gap-1">
                          <User className="h-3 w-3" />
                          {contract.owner}
                        </span>
                        {contract.value > 0 && (
                          <span className="flex items-center gap-1 font-medium text-gray-900">
                            <DollarSign className="h-3 w-3" />
                            {contract.currency} {(contract.value ?? 0).toLocaleString()}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-4 gap-2 mb-3">
                        <div>
                          <p className="text-xs text-gray-500">Start Date</p>
                          <p className="text-sm font-medium text-gray-900">{contract.startDate}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">End Date</p>
                          <p className="text-sm font-medium text-gray-900">{contract.endDate}</p>
                          {contract.status === 'active' && daysUntilExpiry <= 90 && daysUntilExpiry > 0 && (
                            <p className="text-xs text-yellow-600 mt-1">
                              Expires in {daysUntilExpiry} days
                            </p>
                          )}
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Compliance</p>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                              <div
                                className={`h-1.5 rounded-full ${
                                  contract.compliance >= 90 ? 'bg-green-600' :
                                  contract.compliance >= 70 ? 'bg-yellow-600' : 'bg-red-600'
                                }`}
                                style={{ width: `${contract.compliance}%` }}
                              />
                            </div>
                            <span className="text-sm font-medium">{contract.compliance}%</span>
                          </div>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Documents</p>
                          <p className="text-sm font-medium text-gray-900 flex items-center gap-1">
                            <Paperclip className="h-3 w-3" />
                            {(contract.documents ?? []).length} files
                          </p>
                        </div>
                      </div>

                      {contract.tags && (contract.tags ?? []).length > 0 && (
                        <div className="flex gap-2">
                          {(contract.tags ?? []).map((tag) => (
                            <span key={tag} className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleExpanded(contract.id)}
                      className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        setSelectedContract(contract)
                        setIsViewModalOpen(true)
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                    >
                      <Eye className="h-4 w-4 text-gray-600" />
                      <span className="text-gray-700">View</span>
                    </button>
                    <button
                      onClick={() => {
                        setSelectedContract(contract)
                        setIsAmendModalOpen(true)
                      }}
                      disabled={contract.status !== 'active'}
                      title={contract.status === 'active' ? 'Amend this contract' : 'Only active contracts can be amended'}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm disabled:opacity-50"
                    >
                      <Edit className="h-4 w-4 text-gray-600" />
                      <span className="text-gray-700">Amend</span>
                    </button>
                    <button
                      onClick={() => toggleExpanded(contract.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                    >
                      <MoreVertical className="h-4 w-4 text-gray-600" />
                      <span className="text-gray-700">More</span>
                    </button>
                  </div>
                </div>

                {/* Expanded Content */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t space-y-2">
                    {/* Documents Section */}
                    <div>
                      <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        Documents
                      </h4>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {(documents[contract.id] ?? contract.documents).map((doc, index) => (
                          <div key={index} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                            <File className="h-5 w-5 text-gray-400" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">{doc.name}</p>
                              <p className="text-xs text-gray-500">{doc.type} • {doc.size}</p>
                            </div>
                            <button
                              onClick={() => doc.id && openUrl(AttachmentsService.downloadUrl(doc.id), '_blank')}
                              disabled={!doc.id}
                              className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm disabled:opacity-50"
                            >
                              <Download className="h-4 w-4 text-gray-600" />
                              <span className="text-gray-700">Download</span>
                            </button>
                          </div>
                        ))}
                        <button
                          onClick={() => {
                            setSelectedContract(contract)
                            setShowUploadModal(true)
                          }}
                          className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-gray-300 rounded-lg hover:border-gray-400 text-gray-600"
                        >
                          <Plus className="h-4 w-4" />
                          <span className="text-sm">Add Document</span>
                        </button>
                      </div>
                    </div>

                    {/* Milestones Section */}
                    {(contract.milestones ?? []).length > 0 && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                          <CalendarCheck className="h-4 w-4" />
                          Milestones
                        </h4>
                        <div className="space-y-2">
                          {(contract.milestones ?? []).map((milestone, index) => (
                            <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                              <div className="flex items-center gap-3">
                                {milestone.status === 'completed' ? (
                                  <CheckCircle className="h-5 w-5 text-green-600" />
                                ) : milestone.status === 'overdue' ? (
                                  <AlertCircle className="h-5 w-5 text-red-600" />
                                ) : (
                                  <Clock className="h-5 w-5 text-yellow-600" />
                                )}
                                <div>
                                  <p className="text-sm font-medium text-gray-900">{milestone.title}</p>
                                  <p className="text-xs text-gray-500">Due: {milestone.date}</p>
                                </div>
                              </div>
                              {milestone.value && (
                                <span className="text-sm font-medium text-gray-900">
                                  ${(milestone.value ?? 0).toLocaleString()}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Actions Bar */}
                    <div className="flex gap-3 pt-3 border-t">
                      {contract.status === 'draft' && (
                      <button
                        onClick={() => handleSendForReview(contract)}
                        disabled={isActioning}
                        className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center gap-1 disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" />
                        Send for Review
                      </button>
                      )}
                      {contract.status === 'under_review' && (
                        <>
                          <button
                            onClick={() => handleApprove(contract)}
                            disabled={isActioning}
                            className="px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm flex items-center gap-1 disabled:opacity-50"
                          >
                            <CheckCircle className="h-4 w-4" />
                            Approve
                          </button>
                          <button
                            onClick={() => handleReject(contract)}
                            disabled={isActioning}
                            className="px-3 py-1.5 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-1 disabled:opacity-50"
                          >
                            <FileX className="h-4 w-4" />
                            Send Back
                          </button>
                        </>
                      )}
                      {(contract.status === 'active' || contract.status === 'expired') && (
                      <button
                        onClick={() => {
                          setSelectedContract(contract)
                          setIsRenewModalOpen(true)
                        }}
                        className="px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm flex items-center gap-1"
                      >
                        <RefreshCw className="h-4 w-4" />
                        Renew Contract
                      </button>
                      )}
                      {contract.status === 'active' && (
                      <>
                      <button
                        onClick={() => {
                          setSelectedContract(contract)
                          setIsAmendModalOpen(true)
                        }}
                        className="px-3 py-1.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-sm flex items-center gap-1"
                      >
                        <FilePlus className="h-4 w-4" />
                        Add Amendment
                      </button>
                      <button
                        onClick={() => {
                          setSelectedContract(contract)
                          setIsTerminateModalOpen(true)
                        }}
                        className="px-3 py-1.5 text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50 text-sm flex items-center gap-1"
                      >
                        <AlertCircle className="h-4 w-4" />
                        Terminate
                      </button>
                      </>
                      )}
                    </div>
                    {contract.history && (contract.history ?? []).length > 0 && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                          <Activity className="h-4 w-4" />
                          History
                        </h4>
                        <ul className="space-y-1 text-xs text-gray-600">
                          {(contract.history ?? []).map((h, i) => (
                            <li key={i}>
                              <span className="font-medium capitalize">{h.action}</span> by {h.by} on{' '}
                              {h.at.slice(0, 10)}
                              {h.note ? ` - ${h.note}` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Upload Modal */}
      {showUploadModal && selectedContract && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-3 w-full max-w-2xl">
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-lg font-semibold">Upload Document</h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-2">
              <p className="text-sm text-gray-600 mb-2">
                Contract: {selectedContract.contractNumber} - {selectedContract.title}
              </p>
            </div>

            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8">
              <div className="text-center">
                <Upload className="h-12 w-12 text-gray-400 mb-2" />
                <p className="text-gray-600 mb-2">Drop files here or click to upload</p>
                <p className="text-sm text-gray-500 mb-2">
                  Supported formats: PDF, DOC, DOCX, XLS, XLSX (Max 25MB)
                </p>
                <input
                  type="file"
                  multiple
                  className="hidden"
                  id="contract-upload"
                  onChange={(e) => setUploadFiles(Array.from(e.target.files ?? []))}
                />
                {uploadFiles.length > 0 && (
                  <p className="mt-2 text-sm text-gray-700">{uploadFiles.map((f) => f.name).join(', ')}</p>
                )}
                <label
                  htmlFor="contract-upload"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer inline-flex items-center gap-2"
                >
                  <Upload className="h-4 w-4" />
                  Choose Files
                </label>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-3">
              <button
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleUploadDocuments}
                disabled={isActioning || uploadFiles.length === 0}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                Upload Documents
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contract Modals */}
      <CreateContractModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateContract}
      />

      <ViewContractDetailsModal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        contract={
          selectedContract
            ? ({ ...selectedContract, documents: documents[selectedContract.id] ?? selectedContract.documents } as ContractData)
            : null
        }
      />

      <RenewContractModal
        isOpen={isRenewModalOpen}
        onClose={() => setIsRenewModalOpen(false)}
        contract={selectedContract as ContractData | null}
        onSubmit={handleRenewContract}
      />

      <AmendContractModal
        isOpen={isAmendModalOpen}
        onClose={() => setIsAmendModalOpen(false)}
        contract={selectedContract as ContractData | null}
        onSubmit={handleAmendContract}
      />

      <TerminateContractModal
        isOpen={isTerminateModalOpen}
        onClose={() => setIsTerminateModalOpen(false)}
        contract={selectedContract as ContractData | null}
        onSubmit={handleTerminateContract}
      />
    </div>
  )
}

function X({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  )
}