'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { exportToCsv } from '@/lib/export'
import { estimationResourceRateService } from '@/services/estimation-resource-rate.service'
import {
  Users,
  TrendingUp,
  Edit2,
  Save,
  History,
  ArrowLeft,
  Search,
  Filter,
  Download,
  Plus,
  Award
} from 'lucide-react'
import { rowMatches } from '@/lib/row-search'
import { currencySign } from '@/lib/currency';

interface LaborRate {
  id: string
  skillCode: string
  skillName: string
  department: string
  skillLevel: 'trainee' | 'skilled' | 'expert' | 'supervisor'
  standardRate: number
  overtimeRate: number
  holidayRate: number
  effectiveFrom: string
  lastUpdated: string
  status: 'active' | 'inactive'; currency?: string;
}

const SKILL_LEVELS: LaborRate['skillLevel'][] = ['trainee', 'skilled', 'expert', 'supervisor']

const COMPANY_ID = ''

export default function LaborRatesPage() {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState<number>(0)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [activeOnly, setActiveOnly] = useState(false)
  const [laborRates, setLaborRates] = useState<LaborRate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const handleAddRate = () => {
    router.push('/estimation/rates/labor/add')
  }

  const handleExport = () => {
    exportToCsv('labor-rates', laborRates)
  }

  const handleViewHistory = (laborId: string) => {
    router.push(`/estimation/rates/labor/history/${laborId}`)
  }

  const handleStartEdit = (labor: LaborRate) => {
    setEditingId(labor.id)
    setEditValue(labor.standardRate)
  }

  const handleSaveRate = async (laborId: string) => {
    setSavingId(laborId)
    setLoadError(null)
    try {
      await estimationResourceRateService.updateResourceRate(COMPANY_ID, laborId, {
        standardRate: editValue,
      })
      setLaborRates((prev) =>
        prev.map((l) => (l.id === laborId ? { ...l, standardRate: editValue } : l))
      )
      setEditingId(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update labor rate')
    } finally {
      setSavingId(null)
    }
  }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        // Backend returns raw ResourceRate[] (rateType=Labor); map to the page's LaborRate model.
        const res = await estimationResourceRateService.findAllResourceRates('', {
          rateType: 'Labor',
        })
        const raw = (Array.isArray(res) ? res : []) as any[]
        const mapped: LaborRate[] = raw.map((r) => {
          const level = String(r.subCategory ?? '').toLowerCase()
          return {
            id: r.id,
            skillCode: r.code ?? '',
            skillName: r.name ?? '',
            department: r.category ?? '',
            skillLevel: SKILL_LEVELS.includes(level as LaborRate['skillLevel'])
              ? (level as LaborRate['skillLevel'])
              : 'skilled',
            standardRate: Number(r.standardRate ?? 0),
            overtimeRate: Number(r.overtimeRate ?? Number(r.standardRate ?? 0) * 1.5),
            holidayRate: Number(r.maximumRate ?? Number(r.standardRate ?? 0) * 2),
            effectiveFrom: r.effectiveFrom ?? '',
            lastUpdated: r.updatedAt ?? '',
            status: r.isActive === false ? 'inactive' : 'active', currency: r.currency,
          }
        })
        if (!cancelled) setLaborRates(mapped)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load labor rates')
          setLaborRates([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const getSkillLevelColor = (level: string) => {
    switch (level) {
      case 'trainee':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'skilled':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'expert':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'supervisor':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'inactive':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const visibleLaborRates = activeOnly
    ? laborRates.filter((l) => l.status === 'active')
    : laborRates

  const totalLabor = laborRates.length
  const avgRate = totalLabor > 0 ? laborRates.reduce((sum, l) => sum + (Number(l.standardRate) || 0), 0) / totalLabor : 0
  const expertCount = laborRates.filter(l => l.skillLevel === 'expert').length
  const supervisorCount = laborRates.filter(l => l.skillLevel === 'supervisor').length

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Labor Rates</h1>
            <p className="text-sm text-gray-600 mt-1">Standard hourly rates by skill and department</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveOnly((v) => !v)}
            className={`px-4 py-2 border rounded-lg flex items-center gap-2 ${
              activeOnly
                ? 'text-blue-700 bg-blue-50 border-blue-300'
                : 'text-gray-700 bg-white border-gray-300 hover:bg-gray-50'
            }`}>
            <Filter className="h-4 w-4" />
            {activeOnly ? 'Active Only' : 'Filter'}
          </button>
          <Button
            variant="outline"
            onClick={handleExport}>
            <Download />
            Export
          </Button>
          <Button
            onClick={handleAddRate}>
            <Plus />
            Add Rate
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading labor rates…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && laborRates.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No labor rates found.
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Skills</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalLabor}</p>
              <p className="text-xs text-gray-600 mt-1">Active rates</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Rate</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{avgRate.toFixed(0)}/hr</p>
              <p className="text-xs text-gray-600 mt-1">Standard rate</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Expert Level</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{expertCount}</p>
              <p className="text-xs text-gray-600 mt-1">Specialists</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Supervisors</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{supervisorCount}</p>
              <p className="text-xs text-gray-600 mt-1">Leadership roles</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Labor Rates Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Labor Rates by Skill</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search skills..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="of-table">
            <thead>
              <tr>
                <th>Skill</th>
                <th>Department</th>
                <th>Level</th>
                <th>Standard Rate</th>
                <th>Overtime Rate</th>
                <th>Holiday Rate</th>
                <th>Effective From</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleLaborRates.filter((r) => rowMatches(r, searchTerm)).map((labor) => (
                <tr key={labor.id}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{labor.skillName}</p>
                      <p className="text-xs text-gray-600 mt-1">{labor.skillCode}</p>
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{labor.department}</p>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getSkillLevelColor(labor.skillLevel)}`}>
                      {(labor.skillLevel ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    {editingId === labor.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={editValue}
                          onChange={(e) => setEditValue(Number(e.target.value))}
                          className="h-8 w-20 rounded border border-gray-300 px-2 text-sm"
                        />
                        <span className="text-xs text-gray-600">/hr</span>
                      </div>
                    ) : (
                      <p className="font-semibold text-gray-900">{currencySign(labor.currency)}{labor.standardRate}/hr</p>
                    )}
                  </td>
                  <td>
                    <p className="font-medium text-orange-600">{currencySign(labor.currency)}{labor.overtimeRate}/hr</p>
                    <p className="text-xs text-gray-600">1.5x standard</p>
                  </td>
                  <td>
                    <p className="font-medium text-red-600">{currencySign(labor.currency)}{labor.holidayRate}/hr</p>
                    <p className="text-xs text-gray-600">2x standard</p>
                  </td>
                  <td>
                    <p className="text-gray-900">{labor.effectiveFrom}</p>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(labor.status)}`}>
                      {(labor.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      {editingId === labor.id ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleSaveRate(labor.id)}
                          disabled={savingId === labor.id}
                          className="h-7 w-7"
                          title="Save Rate"
                        >
                          <Save />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleStartEdit(labor)}
                          className="h-7 w-7"
                          title="Edit Rate"
                        >
                          <Edit2 />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleViewHistory(labor.id)}
                        className="h-7 w-7">
                        <History />
                      </Button>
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
}
