'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  Search,
  FileDown,
  Eye,
  CheckCircle,
  Banknote,
  AlertCircle,
  TrendingUp,
  Loader2,
} from 'lucide-react'
import { PayrollService, SalarySlip } from '@/services/payroll.service'
import { PayrollRunsService, apiError } from '@/services/payroll-runs.service'
import { exportToCsv } from '@/lib/export'
import { readable } from '@/lib/readable';
import { currencySign } from '@/lib/currency';

interface PayrollRecord {
  id: string
  payrollId: string
  employeeId: string
  employeeName: string
  department: string
  payPeriod: string
  basicSalary: number
  hra: number
  transportAllowance: number
  medicalAllowance: number
  taxDeduction: number
  pfDeduction: number
  insurance: number
  netSalary: number
  paymentMethod: string
  status: 'draft' | 'processed' | 'paid' | 'on_hold' | 'cancelled'
}

// A generated salary slip (earnings/deductions are component lines) in page format.
const line = (lines: { component: string; amount: number }[] | undefined, re: RegExp) =>
  (lines ?? []).filter((l) => re.test(l.component)).reduce((sum, l) => sum + (Number(l.amount) || 0), 0)

const SLIP_STATUS: Record<string, PayrollRecord['status']> = {
  Draft: 'draft',
  Generated: 'processed',
  Sent: 'processed',
  Paid: 'paid',
  'On Hold': 'on_hold',
  Cancelled: 'cancelled',
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const transformSalarySlip = (slip: SalarySlip): PayrollRecord => ({
  id: slip.id,
  payrollId: slip.payrollId,
  employeeId: slip.employeeCode || slip.employeeId,
  employeeName: slip.employeeName || 'Unknown',
  department: slip.department || 'Unassigned',
  payPeriod: `${MONTHS[slip.month - 1] ?? slip.month} ${slip.year}`,
  basicSalary: line(slip.earnings, /basic/i),
  hra: line(slip.earnings, /hra|house rent/i),
  transportAllowance: line(slip.earnings, /convey|transport/i),
  medicalAllowance: line(slip.earnings, /medical/i),
  taxDeduction: Number(slip.tds) || 0,
  pfDeduction: Number(slip.pfEmployeeContribution) || 0,
  insurance: Number(slip.esiEmployeeContribution) || 0,
  netSalary: Number(slip.netSalary) || 0,
  paymentMethod: slip.paymentMode || '—',
  status: SLIP_STATUS[slip.status] ?? 'draft',
})

export default function PayrollPage() {
  const [payrollData, setPayrollData] = useState<PayrollRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [stats, setStats] = useState({
    totalPayroll: 0,
    paidThisMonth: 0,
    pendingPayments: 0,
    avgSalary: 0
  })
  const router = useRouter()
  const [processingId, setProcessingId] = useState<string | null>(null)

  // Load payroll data from service
  const loadPayrollData = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch salary slips and statistics
      const salarySlips = await PayrollService.getSalarySlips()

      const records = salarySlips.map(transformSalarySlip)
      setPayrollData(records)

      const totalPayroll = records.reduce((sum, record) => sum + (Number(record.netSalary) || 0), 0)
      const paidAmount = records
        .filter(r => r.status === 'paid')
        .reduce((sum, record) => sum + (Number(record.netSalary) || 0), 0)
      const pendingAmount = records
        .filter(r => r.status === 'draft' || r.status === 'processed')
        .reduce((sum, record) => sum + (Number(record.netSalary) || 0), 0)
      const avgSalary = records.length > 0 ? totalPayroll / records.length : 0

      setStats({
        totalPayroll,
        paidThisMonth: paidAmount,
        pendingPayments: pendingAmount,
        avgSalary: Math.round(avgSalary)
      })
    } catch (err) {
      console.error('Error loading payroll data:', err)
      setError('Failed to load payroll data. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPayrollData()
  }, [])

  const filteredData = payrollData.filter(record => {
    const matchesSearch = (record.employeeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (record.id ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || record.status === statusFilter
    const matchesDepartment = departmentFilter === 'all' || record.department === departmentFilter
    return matchesSearch && matchesStatus && matchesDepartment
  })


  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'bg-gray-100 text-gray-700'
      case 'processed': return 'bg-blue-100 text-blue-700'
      case 'paid': return 'bg-green-100 text-green-700'
      case 'on_hold': return 'bg-yellow-100 text-yellow-700'
      case 'cancelled': return 'bg-red-100 text-red-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  const handleExport = () => {
    exportToCsv('payroll', filteredData as unknown as Record<string, unknown>[])
  }

  const handleView = (id: string) => {
    router.push(`/hr/payroll/view/${id}`)
  }

  // A draft slip belongs to a payroll run that has not been processed yet: process the run.
  const handleProcess = async (record: PayrollRecord) => {
    if (processingId) return
    setProcessingId(record.id)
    try {
      await PayrollRunsService.process(record.payrollId)
      await loadPayrollData()
    } catch (err) {
      setError(apiError(err, 'Failed to process the payroll run'))
    } finally {
      setProcessingId(null)
    }
  }

  // Show loading state
  if (loading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <p className="text-gray-600">Loading payroll data...</p>
        </div>
      </div>
    )
  }

  // Show error state
  if (error) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="text-red-500 text-base font-medium">{error}</div>
          <Button
            onClick={() => window.location.reload()}
          >
            Retry
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="p-3">
      <div className="space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Payroll</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{(stats.totalPayroll ?? 0).toLocaleString()}</p>
              </div>
              <Banknote className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Paid This Month</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{(stats.paidThisMonth ?? 0).toLocaleString()}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending Payments</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{(stats.pendingPayments ?? 0).toLocaleString()}</p>
              </div>
              <AlertCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Avg Salary</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{(stats.avgSalary ?? 0).toLocaleString()}</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
            <div className="flex-1 flex flex-col md:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
                <input
                  type="text"
                  placeholder="Search by employee name or payroll ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="draft">Draft</option>
                <option value="processed">Processed</option>
                <option value="paid">Paid</option>
                <option value="on_hold">On Hold</option>
              </select>

              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Departments</option>
                <option value="Production">Production</option>
                <option value="Quality Control">Quality Control</option>
                <option value="Engineering">Engineering</option>
                <option value="HR">HR</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Finance">Finance</option>
              </select>
            </div>

            <Button
              onClick={handleExport}
            >
              <FileDown />
              Export Report
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>
                  Employee
                </th>
                <th>
                  Department
                </th>
                <th>
                  Pay Period
                </th>
                <th>
                  Basic Salary
                </th>
                <th>
                  Allowances
                </th>
                <th>
                  Deductions
                </th>
                <th>
                  Net Salary
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((record) => {
                const totalAllowances = record.hra + record.transportAllowance + record.medicalAllowance
                const totalDeductions = record.taxDeduction + record.pfDeduction + record.insurance

                return (
                  <tr key={record.id}>
                    <td>
                      <div className="font-medium text-gray-900">{readable(record.employeeName, '—')}</div>
                      <div className="text-gray-500">{record.employeeId}</div>
                    </td>
                    <td className="text-gray-900">
                      {record.department}
                    </td>
                    <td className="text-gray-900">
                      {record.payPeriod}
                    </td>
                    <td className="text-gray-900">
                      {currencySign()}{(record.basicSalary ?? 0).toLocaleString()}
                    </td>
                    <td>
                      <div className="text-gray-900">{currencySign()}{totalAllowances.toLocaleString()}</div>
                      <div className="text-xs text-gray-500">
                        HRA + Transport + Medical
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{currencySign()}{totalDeductions.toLocaleString()}</div>
                      <div className="text-xs text-gray-500">
                        Tax + PF + Insurance
                      </div>
                    </td>
                    <td className="font-semibold text-gray-900">
                      {currencySign()}{(record.netSalary ?? 0).toLocaleString()}
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${getStatusColor(record.status)}`}>
                        {(record.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="font-medium">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleView(record.id)}
                          className="text-blue-600 hover:text-blue-800"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {record.status === 'draft' && (
                          <button
                            onClick={() => handleProcess(record)}
                            disabled={processingId === record.id}
                            className="text-green-600 hover:text-green-800 disabled:opacity-50"
                          >
                            <CheckCircle className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </DataGrid>
        </div>

      </div>
    </div>
  )
}
