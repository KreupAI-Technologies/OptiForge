'use client'

import { dateTimeText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react'
import { procurementContractService, type ContractInsights } from '@/services/procurement-contract.service'
import { money } from '@/components/ui/LiveTabShell'
import { exportToCsv } from '@/lib/export'
import { byType, deadlines, lifecycle, valueTrend } from './contract-insights'
import { useRouter } from 'next/navigation'
import {
  FileText,
  Calendar,
  DollarSign,
  AlertTriangle,
  Clock,
  CheckCircle,
  XCircle,
  TrendingUp,
  Shield,
  Users,
  Building2,
  RefreshCw,
  Download,
  Upload,
  Search,
  Filter,
  Plus,
  Edit,
  Eye,
  Bell,
  Timer,
  Award,
  Briefcase,
  Tag,
  Activity,
  BarChart3,
  PieChart,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  Mail,
  Phone,
  MapPin,
  Paperclip,
  MessageSquare,
  Settings,
  MoreVertical,
  AlertCircle,
  CheckSquare,
  XSquare,
  Copy,
  Archive,
  Trash2,
  Star,
  GitBranch,
  Key,
  Lock,
  Unlock,
  FileEdit,
  Zap,
  Target
} from 'lucide-react'
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart as RePieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  RadialBarChart,
  RadialBar,
  ComposedChart,
  Scatter
} from 'recharts'

interface Contract {
  id: string
  title: string
  supplier: string
  type: 'master' | 'purchase' | 'service' | 'nda' | 'framework'
  status: 'draft' | 'negotiation' | 'active' | 'expiring' | 'expired' | 'terminated' | 'suspended'
  value: number
  startDate: string
  endDate: string
  renewalDate?: string
  owner: string
  department: string
  /** Share of register checks passed (live contracts only). */
  compliance: number | null
  risk: 'low' | 'medium' | 'high' | null
  autoRenew: boolean
  notifications: number
  utilization: number | null
  orderedValue: number
  issues: { key: string; label: string; severity: string }[]
}

interface ContractMilestone {
  id: string
  contractId: string
  title: string
  dueDate: string
  status: 'pending' | 'completed' | 'overdue'
  value?: number
  responsible: string
}

export default function ContractManagement() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState('overview')
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null)
  const [filterStatus, setFilterStatus] = useState('all')
  const [showRenewalAlert, setShowRenewalAlert] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const [contracts, setContracts] = useState<Contract[]>([])

  const contractTypeMap: Record<string, Contract['type']> = {
    MASTER: 'master', PURCHASE: 'purchase', SERVICE: 'service', NDA: 'nda', FRAMEWORK: 'framework',
  }
  const contractStatusMap: Record<string, Contract['status']> = {
    DRAFT: 'draft', NEGOTIATION: 'negotiation', PENDING_APPROVAL: 'negotiation', ACTIVE: 'active',
    EXPIRING: 'expiring', EXPIRED: 'expired', TERMINATED: 'terminated',
    SUSPENDED: 'suspended', RENEWED: 'active',
  }
  const [insights, setInsights] = useState<ContractInsights | null>(null)

  const loadContracts = React.useCallback(async () => {
    try {
      const [raw, ins] = await Promise.all([
        procurementContractService.getContracts(),
        procurementContractService.getInsights(),
      ])
      setInsights(ins)
      const checked = new Map((ins.perContract ?? []).map((p) => [p.id, p]))
      if (Array.isArray(raw) && raw.length) {
        setContracts(raw.map((c: any, idx: number): Contract => ({
          id: c.contractNumber ?? c.id ?? `CTR-${idx + 1}`,
          title: c.title ?? c.name ?? 'Untitled Contract',
          supplier: c.vendorName ?? c.supplier ?? c.vendor?.name ?? '—',
          type: contractTypeMap[String(c.contractType ?? c.type ?? '').toUpperCase()] ?? 'purchase',
          status: (() => {
            const st = contractStatusMap[String(c.status ?? '').toUpperCase()] ?? 'draft'
            const daysLeft = (new Date(c.endDate).getTime() - Date.now()) / 86_400_000
            return st === 'active' && daysLeft <= 30 ? 'expiring' : st
          })(),
          value: Number(c.totalValue ?? c.value ?? 0),
          startDate: (c.startDate ?? '').toString().slice(0, 10),
          endDate: (c.endDate ?? '').toString().slice(0, 10),
          renewalDate: c.renewalDate ? c.renewalDate.toString().slice(0, 10) : undefined,
          owner: c.owner ?? c.ownerName ?? '—',
          department: c.department ?? '—',
          compliance: checked.get(c.id)?.compliance ?? null,
          risk: checked.get(c.id)?.risk ?? null,
          autoRenew: Boolean(c.autoRenewal ?? c.autoRenew),
          notifications: checked.get(c.id)?.issues.length ?? 0,
          utilization: checked.get(c.id)?.utilization ?? null,
          orderedValue: checked.get(c.id)?.orderedValue ?? 0,
          issues: checked.get(c.id)?.issues ?? [],
          _backendId: c.id ?? undefined,
        } as Contract & { _backendId?: string })))
      } else {
        setContracts([])
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load contracts')
    }
  }, [])

  // Wire the genuine renew mutation to the backend endpoint
  // (POST /procurement/contracts/:id/renew) then refresh the list.
  const renewContractById = async (backendId: string | undefined, label: string) => {
    if (!backendId) {
      setActionError(`Cannot renew ${label}: missing contract id.`)
      return
    }
    setActionBusy(true)
    setActionError(null)
    try {
      const current = contracts.find((c) => (c as Contract & { _backendId?: string })._backendId === backendId)
      const suggested = new Date(current?.endDate || Date.now())
      suggested.setFullYear(suggested.getFullYear() + 1)
      const newEndDate = window.prompt('Renew until (YYYY-MM-DD)', suggested.toISOString().slice(0, 10))?.trim()
      if (!newEndDate) return
      await procurementContractService.renewContract(backendId, { newEndDate })
      await loadContracts()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to renew ${label}`)
    } finally {
      setActionBusy(false)
    }
  }

  // Handler functions
  // New contracts need vendor, dates and value: the full form is on the contracts register.
  const handleCreateContract = () => {
    router.push('/procurement/contracts');
  };

  const handleEditContract = async (contract: Contract) => {
    if (contract.status !== 'draft') {
      setActionError(`Only draft contracts can be edited; amend ${contract.id} instead.`);
      return;
    }
    const backendId = (contract as Contract & { _backendId?: string })._backendId;
    if (!backendId) {
      setActionError(`Cannot edit ${contract.id}: missing contract id.`);
      return;
    }
    const title = window.prompt('Contract title', contract.title)?.trim();
    if (!title || title === contract.title) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await procurementContractService.updateContract(backendId, { title });
      await loadContracts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to update ${contract.id}`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRenewContract = (contract: Contract) => {
    const backendId = (contract as Contract & { _backendId?: string })._backendId;
    if (!confirm(`Renew contract ${contract.id} — ${contract.title}?`)) return;
    void renewContractById(backendId, contract.id);
  };

  const handleAmendContract = async (contract: Contract) => {
    if (contract.status !== 'active') {
      setActionError(`Cannot amend ${contract.status} contract ${contract.id} — amendments require ACTIVE status.`);
      return;
    }
    const backendId = (contract as Contract & { _backendId?: string })._backendId;
    if (!backendId) {
      setActionError(`Cannot amend ${contract.id}: missing contract id.`);
      return;
    }
    const note = window.prompt('Amendment note (scope / financial / timeline change)')?.trim();
    if (!note) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await procurementContractService.amendContract(backendId, { amendmentType: 'other', description: note });
      await loadContracts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to amend ${contract.id}`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleTerminateContract = async (contract: Contract) => {
    if (contract.status === 'terminated' || contract.status === 'expired') {
      setActionError(`Contract ${contract.id} is already ${contract.status}.`);
      return;
    }
    const backendId = (contract as Contract & { _backendId?: string })._backendId;
    if (!backendId) {
      setActionError(`Cannot terminate ${contract.id}: missing contract id.`);
      return;
    }
    const reason = window.prompt(`Terminate contract ${contract.id} — ${contract.title}?\n\nEnter termination reason:`)?.trim();
    if (!reason) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await procurementContractService.terminateContract(backendId, { reason });
      await loadContracts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to terminate ${contract.id}`);
    } finally {
      setActionBusy(false);
    }
  };

  // Hard-delete a contract via DELETE /procurement/contracts/:id, then refresh.
  const handleDeleteContract = async (contract: Contract) => {
    const backendId = (contract as Contract & { _backendId?: string })._backendId;
    if (!backendId) {
      setActionError(`Cannot delete ${contract.id}: missing contract id.`);
      return;
    }
    if (!confirm(`Permanently delete contract ${contract.id} — ${contract.title}?\n\nThis cannot be undone.`)) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await procurementContractService.deleteContract(backendId);
      await loadContracts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to delete ${contract.id}`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleViewTerms = (contract: Contract) => setSelectedContract(contract);

  const handleExportContract = () =>
    exportToCsv(
      'contract-register',
      contracts.map((c) => ({
        contract: c.id,
        title: c.title,
        supplier: c.supplier,
        type: c.type,
        status: c.status,
        value: c.value,
        startDate: c.startDate,
        endDate: c.endDate,
        department: c.department,
        autoRenew: c.autoRenew ? 'yes' : 'no',
      })),
    );

  const handleRefresh = () => {
    setActionError(null);
    void loadContracts();
  };

  const handleViewContract = (contract: Contract) => setSelectedContract(contract);

  useEffect(() => {
    void loadContracts()
  }, [loadContracts])

  const milestones = deadlines(contracts)
  const contractValueTrend = valueTrend(contracts)
  const contractsByType = byType(contracts)
  const contractLifecycle = lifecycle(contracts)
  const filteredContracts = contracts.filter((c) => {
    const q = searchTerm.trim().toLowerCase()
    return (
      (filterStatus === 'all' || c.status === filterStatus) &&
      (!q || [c.id, c.title, c.supplier, c.department].some((v) => String(v).toLowerCase().includes(q)))
    )
  })
  const sum = insights?.summary

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899']

  return (
    <div className="p-6 space-y-3 bg-gray-50 min-h-screen">
      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {actionBusy && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">Processing contract action...</div>
      )}
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <FileText className="w-8 h-8 text-blue-600" />
              Contract Management
            </h1>
            <p className="text-gray-600 mt-2">Manage contract lifecycle, compliance, and renewals</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handleRefresh} className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2" title="Refresh Data">
              <RefreshCw className="w-4 h-4" />
            </button>
            <button onClick={handleExportContract} className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2" title="Export Report">
              <Download className="w-4 h-4" />
              Export
            </button>
            <button onClick={handleCreateContract} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2" title="Create New Contract">
              <Plus className="w-4 h-4" />
              New Contract
            </button>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
          {[
            { label: 'Live Contracts', value: sum ? String(sum.live) : '—', sub: `${contracts.length} in the register`, Icon: FileText, cls: 'from-blue-50 to-blue-100 text-blue-600' },
            { label: 'Live Value', value: sum ? money(sum.liveValue) : '—', sub: 'Active and suspended', Icon: DollarSign, cls: 'from-green-50 to-green-100 text-green-600' },
            { label: 'Ordered Under Contract', value: sum ? money(sum.orderedUnderContract) : '—', sub: 'Committed POs with the vendor in term', Icon: TrendingUp, cls: 'from-emerald-50 to-emerald-100 text-emerald-600' },
            { label: 'Ending in 30 Days', value: sum ? String(sum.endingIn30Days) : '—', sub: `${insights?.renewals.length ?? 0} in the renewal window`, Icon: Clock, cls: 'from-amber-50 to-amber-100 text-amber-600' },
            { label: 'Checks Passed', value: sum?.averageCompliance != null ? `${sum.averageCompliance}%` : '—', sub: `${sum?.openIssues ?? 0} open issues`, Icon: Shield, cls: 'from-purple-50 to-purple-100 text-purple-600' },
            { label: 'High Risk', value: sum ? String(sum.highRisk) : '—', sub: `${sum?.mediumRisk ?? 0} medium`, Icon: AlertTriangle, cls: 'from-rose-50 to-rose-100 text-rose-600' },
          ].map(({ label, value, sub, Icon, cls }) => (
            <div key={label} className={`bg-gradient-to-br p-3 rounded-lg ${cls}`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">{label}</span>
                <Icon className="w-5 h-5" />
              </div>
              <div className="text-2xl font-bold text-gray-900">{value}</div>
              <div className="text-sm text-gray-600">{sub}</div>
            </div>
          ))}
        </div>

        {showRenewalAlert && !!insights?.renewals.length && (
          <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5" />
            <div className="flex-1">
              <h4 className="font-medium text-gray-900">Renewals need a decision</h4>
              <p className="text-sm text-gray-600 mt-1">
                {(insights.renewals ?? []).length} live contracts end within 90 days or are inside their renewal notice period;{' '}
                {(insights.renewals ?? []).filter((r) => !r.autoRenewal).length} do not renew automatically.
              </p>
            </div>
            <button onClick={() => setShowRenewalAlert(false)} className="text-gray-400 hover:text-gray-600">
              <XCircle className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {['overview', 'contracts', 'lifecycle', 'compliance', 'renewals', 'analytics'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
  activeTab === tab
    ? 'bg-white text-blue-600 shadow-sm'
    : 'text-gray-600 hover:text-gray-900'
} `}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'overview' && (
            <div className="space-y-3">
              {/* Contract Value Trend */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Contract Value Trend</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={contractValueTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" stroke="#6B7280" />
                    <YAxis stroke="#6B7280" tickFormatter={(value) => money(Number(value))} width={90} />
                    <Tooltip
                      formatter={(value: number) => money(value)}
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }}
                    />
                    <Legend />
                    <Area type="monotone" dataKey="active" fill="#DBEAFE" stroke="#3B82F6" name="Active Value" />
                    <Bar dataKey="new" fill="#10B981" name="New Contracts" />
                    <Bar dataKey="expired" fill="#EF4444" name="Expired" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {/* Contract Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Contracts by Type</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <RePieChart>
                      <Pie
                        data={contractsByType}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ type, percent }) => `${ type }: ${ (percent * 100).toFixed(0) }% `}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="count"
                      >
                        {contractsByType.map((entry, index) => (
                          <Cell key={`cell - ${ index } `} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </RePieChart>
                  </ResponsiveContainer>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Contract Lifecycle Stages</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <RadialBarChart cx="50%" cy="50%" innerRadius="10%" outerRadius="100%" data={contractLifecycle}>
                      <RadialBar label={{ position: 'insideStart', fill: '#fff' }} background dataKey="contracts">
                        {contractLifecycle.map((entry, index) => (
                          <Cell key={`cell - ${ index } `} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </RadialBar>
                      <Legend iconSize={10} layout="horizontal" verticalAlign="bottom" align="center" />
                      <Tooltip />
                    </RadialBarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Upcoming Milestones */}
              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">Upcoming Milestones & Deadlines</h3>
                </div>
                <div className="p-4 space-y-3">
                  {milestones.length === 0 && <div className="text-sm text-gray-500">No renewals or contract end dates in the next 90 days.</div>}
                  {milestones.map((milestone) => (
                    <div key={milestone.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                      <div className="flex items-center gap-2">
                        <div className={`p-2 rounded-lg ${
  milestone.status === 'completed' ? 'bg-green-100 text-green-600' :
    milestone.status === 'overdue' ? 'bg-red-100 text-red-600' :
      'bg-yellow-100 text-yellow-600'
} `}>
                          <CheckSquare className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-medium text-gray-900">{milestone.title}</div>
                          <div className="text-sm text-gray-600">Contract: {milestone.contractId} • {milestone.responsible}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-gray-900">{milestone.dueDate}</div>
                        {milestone.value && (
                          <div className="text-sm text-gray-600">${((Number(milestone.value) || 0) / 1000).toFixed(0)}K impact</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'contracts' && (
            <div className="space-y-2">
              {/* Filters */}
              <div className="flex items-center gap-2 mb-2">
                <div className="flex items-center gap-2 flex-1">
                  <Search className="w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search contracts..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="expiring">Expiring Soon</option>
                  <option value="negotiation">In Negotiation</option>
                  <option value="expired">Expired</option>
                  <option value="suspended">Suspended</option>
                  <option value="terminated">Terminated</option>
                  <option value="draft">Draft</option>
                </select>
                <button
                  onClick={() => {
                    setFilterStatus('all')
                    setSearchTerm('')
                  }}
                  className="px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition flex items-center gap-2"
                >
                  <Filter className="w-4 h-4" />
                  Clear Filters
                </button>
              </div>

              {/* Contracts Table */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-y border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Contract ID</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Title</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Supplier</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Value</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Period</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Status</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Compliance</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Risk</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredContracts.map((contract) => (
                      <tr key={contract.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <span className="font-medium text-blue-600">{contract.id}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div>
                            <div className="font-medium text-gray-900">{contract.title}</div>
                            <div className="text-sm text-gray-500">{contract.type} • {contract.department}</div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-gray-400" />
                            <span className="text-sm text-gray-900">{contract.supplier}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium text-gray-900">{money(contract.value)}</span>
                          <div className="text-xs text-gray-500">
                            {contract.utilization === null ? 'no value set' : `${contract.utilization}% used`}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>
                            <div className="text-sm text-gray-900">{contract.startDate}</div>
                            <div className="text-sm text-gray-500">to {contract.endDate}</div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
  contract.status === 'active' ? 'bg-green-100 text-green-700' :
    contract.status === 'expiring' ? 'bg-amber-100 text-amber-700' :
      contract.status === 'negotiation' ? 'bg-blue-100 text-blue-700' :
        contract.status === 'expired' ? 'bg-red-100 text-red-700' :
          'bg-gray-100 text-gray-700'
} `}>
                            {contract.status === 'active' && <CheckCircle className="w-3 h-3" />}
                            {contract.status === 'expiring' && <Clock className="w-3 h-3" />}
                            {contract.status === 'negotiation' && <RefreshCw className="w-3 h-3" />}
                            {contract.status === 'expired' && <XCircle className="w-3 h-3" />}
                            {contract.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {contract.compliance === null ? (
                            <span className="text-sm text-gray-400">—</span>
                          ) : (
                            <div className="flex items-center gap-2" title={(contract.issues ?? []).map((x) => x.label).join('\n') || 'All checks passed'}>
                              <div className="flex-1 bg-gray-200 rounded-full h-2">
                                <div
                                  className={`h-2 rounded-full ${contract.compliance >= 90 ? 'bg-green-500' : contract.compliance >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                  style={{ width: `${contract.compliance}%` }}
                                />
                              </div>
                              <span className="text-sm font-medium">{contract.compliance}%</span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {contract.risk === null ? (
                            <span className="text-sm text-gray-400">—</span>
                          ) : (
                            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${contract.risk === 'low' ? 'bg-green-100 text-green-700' : contract.risk === 'medium' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>
                              <Shield className="w-3 h-3" />
                              {contract.risk}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleViewContract(contract)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm transition-colors"
                              title="View Contract Details"
                            >
                              <Eye className="w-4 h-4 text-gray-600" />
                              <span className="text-gray-700">View</span>
                            </button>

                            {contract.status !== 'expired' && contract.status !== 'terminated' && (
                              <button
                                onClick={() => handleEditContract(contract)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 border border-blue-300 bg-blue-50 rounded-lg hover:bg-blue-100 text-sm transition-colors"
                                title="Edit Contract"
                              >
                                <Edit className="w-4 h-4 text-blue-600" />
                                <span className="text-blue-700">Edit</span>
                              </button>
                            )}

                            {(contract.status === 'active' || contract.status === 'expiring') && (
                              <button
                                onClick={() => handleRenewContract(contract)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 border border-green-300 bg-green-50 rounded-lg hover:bg-green-100 text-sm transition-colors"
                                title="Renew Contract"
                              >
                                <RefreshCw className="w-4 h-4 text-green-600" />
                                <span className="text-green-700">Renew</span>
                              </button>
                            )}

                            {contract.status === 'active' && (
                              <button
                                onClick={() => handleAmendContract(contract)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 border border-purple-300 bg-purple-50 rounded-lg hover:bg-purple-100 text-sm transition-colors"
                                title="Create Amendment"
                              >
                                <FileEdit className="w-4 h-4 text-purple-600" />
                                <span className="text-purple-700">Amend</span>
                              </button>
                            )}

                            {(contract.status === 'active' || contract.status === 'expiring' || contract.status === 'negotiation' || contract.status === 'draft') && (
                              <button
                                onClick={() => handleTerminateContract(contract)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 bg-red-50 rounded-lg hover:bg-red-100 text-sm transition-colors"
                                title="Terminate Contract"
                              >
                                <XCircle className="w-4 h-4 text-red-600" />
                                <span className="text-red-700">Terminate</span>
                              </button>
                            )}

                            <button
                              onClick={() => handleViewTerms(contract)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm transition-colors"
                              title="View Terms & Conditions"
                            >
                              <FileText className="w-4 h-4 text-gray-600" />
                              <span className="text-gray-700">Terms</span>
                            </button>

                            <button
                              onClick={() => handleDeleteContract(contract)}
                              disabled={actionBusy}
                              className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 rounded-lg hover:bg-red-50 text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Delete Contract"
                            >
                              <Trash2 className="w-4 h-4 text-red-600" />
                              <span className="text-red-700">Delete</span>
                            </button>

                            <button
                              onClick={() => router.push('/procurement/notifications')}
                              className="p-2 hover:bg-gray-100 rounded relative transition-colors"
                              title={`${contract.notifications} open issue${contract.notifications !== 1 ? 's' : ''}`}
                            >
                              <Bell className="w-4 h-4 text-gray-600" />
                              {contract.notifications > 0 && (
                                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-xs flex items-center justify-center rounded-full font-medium">
                                  {contract.notifications > 9 ? '9+' : contract.notifications}
                                </span>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'lifecycle' && (
            <div className="space-y-3">
              {/* Lifecycle Overview */}
              <div className="grid grid-cols-1 md:grid-cols-6 gap-2 mb-3">
                {contractLifecycle.map((stage) => (
                  <div key={stage.stage} className="bg-gradient-to-br from-blue-50 to-blue-100 p-3 rounded-lg">
                    <div className="text-blue-600 text-sm font-medium mb-1">{stage.stage}</div>
                    <div className="text-2xl font-bold text-gray-900">{stage.contracts}</div>
                    <div className="text-sm text-gray-600">Avg: {stage.days}d</div>
                  </div>
                ))}
              </div>

              {/* Lifecycle Process */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Contract Lifecycle Process</h3>
                <div className="relative">
                  <div className="absolute top-8 left-0 right-0 h-0.5 bg-gray-300"></div>
                  <div className="flex justify-between relative">
                    {['Request', 'Draft', 'Review', 'Negotiate', 'Approve', 'Execute', 'Manage', 'Renew/Close'].map((step, index) => (
                      <div key={step} className="flex flex-col items-center">
                        <div className={`w-16 h-16 rounded-full flex items-center justify-center z-10 ${
  index <= 5 ? 'bg-green-500 text-white' :
    index === 6 ? 'bg-yellow-500 text-white animate-pulse' :
      'bg-gray-300 text-gray-600'
} `}>
                          {index <= 5 ? (
                            <CheckCircle className="w-8 h-8" />
                          ) : index === 6 ? (
                            <Clock className="w-8 h-8" />
                          ) : (
                            <span className="text-lg font-bold">{index + 1}</span>
                          )}
                        </div>
                        <div className="mt-3 text-center">
                          <div className="text-xs font-medium text-gray-900">{step}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Lifecycle Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                {[
                  { label: 'Average approval time', value: insights?.analytics.averageApprovalDays != null ? `${insights.analytics.averageApprovalDays} days` : '—', note: 'Created to approved' },
                  { label: 'Average utilisation', value: insights?.analytics.averageUtilization != null ? `${insights.analytics.averageUtilization}%` : '—', note: 'Ordered vs contract value, live contracts' },
                  { label: 'Live contracts with no orders', value: String(insights?.analytics.contractsWithoutOrders ?? '—'), note: 'No committed PO with the vendor in term' },
                  { label: 'Renewal rate', value: insights?.analytics.renewalRate != null ? `${insights.analytics.renewalRate}%` : '—', note: `${insights?.analytics.renewedContracts ?? 0} renewed of contracts that reached their end` },
                ].map((m) => (
                  <div key={m.label} className="bg-white border border-gray-200 rounded-lg p-3">
                    <div className="text-sm text-gray-600">{m.label}</div>
                    <div className="text-2xl font-bold text-gray-900">{m.value}</div>
                    <div className="text-xs text-gray-500 mt-1">{m.note}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'compliance' && (
            <div className="space-y-3">
              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">Register Checks</h3>
                  <p className="text-sm text-gray-600">Every live contract is checked against these rules; its score is the share it passes.</p>
                </div>
                <div className="p-4 space-y-2">
                  {(insights?.checks ?? []).map((check) => {
                    const hit = insights?.issueSummary.find((i) => i.key === check.key)
                    return (
                      <div key={check.key} className={`flex items-center justify-between p-3 rounded-lg ${hit ? 'bg-red-50' : 'bg-green-50'}`}>
                        <div className="flex items-center gap-3">
                          {hit ? <AlertTriangle className="w-5 h-5 text-red-600" /> : <CheckCircle className="w-5 h-5 text-green-600" />}
                          <div>
                            <div className="font-medium text-gray-900">{check.label}</div>
                            <div className="text-xs text-gray-500">
                              Severity {check.severity}
                              {hit ? ` · ${hit.contractNumbers.slice(0, 6).join(', ')}${(hit.contractNumbers ?? []).length > 6 ? '…' : ''}` : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-sm font-medium">{hit ? `${hit.contracts} contracts` : 'None'}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">Audit Trail</h3>
                </div>
                <div className="p-4 space-y-2">
                  {!insights?.audit.length && <p className="text-sm text-gray-500">No contract events recorded yet.</p>}
                  {insights?.audit.map((e, i) => (
                    <div key={i} className="flex items-start justify-between text-sm border-b last:border-0 pb-2">
                      <div>
                        <span className="font-medium">{e.contractNumber}</span> {e.action}
                        {e.note ? <span className="text-gray-500"> — {e.note}</span> : null}
                      </div>
                      <div className="text-xs text-gray-500 text-right">
                        {e.by}
                        <br />
                        {dateTimeText(e.at)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'renewals' && (
            <div className="space-y-3">
              <h3 className="text-lg font-semibold text-gray-900">Renewal Window</h3>
              <p className="text-sm text-gray-600">Live contracts ending within 90 days or inside their renewal notice period.</p>
              {!insights?.renewals.length && <p className="text-sm text-gray-500">No contract needs a renewal decision now.</p>}
              {insights?.renewals.map((r) => {
                const contract = contracts.find((c) => (c as Contract & { _backendId?: string })._backendId === r.id)
                return (
                  <div key={r.id} className="bg-white p-3 rounded-lg border border-gray-200 flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-medium text-gray-500">{r.contractNumber}</span>
                        {r.autoRenewal && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                            <RefreshCw className="w-3 h-3 mr-1" />
                            Auto-renew
                          </span>
                        )}
                      </div>
                      <h4 className="font-semibold text-gray-900">{r.title}</h4>
                      <div className="text-sm text-gray-600 mt-1">
                        {r.vendorName ?? '—'} · {money(r.value)} · ends {r.endDate ?? '—'} · notice from {r.noticeOpensOn ?? '—'} ·{' '}
                        {r.utilization === null ? 'no value set' : `${r.utilization}% used`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`text-2xl font-bold ${(r.daysToEnd ?? 0) <= 30 ? 'text-red-600' : (r.daysToEnd ?? 0) <= 60 ? 'text-yellow-600' : 'text-green-600'}`}>
                        {r.daysToEnd}
                      </div>
                      <div className="text-sm text-gray-500">days left</div>
                      {contract && (
                        <button
                          onClick={() => handleRenewContract(contract)}
                          disabled={actionBusy}
                          className="mt-2 px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 transition disabled:opacity-50"
                        >
                          Renew
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Live Contract Value by Department</h3>
                  {!insights?.valueByDepartment.length ? (
                    <p className="text-sm text-gray-500 py-12 text-center">No live contracts.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={insights.valueByDepartment}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="department" stroke="#6B7280" />
                        <YAxis stroke="#6B7280" tickFormatter={(v) => money(Number(v))} width={90} />
                        <Tooltip formatter={(v: number) => money(v)} />
                        <Bar dataKey="value" fill="#3B82F6" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Utilisation of Live Contracts</h3>
                  {(() => {
                    const rows = contracts
                      .filter((c) => c.utilization !== null && (c.status === 'active' || c.status === 'expiring'))
                      .sort((a, b) => (b.utilization ?? 0) - (a.utilization ?? 0))
                      .slice(0, 10)
                    return rows.length === 0 ? (
                      <p className="text-sm text-gray-500 py-12 text-center">No live contract with a value.</p>
                    ) : (
                      <div className="space-y-2">
                        {rows.map((c) => (
                          <div key={c.id}>
                            <div className="flex items-center justify-between text-sm mb-1">
                              <span>{c.id} · {c.supplier}</span>
                              <span className="font-medium">{c.utilization}% ({money(c.orderedValue)} of {money(c.value)})</span>
                            </div>
                            <div className="bg-gray-200 rounded-full h-2">
                              <div
                                className={`h-2 rounded-full ${(c.utilization ?? 0) > 100 ? 'bg-red-500' : 'bg-blue-500'}`}
                                style={{ width: `${Math.min(100, c.utilization ?? 0)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  })()}
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">What Needs Attention</h3>
                {!insights?.issueSummary.length ? (
                  <p className="text-sm text-gray-500">Every live contract passes every check.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {(insights.issueSummary ?? []).map((item) => (
                      <div key={item.key} className="p-4 bg-gray-50 rounded-lg flex items-start gap-3">
                        <AlertCircle className={`w-5 h-5 mt-0.5 ${item.severity === 'critical' || item.severity === 'high' ? 'text-red-600' : 'text-amber-600'}`} />
                        <div>
                          <div className="font-medium text-gray-900">{item.issue}</div>
                          <div className="text-sm text-gray-600 mt-1">
                            {item.contracts} contracts: {item.contractNumbers.slice(0, 5).join(', ')}
                            {(item.contractNumbers ?? []).length > 5 ? '…' : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setSelectedContract(null)}>
          <div className="w-full max-w-lg rounded-lg bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{selectedContract.title}</h3>
                <p className="text-sm text-gray-600">{selectedContract.id}</p>
              </div>
              <button onClick={() => setSelectedContract(null)} className="rounded px-2 text-gray-500 hover:bg-gray-100" aria-label="Close">
                x
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-gray-500">Supplier</dt>
              <dd className="font-medium">{selectedContract.supplier}</dd>
              <dt className="text-gray-500">Type</dt>
              <dd className="font-medium capitalize">{selectedContract.type}</dd>
              <dt className="text-gray-500">Status</dt>
              <dd className="font-medium capitalize">{selectedContract.status}</dd>
              <dt className="text-gray-500">Value</dt>
              <dd className="font-medium">{(selectedContract.value ?? 0).toLocaleString()}</dd>
              <dt className="text-gray-500">Term</dt>
              <dd className="font-medium">
                {selectedContract.startDate} to {selectedContract.endDate}
              </dd>
              <dt className="text-gray-500">Days remaining</dt>
              <dd className="font-medium">
                {Math.max(0, Math.ceil((new Date(selectedContract.endDate).getTime() - Date.now()) / 86_400_000))}
              </dd>
              <dt className="text-gray-500">Department</dt>
              <dd className="font-medium">{selectedContract.department}</dd>
              <dt className="text-gray-500">Auto-renewal</dt>
              <dd className="font-medium">{selectedContract.autoRenew ? 'Yes' : 'No'}</dd>
            </dl>
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => router.push('/procurement/contracts')}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
              >
                Open in contract register
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}