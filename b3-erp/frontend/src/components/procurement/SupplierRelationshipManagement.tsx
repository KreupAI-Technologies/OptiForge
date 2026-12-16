'use client';

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { vendorService } from '@/services/VendorService'
import {
  ENGAGEMENT_TYPE_LABEL,
  EngagementType,
  SCORED_ENGAGEMENTS,
  SupplierEngagement,
  engagementError,
  supplierEngagementService,
} from '@/services/supplier-engagement.service'
import {
  Users,
  Building2,
  Award,
  TrendingUp,
  Shield,
  Star,
  MessageSquare,
  Calendar,
  FileText,
  BarChart3,
  Activity,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  Clock,
  Mail,
  Phone,
  Globe,
  MapPin,
  Package,
  DollarSign,
  Percent,
  Target,
  Zap,
  Heart,
  ThumbsUp,
  RefreshCw,
  Download,
  Upload,
  Plus,
  Search,
  Filter,
  MoreVertical,
  Edit,
  Eye,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  Briefcase,
  Settings,
  XCircle,
  ClipboardCheck,
  TrendingDown,
  BookOpen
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
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ScatterChart,
  Scatter,
  ZAxis
} from 'recharts'

interface Supplier {
  id: string
  name: string
  category: string
  status: 'active' | 'inactive' | 'suspended' | 'onboarding'
  tier: 'strategic' | 'preferred' | 'approved' | 'probation'
  performanceScore: number
  riskScore: number
  spend: number
  contracts: number
  location: string
  contact: {
    name: string
    email: string
    phone: string
  }
  certifications: string[]
  lastReview: string
  nextReview: string
}

export default function SupplierRelationshipManagement() {
  const [activeTab, setActiveTab] = useState('overview')
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null)
  const [filterTier, setFilterTier] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [showScorecards, setShowScorecards] = useState(false)
  const [showHealthDashboard, setShowHealthDashboard] = useState(true)

  // Mock data
  const [suppliers, setSuppliers] = useState<Supplier[]>([])

  useEffect(() => {
    let cancelled = false
    const statusMap: Record<string, Supplier['status']> = {
      ACTIVE: 'active', INACTIVE: 'inactive', BLACKLISTED: 'suspended', SUSPENDED: 'suspended', ONBOARDING: 'onboarding',
    }
    const load = async () => {
      try {
        const res = await vendorService.getVendors()
        const list = Array.isArray((res as any)?.data) ? (res as any).data : (Array.isArray(res) ? res : [])
        if (!cancelled && list.length) {
          setSuppliers(list.map((v: any, idx: number): Supplier => ({
            id: v.id ?? v.vendorCode ?? `SUP${idx + 1}`,
            name: v.legalName ?? v.vendorName ?? v.name ?? '—',
            category: v.category ?? '—',
            status: statusMap[String(v.status ?? '').toUpperCase()] ?? 'active',
            tier: v.isApproved ? 'approved' : 'probation',
            performanceScore: Number(v.averageRating ?? 0) * 20,
            riskScore: 0,
            spend: Number(v.totalPurchases ?? 0),
            contracts: 0,
            location: v.address ?? '—',
            contact: {
              name: v.contactPerson ?? '—',
              email: v.email ?? '',
              phone: v.phone ?? '',
            },
            certifications: [],
            lastReview: (v.lastPurchaseDate ?? '').toString().slice(0, 10),
            nextReview: '',
          })))
        }
      } catch {
        // keep sample data on error
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const performanceTrend = [
    { month: 'Jan', strategic: 88, preferred: 82, approved: 75 },
    { month: 'Feb', strategic: 89, preferred: 83, approved: 76 },
    { month: 'Mar', strategic: 91, preferred: 84, approved: 77 },
    { month: 'Apr', strategic: 90, preferred: 85, approved: 78 },
    { month: 'May', strategic: 92, preferred: 85, approved: 79 },
    { month: 'Jun', strategic: 93, preferred: 86, approved: 80 }
  ]

  const categoryDistribution = [
    { name: 'IT Services', value: 3500000, suppliers: 8 },
    { name: 'Raw Materials', value: 5200000, suppliers: 12 },
    { name: 'Logistics', value: 2800000, suppliers: 6 },
    { name: 'Components', value: 1500000, suppliers: 15 },
    { name: 'Professional Services', value: 980000, suppliers: 5 },
    { name: 'Facilities', value: 620000, suppliers: 3 }
  ]

  const riskMatrix = [
    { supplier: 'Global Tech Solutions', impact: 85, probability: 15, spend: 3500000 },
    { supplier: 'Premier Manufacturing', impact: 90, probability: 25, spend: 5200000 },
    { supplier: 'Express Logistics', impact: 75, probability: 30, spend: 2800000 },
    { supplier: 'Quality Components', impact: 60, probability: 40, spend: 1500000 },
    { supplier: 'Pro Services Group', impact: 50, probability: 20, spend: 980000 }
  ]

  const relationshipHealth = [
    { aspect: 'Communication', score: 85 },
    { aspect: 'Quality', score: 88 },
    { aspect: 'Delivery', score: 82 },
    { aspect: 'Innovation', score: 75 },
    { aspect: 'Cost Competitiveness', score: 80 },
    { aspect: 'Responsiveness', score: 90 }
  ]

  const [engagements, setEngagements] = useState<SupplierEngagement[]>([])
  const loadEngagements = React.useCallback(async () => {
    try {
      setEngagements(await supplierEngagementService.list())
    } catch {
      setEngagements([])
    }
  }, [])
  useEffect(() => {
    void loadEngagements()
  }, [loadEngagements])
  const engagementActivities = [...engagements]
    .filter((e) => e.status === 'scheduled')
    .sort((x, y) => x.scheduledDate.localeCompare(y.scheduledDate))
    .concat(engagements.filter((e) => e.status !== 'scheduled').slice(0, 5))

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899']

  // ---- engagements: schedule / log / complete / action items ----
  const [scheduleForm, setScheduleForm] = useState<{
    open: boolean; type: EngagementType; supplierId: string; subject: string; scheduledDate: string; attendees: string; agenda: string;
  }>({ open: false, type: 'qbr', supplierId: '', subject: '', scheduledDate: '', attendees: '', agenda: '' })
  const [openEng, setOpenEng] = useState<SupplierEngagement | null>(null)
  const [showActionItems, setShowActionItems] = useState(false)
  const [engBusy, setEngBusy] = useState(false)
  const [engError, setEngError] = useState<string | null>(null)
  const [completeForm, setCompleteForm] = useState({ outcome: '', score: '', cancelReason: '', itemText: '', itemOwner: '', itemDue: '' })

  const openSchedule = (type: EngagementType, supplier?: Supplier | null) => {
    setEngError(null)
    setScheduleForm({
      open: true,
      type,
      supplierId: supplier?.id ?? selectedSupplier?.id ?? '',
      subject: ENGAGEMENT_TYPE_LABEL[type],
      scheduledDate: new Date().toISOString().slice(0, 10),
      attendees: '',
      agenda: '',
    })
  }

  const openEngagement = (e: SupplierEngagement) => {
    setEngError(null)
    setCompleteForm({ outcome: e.outcome ?? '', score: e.score != null ? String(e.score) : '', cancelReason: '', itemText: '', itemOwner: '', itemDue: '' })
    setOpenEng(e)
  }

  const saveSchedule = async () => {
    const supplier = suppliers.find((x) => x.id === scheduleForm.supplierId)
    if (!scheduleForm.subject.trim() || !scheduleForm.scheduledDate) {
      setEngError('Subject and date are required.')
      return
    }
    setEngBusy(true)
    setEngError(null)
    try {
      const created = await supplierEngagementService.create({
        type: scheduleForm.type,
        subject: scheduleForm.subject.trim(),
        scheduledDate: scheduleForm.scheduledDate,
        supplierId: supplier?.id,
        supplierName: supplier?.name,
        attendees: scheduleForm.attendees.split(',').map((a) => a.trim()).filter(Boolean),
        agenda: scheduleForm.agenda.trim() || undefined,
      })
      setScheduleForm((f) => ({ ...f, open: false }))
      await loadEngagements()
      openEngagement(created)
    } catch (err) {
      setEngError(engagementError(err, 'Failed to schedule'))
    } finally {
      setEngBusy(false)
    }
  }

  const engAction = async (fn: () => Promise<SupplierEngagement>) => {
    setEngBusy(true)
    setEngError(null)
    try {
      const updated = await fn()
      setEngagements((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
      openEngagement(updated)
    } catch (err) {
      setEngError(engagementError(err, 'The update failed'))
    } finally {
      setEngBusy(false)
    }
  }

  const toggleItem = async (e: SupplierEngagement, itemId: string, done: boolean) => {
    try {
      const updated = await supplierEngagementService.setActionItem(e.id, itemId, done)
      setEngagements((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
      if (openEng?.id === updated.id) setOpenEng(updated)
    } catch (err) {
      setEngError(engagementError(err, 'Failed to update the action item'))
    }
  }

  // Header actions
  const handleScheduleQBR = () => openSchedule('qbr')
  const handleLogMeetings = () => openSchedule('meeting')
  const handleTrackActionItems = () => {
    setEngError(null)
    setShowActionItems(true)
  }
  const handleMeasureSatisfaction = () => openSchedule('survey')
  const handlePerformanceReview = () => openSchedule('review')
  const handleSupplierDevelopment = () => openSchedule('development')

  return (
    <div className="p-6 space-y-3 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <Users className="w-8 h-8 text-blue-600" />
              Supplier Relationship Management
            </h1>
            <p className="text-gray-600 mt-2">Build and maintain strong partnerships with your supply chain</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleScheduleQBR}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              Schedule QBR
            </button>
            <button
              onClick={handleLogMeetings}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              Log Meeting
            </button>
            <button
              onClick={handleTrackActionItems}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center gap-2"
            >
              <ClipboardCheck className="w-4 h-4" />
              Action Items
            </button>
            <button
              onClick={handleMeasureSatisfaction}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition flex items-center gap-2"
            >
              <Heart className="w-4 h-4" />
              Satisfaction
            </button>
          </div>
        </div>

        {/* Additional Action Buttons Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            onClick={handlePerformanceReview}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition flex items-center justify-center gap-2"
          >
            <BarChart3 className="w-4 h-4" />
            <span>Performance Review</span>
          </button>
          <button
            onClick={handleSupplierDevelopment}
            className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition flex items-center justify-center gap-2"
          >
            <BookOpen className="w-4 h-4" />
            <span>Supplier Development</span>
          </button>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mt-6">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-blue-600 text-sm font-medium">Total Suppliers</span>
              <Building2 className="w-5 h-5 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">147</div>
            <div className="flex items-center gap-1 mt-2">
              <ArrowUpRight className="w-4 h-4 text-green-600" />
              <span className="text-sm text-green-600">+12 this quarter</span>
            </div>
          </div>

          <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-purple-600 text-sm font-medium">Strategic Partners</span>
              <Award className="w-5 h-5 text-purple-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">18</div>
            <div className="text-sm text-gray-600">12% of total</div>
          </div>

          <div className="bg-gradient-to-br from-green-50 to-green-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-green-600 text-sm font-medium">Avg Performance</span>
              <TrendingUp className="w-5 h-5 text-green-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">87.5</div>
            <div className="flex items-center gap-1 mt-2">
              <ArrowUpRight className="w-4 h-4 text-green-600" />
              <span className="text-sm text-green-600">+2.3 points</span>
            </div>
          </div>

          <div className="bg-gradient-to-br from-amber-50 to-amber-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-amber-600 text-sm font-medium">Risk Level</span>
              <Shield className="w-5 h-5 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">Low</div>
            <div className="text-sm text-gray-600">28% avg risk score</div>
          </div>

          <div className="bg-gradient-to-br from-rose-50 to-rose-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-rose-600 text-sm font-medium">Engagement Score</span>
              <Heart className="w-5 h-5 text-rose-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">92%</div>
            <div className="text-sm text-gray-600">Very High</div>
          </div>
        </div>
      </div>

      {/* Supplier Health Dashboard */}
      {showHealthDashboard && (
        <div className="bg-gradient-to-r from-teal-50 to-cyan-50 rounded-xl shadow-sm p-3 border border-teal-200">
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-teal-600 rounded-lg">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">Supplier Health Monitoring</h2>
                <p className="text-sm text-gray-600">Real-time supplier health indicators and risk alerts</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowScorecards(!showScorecards)}
                className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition flex items-center gap-2"
              >
                <BarChart3 className="w-4 h-4" />
                {showScorecards ? 'Hide' : 'View'} Scorecards
              </button>
              <button
                onClick={() => setShowHealthDashboard(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            {/* Health Indicator 1 */}
            <div className="bg-white rounded-lg p-3 border-l-4 border-green-500">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Excellent Health</span>
                <CheckCircle className="w-5 h-5 text-green-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">24</div>
              <div className="text-xs text-gray-600 mt-1">Score: 90-100</div>
              <div className="mt-2 flex items-center gap-1">
                <div className="flex-1 bg-gray-200 rounded-full h-2">
                  <div className="bg-green-500 h-2 rounded-full" style={{ width: '72%' }} />
                </div>
                <span className="text-xs text-gray-600">72%</span>
              </div>
            </div>

            {/* Health Indicator 2 */}
            <div className="bg-white rounded-lg p-3 border-l-4 border-blue-500">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Good Health</span>
                <ThumbsUp className="w-5 h-5 text-blue-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">18</div>
              <div className="text-xs text-gray-600 mt-1">Score: 75-89</div>
              <div className="mt-2 flex items-center gap-1">
                <div className="flex-1 bg-gray-200 rounded-full h-2">
                  <div className="bg-blue-500 h-2 rounded-full" style={{ width: '18%' }} />
                </div>
                <span className="text-xs text-gray-600">18%</span>
              </div>
            </div>

            {/* Health Indicator 3 */}
            <div className="bg-white rounded-lg p-3 border-l-4 border-amber-500">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Needs Attention</span>
                <AlertCircle className="w-5 h-5 text-amber-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">8</div>
              <div className="text-xs text-gray-600 mt-1">Score: 60-74</div>
              <div className="mt-2 flex items-center gap-1">
                <div className="flex-1 bg-gray-200 rounded-full h-2">
                  <div className="bg-amber-500 h-2 rounded-full" style={{ width: '8%' }} />
                </div>
                <span className="text-xs text-gray-600">8%</span>
              </div>
            </div>

            {/* Health Indicator 4 */}
            <div className="bg-white rounded-lg p-3 border-l-4 border-red-500">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Critical</span>
                <AlertTriangle className="w-5 h-5 text-red-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900">2</div>
              <div className="text-xs text-gray-600 mt-1">Score: Below 60</div>
              <div className="mt-2 flex items-center gap-1">
                <div className="flex-1 bg-gray-200 rounded-full h-2">
                  <div className="bg-red-500 h-2 rounded-full" style={{ width: '2%' }} />
                </div>
                <span className="text-xs text-gray-600">2%</span>
              </div>
            </div>
          </div>

          {/* Quick Alerts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white rounded-lg p-3 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5" />
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-gray-900">Financial Risk Detected</h4>
                <p className="text-xs text-gray-600 mt-1">Quality Components Inc - Credit score dropped 15 points</p>
                <Link href="/procurement/risk-management" className="text-xs text-red-600 hover:text-red-700 font-medium mt-1 inline-block">Review Details →</Link>
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-500 mt-0.5" />
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-gray-900">Delivery Performance Drop</h4>
                <p className="text-xs text-gray-600 mt-1">Express Logistics - On-time delivery fell to 82% (target: 95%)</p>
                <Link href="/procurement/vendor-performance" className="text-xs text-amber-600 hover:text-amber-700 font-medium mt-1 inline-block">View Metrics →</Link>
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 flex items-start gap-3">
              <Star className="w-5 h-5 text-green-500 mt-0.5" />
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-gray-900">Excellence Achievement</h4>
                <p className="text-xs text-gray-600 mt-1">Global Tech Solutions - 6 months of perfect performance</p>
                <Link href="/procurement/collaboration" className="text-xs text-green-600 hover:text-green-700 font-medium mt-1 inline-block">Send Recognition →</Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Scorecards */}
      {showScorecards && (
        <div className="bg-white rounded-xl shadow-sm p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-blue-600" />
              Detailed Supplier Scorecards
            </h2>
            <button
              onClick={() => setShowScorecards(false)}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
            >
              Close Scorecards
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {suppliers.slice(0, 4).map((supplier) => (
              <div key={supplier.id} className="border border-gray-200 rounded-lg p-5 bg-gray-50">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{supplier.name}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        supplier.tier === 'strategic' ? 'bg-purple-100 text-purple-700' :
                        supplier.tier === 'preferred' ? 'bg-blue-100 text-blue-700' :
                        supplier.tier === 'approved' ? 'bg-green-100 text-green-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {supplier.tier.toUpperCase()}
                      </span>
                      <span className="text-xs text-gray-600">{supplier.category}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-bold text-blue-600">{supplier.performanceScore}</div>
                    <div className="text-xs text-gray-600">Overall Score</div>
                  </div>
                </div>

                {/* Scorecard Metrics */}
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600">Quality</span>
                      <span className="font-medium text-gray-900">{supplier.performanceScore - 2}/100</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-green-500 h-2 rounded-full" style={{ width: `${supplier.performanceScore - 2}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600">Delivery</span>
                      <span className="font-medium text-gray-900">{supplier.performanceScore + 3}/100</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${supplier.performanceScore + 3}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600">Cost Competitiveness</span>
                      <span className="font-medium text-gray-900">{supplier.performanceScore - 5}/100</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${supplier.performanceScore - 5}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600">Innovation</span>
                      <span className="font-medium text-gray-900">{supplier.performanceScore - 8}/100</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-purple-500 h-2 rounded-full" style={{ width: `${supplier.performanceScore - 8}%` }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600">Compliance</span>
                      <span className="font-medium text-gray-900">{supplier.performanceScore + 1}/100</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div className="bg-teal-500 h-2 rounded-full" style={{ width: `${supplier.performanceScore + 1}%` }} />
                    </div>
                  </div>
                </div>

                {/* Key Stats */}
                <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-gray-200">
                  <div>
                    <div className="text-xs text-gray-600">Spend</div>
                    <div className="text-sm font-bold text-gray-900">${(supplier.spend / 1000000).toFixed(1)}M</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-600">Contracts</div>
                    <div className="text-sm font-bold text-gray-900">{supplier.contracts}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-600">Risk</div>
                    <div className={`text-sm font-bold ${
                      supplier.riskScore < 25 ? 'text-green-600' :
                      supplier.riskScore < 50 ? 'text-amber-600' :
                      'text-red-600'
                    }`}>
                      {supplier.riskScore < 25 ? 'Low' : supplier.riskScore < 50 ? 'Medium' : 'High'}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {['overview', 'suppliers', 'performance', 'engagement', 'risk', 'collaboration'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                activeTab === tab
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'overview' && (
            <div className="space-y-3">
              {/* Performance Trends */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Performance by Tier</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={performanceTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" stroke="#6B7280" />
                      <YAxis stroke="#6B7280" domain={[70, 100]} />
                      <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                      <Legend />
                      <Line type="monotone" dataKey="strategic" stroke="#3B82F6" strokeWidth={2} dot={{ r: 4 }} name="Strategic" />
                      <Line type="monotone" dataKey="preferred" stroke="#10B981" strokeWidth={2} dot={{ r: 4 }} name="Preferred" />
                      <Line type="monotone" dataKey="approved" stroke="#F59E0B" strokeWidth={2} dot={{ r: 4 }} name="Approved" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Spend by Category</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <RePieChart>
                      <Pie
                        data={categoryDistribution}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {categoryDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => `$${(value / 1000000).toFixed(2)}M`} />
                    </RePieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Relationship Health Radar */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Relationship Health Metrics</h3>
                <ResponsiveContainer width="100%" height={350}>
                  <RadarChart data={relationshipHealth}>
                    <PolarGrid stroke="#E5E7EB" />
                    <PolarAngleAxis dataKey="aspect" stroke="#6B7280" />
                    <PolarRadiusAxis angle={90} domain={[0, 100]} stroke="#6B7280" />
                    <Radar name="Score" dataKey="score" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.5} />
                    <Legend />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Upcoming Activities */}
              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">Upcoming Engagement Activities</h3>
                </div>
                <div className="p-4 space-y-3">
                  {engagementActivities.length === 0 && (
                    <p className="text-sm text-gray-500">No engagements yet. Use Schedule QBR or Log Meeting to add one.</p>
                  )}
                  {engagementActivities.map((activity) => (
                    <button key={activity.id} onClick={() => openEngagement(activity)} className="w-full text-left flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                      <div className="flex items-center gap-2">
                        <div className={`p-2 rounded-lg ${
                          activity.type === 'meeting' ? 'bg-blue-100 text-blue-600' :
                          activity.type === 'audit' ? 'bg-amber-100 text-amber-600' :
                          activity.type === 'training' ? 'bg-green-100 text-green-600' :
                          'bg-purple-100 text-purple-600'
                        }`}>
                          {['meeting', 'qbr'].includes(activity.type) && <MessageSquare className="w-5 h-5" />}
                          {activity.type === 'audit' && <Shield className="w-5 h-5" />}
                          {['training', 'development', 'event'].includes(activity.type) && <Award className="w-5 h-5" />}
                          {['review', 'survey'].includes(activity.type) && <Star className="w-5 h-5" />}
                        </div>
                        <div>
                          <div className="font-medium text-gray-900">{activity.subject}</div>
                          <div className="text-sm text-gray-600">{ENGAGEMENT_TYPE_LABEL[activity.type]} · {activity.supplierName || 'All suppliers'}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-gray-900">{activity.scheduledDate}</div>
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                          activity.status === 'completed' ? 'bg-green-100 text-green-700' :
                          activity.status === 'scheduled' ? 'bg-blue-100 text-blue-700' :
                          'bg-yellow-100 text-yellow-700'
                        }`}>
                          {activity.status}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'suppliers' && (
            <div className="space-y-2">
              {/* Suppliers Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {suppliers.map((supplier) => (
                  <div key={supplier.id} className="bg-white border border-gray-200 rounded-lg p-3 hover:shadow-md transition">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-gray-900">{supplier.name}</h4>
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                            supplier.tier === 'strategic' ? 'bg-purple-100 text-purple-700' :
                            supplier.tier === 'preferred' ? 'bg-blue-100 text-blue-700' :
                            supplier.tier === 'approved' ? 'bg-green-100 text-green-700' :
                            'bg-yellow-100 text-yellow-700'
                          }`}>
                            {supplier.tier}
                          </span>
                        </div>
                        <div className="text-sm text-gray-600 mt-1">{supplier.category}</div>
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                        supplier.status === 'active' ? 'bg-green-100 text-green-700' :
                        supplier.status === 'inactive' ? 'bg-gray-100 text-gray-700' :
                        supplier.status === 'suspended' ? 'bg-red-100 text-red-700' :
                        'bg-blue-100 text-blue-700'
                      }`}>
                        {supplier.status === 'active' && <CheckCircle className="w-3 h-3" />}
                        {supplier.status === 'inactive' && <XCircle className="w-3 h-3" />}
                        {supplier.status === 'suspended' && <AlertTriangle className="w-3 h-3" />}
                        {supplier.status === 'onboarding' && <Clock className="w-3 h-3" />}
                        {supplier.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div>
                        <div className="text-xs text-gray-500">Performance</div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${
                                supplier.performanceScore >= 85 ? 'bg-green-500' :
                                supplier.performanceScore >= 70 ? 'bg-yellow-500' :
                                'bg-red-500'
                              }`}
                              style={{ width: `${supplier.performanceScore}%` }}
                            />
                          </div>
                          <span className="text-sm font-medium">{supplier.performanceScore}%</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">Risk Score</div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${
                                supplier.riskScore <= 30 ? 'bg-green-500' :
                                supplier.riskScore <= 60 ? 'bg-yellow-500' :
                                'bg-red-500'
                              }`}
                              style={{ width: `${supplier.riskScore}%` }}
                            />
                          </div>
                          <span className="text-sm font-medium">{supplier.riskScore}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                      <span className="flex items-center gap-1">
                        <DollarSign className="w-4 h-4" />
                        ${(supplier.spend / 1000000).toFixed(1)}M
                      </span>
                      <span className="flex items-center gap-1">
                        <FileText className="w-4 h-4" />
                        {supplier.contracts} contracts
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        {supplier.location}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-gray-200">
                      <Link href={`/procurement/vendors/${supplier.id}`} className="flex-1 px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition flex items-center justify-center gap-1">
                        <Eye className="w-4 h-4" />
                        View
                      </Link>
                      <button onClick={() => openSchedule('meeting', supplier)} className="flex-1 px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition flex items-center justify-center gap-1">
                        <MessageSquare className="w-4 h-4" />
                        Engage
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      {/* Schedule / log an engagement */}
      {scheduleForm.open && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setScheduleForm((f) => ({ ...f, open: false }))}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">Schedule {ENGAGEMENT_TYPE_LABEL[scheduleForm.type]}</h3>
            {engError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{engError}</div>}
            <select className="w-full px-3 py-2 border rounded-lg" value={scheduleForm.type} onChange={(e) => setScheduleForm({ ...scheduleForm, type: e.target.value as EngagementType })}>
              {(Object.keys(ENGAGEMENT_TYPE_LABEL) as EngagementType[]).map((t) => <option key={t} value={t}>{ENGAGEMENT_TYPE_LABEL[t]}</option>)}
            </select>
            <select className="w-full px-3 py-2 border rounded-lg" value={scheduleForm.supplierId} onChange={(e) => setScheduleForm({ ...scheduleForm, supplierId: e.target.value })}>
              <option value="">{scheduleForm.type === 'event' ? 'All suppliers' : 'Supplier *'}</option>
              {suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <input className="w-full px-3 py-2 border rounded-lg" placeholder="Subject *" value={scheduleForm.subject} onChange={(e) => setScheduleForm({ ...scheduleForm, subject: e.target.value })} />
            <input type="date" className="w-full px-3 py-2 border rounded-lg" value={scheduleForm.scheduledDate} onChange={(e) => setScheduleForm({ ...scheduleForm, scheduledDate: e.target.value })} />
            <input className="w-full px-3 py-2 border rounded-lg" placeholder="Attendees (comma separated)" value={scheduleForm.attendees} onChange={(e) => setScheduleForm({ ...scheduleForm, attendees: e.target.value })} />
            <textarea rows={3} className="w-full px-3 py-2 border rounded-lg" placeholder="Agenda" value={scheduleForm.agenda} onChange={(e) => setScheduleForm({ ...scheduleForm, agenda: e.target.value })} />
            <div className="flex justify-end gap-2">
              <button onClick={() => setScheduleForm((f) => ({ ...f, open: false }))} className="px-4 py-2 border rounded-lg">Cancel</button>
              <button onClick={saveSchedule} disabled={engBusy} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">{engBusy ? 'Saving…' : 'Schedule'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Engagement detail */}
      {openEng && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setOpenEng(null)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">{openEng.subject}</h3>
            {engError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{engError}</div>}
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><span className="text-gray-500">Type:</span> {ENGAGEMENT_TYPE_LABEL[openEng.type]}</div>
              <div><span className="text-gray-500">Supplier:</span> {openEng.supplierName || 'All suppliers'}</div>
              <div><span className="text-gray-500">Date:</span> {openEng.scheduledDate}</div>
              <div><span className="text-gray-500">Status:</span> {openEng.status}</div>
              <div className="col-span-2"><span className="text-gray-500">Attendees:</span> {openEng.attendees.join(', ') || '—'}</div>
              {openEng.agenda && <div className="col-span-2 whitespace-pre-line"><span className="text-gray-500">Agenda:</span> {openEng.agenda}</div>}
              {openEng.outcome && <div className="col-span-2 whitespace-pre-line"><span className="text-gray-500">Outcome:</span> {openEng.outcome}</div>}
              {openEng.score != null && <div><span className="text-gray-500">Score:</span> {openEng.score}</div>}
              {openEng.cancelReason && <div className="col-span-2"><span className="text-gray-500">Cancelled:</span> {openEng.cancelReason}</div>}
            </div>
            <div className="border-t pt-2">
              <h4 className="font-medium mb-1">Action items</h4>
              {openEng.actionItems.length === 0 && <p className="text-sm text-gray-500">None yet.</p>}
              {openEng.actionItems.map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={a.done} onChange={(e) => toggleItem(openEng, a.id, e.target.checked)} />
                  <span className={a.done ? 'line-through text-gray-500' : ''}>{a.text}</span>
                  <span className="text-xs text-gray-500">{a.owner ?? ''} {a.dueDate ? `· due ${a.dueDate}` : ''}</span>
                </label>
              ))}
              {openEng.status !== 'cancelled' && (
                <div className="grid grid-cols-4 gap-2 mt-2">
                  <input className="col-span-2 px-2 py-1 border rounded text-sm" placeholder="New action item" value={completeForm.itemText} onChange={(e) => setCompleteForm({ ...completeForm, itemText: e.target.value })} />
                  <input className="px-2 py-1 border rounded text-sm" placeholder="Owner" value={completeForm.itemOwner} onChange={(e) => setCompleteForm({ ...completeForm, itemOwner: e.target.value })} />
                  <input type="date" className="px-2 py-1 border rounded text-sm" value={completeForm.itemDue} onChange={(e) => setCompleteForm({ ...completeForm, itemDue: e.target.value })} />
                  <button
                    disabled={engBusy || !completeForm.itemText.trim()}
                    onClick={() =>
                      engAction(() =>
                        supplierEngagementService.addActionItem(openEng.id, {
                          text: completeForm.itemText.trim(),
                          owner: completeForm.itemOwner.trim() || undefined,
                          dueDate: completeForm.itemDue || undefined,
                        }),
                      )
                    }
                    className="col-span-4 px-3 py-1 border rounded text-sm hover:bg-gray-50 disabled:opacity-50"
                  >
                    Add Action Item
                  </button>
                </div>
              )}
            </div>
            {openEng.status === 'scheduled' && (
              <div className="border-t pt-2 space-y-2">
                <textarea rows={2} className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="Outcome / minutes (needed to complete)" value={completeForm.outcome} onChange={(e) => setCompleteForm({ ...completeForm, outcome: e.target.value })} />
                {SCORED_ENGAGEMENTS.includes(openEng.type) && (
                  <input type="number" min={0} max={100} className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="Score 0-100 (needed)" value={completeForm.score} onChange={(e) => setCompleteForm({ ...completeForm, score: e.target.value })} />
                )}
                <input className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="Reason (to cancel)" value={completeForm.cancelReason} onChange={(e) => setCompleteForm({ ...completeForm, cancelReason: e.target.value })} />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setOpenEng(null)} className="px-4 py-2 border rounded-lg">Close</button>
              {openEng.status === 'scheduled' && (
                <>
                  <button
                    disabled={engBusy || !completeForm.cancelReason.trim()}
                    onClick={() => engAction(() => supplierEngagementService.cancel(openEng.id, completeForm.cancelReason.trim()))}
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg disabled:opacity-50"
                  >
                    Cancel Engagement
                  </button>
                  <button
                    disabled={engBusy}
                    onClick={() =>
                      engAction(() =>
                        supplierEngagementService.complete(openEng.id, {
                          outcome: completeForm.outcome,
                          score: completeForm.score === '' ? undefined : Number(completeForm.score),
                        }),
                      )
                    }
                    className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
                  >
                    Mark Completed
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Open action items across engagements */}
      {showActionItems && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowActionItems(false)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">Supplier Action Items</h3>
            {engError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{engError}</div>}
            {engagements.flatMap((e) => e.actionItems.map((a) => ({ e, a }))).length === 0 && (
              <p className="text-sm text-gray-500">No action items. Add them on an engagement.</p>
            )}
            {engagements.flatMap((e) => e.actionItems.map((a) => ({ e, a })))
              .sort((x, y) => Number(x.a.done) - Number(y.a.done))
              .map(({ e, a }) => (
                <label key={a.id} className="flex items-start gap-2 text-sm border-b pb-2">
                  <input type="checkbox" className="mt-1" checked={a.done} onChange={(ev) => toggleItem(e, a.id, ev.target.checked)} />
                  <span className="flex-1">
                    <span className={a.done ? 'line-through text-gray-500' : 'font-medium'}>{a.text}</span>
                    <span className="block text-xs text-gray-500">
                      {e.supplierName || 'All suppliers'} · {e.subject} {a.owner ? `· ${a.owner}` : ''} {a.dueDate ? `· due ${a.dueDate}` : ''}
                    </span>
                  </span>
                </label>
              ))}
            <div className="flex justify-end">
              <button onClick={() => setShowActionItems(false)} className="px-4 py-2 border rounded-lg">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
