'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { exportToCsv } from '@/lib/export'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { projectManagementService } from '@/services/ProjectManagementService'
import { currentLoad, loadClass, weekStarts, weeklyLoad } from '@/components/project-management/capacity-timeline'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import {
  Users,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Download,
  Search,
  UserPlus,
} from 'lucide-react'
import { currencySign } from '@/lib/currency';

interface Resource {
  id: string
  name: string
  role: string
  skills: string[]
  hourlyRate: number
  availability: number
  allocations: ProjectAllocation[]
}

interface ProjectAllocation {
  projectId: string
  projectName: string
  allocationPercentage: number
  startDate: string
  endDate: string
  color: string
}

interface UtilizationData {
  name: string
  allocated: number
  available: number
  utilizationRate: number
}

export default function ResourceCapacityPage() {
  const [resources, setResources] = useState<Resource[]>([])
  const [selectedView, setSelectedView] = useState<'matrix' | 'utilization' | 'calendar'>('matrix')
  const [searchQuery, setSearchQuery] = useState('')
  const [skillFilter, setSkillFilter] = useState<string>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [timelineFrom, setTimelineFrom] = useState(() => new Date().toISOString().slice(0, 10))
  const TIMELINE_WEEKS = 12

  useEffect(() => {
    fetchResourceData()
  }, [])

  const fetchResourceData = async () => {
    setIsLoading(true)
    try {
      const [allocRows, resourceRows] = await Promise.all([
        projectManagementService.getPmResourceAllocations().catch(() => []),
        projectManagementService.listAllResources().catch(() => []),
      ])
      const palette = ["var(--chart-1)", "var(--chart-4)", "var(--chart-2)", "var(--chart-3)", "var(--chart-6)", "var(--chart-7)"]
      const byResource = new Map<string, Resource>()
      const ensure = (id: string, name: string, role: string, skills: string[], rate: number): Resource => {
        let r = byResource.get(id)
        if (!r) {
          r = { id, name, role, skills, hourlyRate: rate, availability: 100, allocations: [] }
          byResource.set(id, r)
        }
        return r
      }
      ;(Array.isArray(resourceRows) ? resourceRows : []).forEach((res: any) => {
        const id = String(res.id ?? res.resourceId ?? res.employeeId ?? res.name ?? "")
        if (!id) return
        ensure(id, res.name ?? res.resourceName ?? res.employeeName ?? "Resource", res.role ?? res.designation ?? res.resourceType ?? "", Array.isArray(res.skills) ? res.skills : [], Number(res.hourlyRate ?? res.rate ?? 0))
      })
      ;(Array.isArray(allocRows) ? allocRows : []).forEach((a: any, idx: number) => {
        const rid = String(a.resourceId ?? a.employeeId ?? a.resource ?? a.resourceName ?? a.name ?? `res-${idx}`)
        const r = ensure(rid, a.resourceName ?? a.employeeName ?? a.resource ?? a.name ?? "Resource", a.role ?? a.designation ?? "", [], Number(a.hourlyRate ?? 0))
        r.allocations.push({
          projectId: String(a.projectId ?? a.project ?? ""),
          projectName: a.projectName ?? a.project ?? "",
          allocationPercentage: Number(a.allocationPercentage ?? a.allocation ?? a.percentage ?? 0),
          startDate: a.startDate ?? "",
          endDate: a.endDate ?? "",
          color: palette[idx % palette.length],
        })
      })
      setResources(Array.from(byResource.values()))
    } catch {
      setResources([])
    } finally {
      setIsLoading(false)
    }
  }

  // Utilisation = allocations in force today (ended or future ones don't count).
  const today = new Date().toISOString().slice(0, 10)
  const calculateUtilization = (resource: Resource): number => currentLoad(resource.allocations, today)
  const weeks = weekStarts(timelineFrom, TIMELINE_WEEKS)
  const shiftTimeline = (deltaWeeks: number) => {
    const d = new Date(`${weeks[0]}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + deltaWeeks * 7)
    setTimelineFrom(d.toISOString().slice(0, 10))
  }

  const getUtilizationStatus = (utilization: number): { color: string; text: string } => {
    if (utilization > 100) return { color: 'text-red-600 bg-red-100', text: 'Overallocated' }
    if (utilization >= 80) return { color: 'text-yellow-600 bg-yellow-100', text: 'Fully Allocated' }
    return { color: 'text-green-600 bg-green-100', text: 'Available' }
  }

  const utilizationChartData: UtilizationData[] = resources.map((resource) => {
    const allocated = calculateUtilization(resource)
    return {
      name: (resource.name ?? '').split(' ')[0],
      allocated,
      available: resource.availability - allocated,
      utilizationRate: allocated,
    }
  })

  const allSkills = Array.from(new Set(resources.flatMap((r) => r.skills)))

  const filteredResources = resources.filter((resource) => {
    const matchesSearch =
      (resource.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (resource.role ?? '').toLowerCase().includes(searchQuery.toLowerCase())
    const matchesSkill = skillFilter === 'all' || resource.skills.includes(skillFilter)
    return matchesSearch && matchesSkill
  })

  const stats = {
    totalResources: resources.length,
    fullyAllocated: resources.filter((r) => calculateUtilization(r) >= 80).length,
    overallocated: resources.filter((r) => calculateUtilization(r) > 100).length,
    avgUtilization: resources.length
      ? Math.round(
        resources.reduce((sum, r) => sum + calculateUtilization(r), 0) / (resources.length || 1)
      )
      : 0,
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-2"></div>
          <p className="text-gray-600">Loading resources...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Resource Capacity Planning</h1>
          <p className="text-gray-500 mt-1">Team allocation, utilization tracking, and capacity planning</p>
        </div>
        <div className="flex gap-2">
          <Link href="/project-management/resource-allocation" className={buttonVariants({ variant: 'outline' })}>
            <UserPlus />
            Allocate Resource
          </Link>
          <Button
            variant="outline"
            onClick={() => exportToCsv('resource-capacity', resources as unknown as Record<string, unknown>[])}
            disabled={resources.length === 0}>
            <Download />
            Export
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Resources</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{stats.totalResources}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Fully Allocated (≥80%)</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{stats.fullyAllocated}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Overallocated ({'>'} 100%)</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{stats.overallocated}</p>
              {stats.overallocated > 0 && (
                <p className="text-sm text-red-600 mt-1 flex items-center gap-1">
                  <AlertTriangle className="h-4 w-4" />
                  Needs attention
                </p>
              )}
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Avg Utilization</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{stats.avgUtilization}%</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* View Tabs and Filters */}
      <div className="bg-white p-3 rounded-lg border border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <button
              onClick={() => setSelectedView('matrix')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${selectedView === 'matrix'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              Allocation Matrix
            </button>
            <button
              onClick={() => setSelectedView('utilization')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${selectedView === 'utilization'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              Utilization Chart
            </button>
            <button
              onClick={() => setSelectedView('calendar')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${selectedView === 'calendar'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
            >
              Calendar View
            </button>
          </div>

          <div className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search resources..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <select
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Skills</option>
              {allSkills.map((skill) => (
                <option key={skill} value={skill}>
                  {skill}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Allocation Matrix View */}
      {selectedView === 'matrix' && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr>
                  <th className="sticky left-0 z-10">
                    Resource
                  </th>
                  <th>
                    Role
                  </th>
                  <th>
                    Skills
                  </th>
                  <th>
                    Projects
                  </th>
                  <th>
                    Utilization
                  </th>
                  <th>
                    Available
                  </th>
                  <th>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredResources.map((resource) => {
                  const utilization = calculateUtilization(resource)
                  const status = getUtilizationStatus(utilization)

                  return (
                    <tr key={resource.id}>
                      <td className="sticky left-0 bg-white z-10">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center">
                            <span className="text-blue-600 font-medium">
                              {resource.name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')}
                            </span>
                          </div>
                          <div className="ml-3">
                            <div className="font-medium text-gray-900">{resource.name}</div>
                            <div className="text-gray-500">{currencySign()}{resource.hourlyRate}/hr</div>
                          </div>
                        </div>
                      </td>
                      <td className="text-gray-900">
                        {resource.role}
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {resource.skills.slice(0, 2).map((skill) => (
                            <span
                              key={skill}
                              className="inline-flex px-1.5 py-0.5 text-xs font-medium rounded bg-gray-100 text-gray-800"
                            >
                              {skill}
                            </span>
                          ))}
                          {(resource.skills ?? []).length > 2 && (
                            <span className="inline-flex px-1.5 py-0.5 text-xs font-medium rounded bg-gray-100 text-gray-800">
                              +{(resource.skills ?? []).length - 2}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="space-y-2">
                          {(resource.allocations ?? []).map((alloc) => (
                            <div key={alloc.projectId} className="flex items-center gap-2">
                              <div
                                className="w-3 h-3 rounded"
                                style={{ backgroundColor: alloc.color }}
                              ></div>
                              <span className="text-gray-900">{alloc.projectName}</span>
                              <span className="font-medium text-gray-700">
                                {alloc.allocationPercentage}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-gray-200 rounded-full h-2 max-w-[100px]">
                            <div
                              className={`h-2 rounded-full ${utilization > 100
                                  ? 'bg-red-500'
                                  : utilization >= 80
                                    ? 'bg-yellow-500'
                                    : 'bg-green-500'
                                }`}
                              style={{ width: `${Math.min(utilization, 100)}%` }}
                            />
                          </div>
                          <span className="font-medium text-gray-900">{utilization}%</span>
                        </div>
                      </td>
                      <td className="text-gray-900">
                        {Math.max(0, resource.availability - utilization)}%
                      </td>
                      <td>
                        <span
                          className={`inline-flex px-1.5 py-0.5 text-xs font-semibold rounded ${status.color}`}
                        >
                          {status.text}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </DataGrid>
          </div>
        </div>
      )}

      {/* Utilization Chart View */}
      {selectedView === 'utilization' && (
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Resource Utilization Overview</h3>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={utilizationChartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis label={{ value: 'Allocation %', angle: -90, position: 'insideLeft' }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="allocated" stackId="a" name="Allocated">
                {utilizationChartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={
                      entry.utilizationRate > 100
                        ? 'var(--chart-6)'
                        : entry.utilizationRate >= 80
                          ? 'var(--chart-2)'
                          : 'var(--chart-4)'
                    }
                  />
                ))}
              </Bar>
              <Bar dataKey="available" stackId="a" fill="#e5e7eb" name="Available" />
            </BarChart>
          </ResponsiveContainer>

          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-sm text-gray-500">Available ({'<'} 80%)</p>
              <div className="flex items-center justify-center gap-2 mt-2">
                <div className="w-4 h-4 bg-green-500 rounded"></div>
                <p className="text-xl font-semibold text-gray-900">
                  {utilizationChartData.filter((d) => d.utilizationRate < 80).length}
                </p>
              </div>
            </div>
            <div>
              <p className="text-sm text-gray-500">Fully Allocated (80-100%)</p>
              <div className="flex items-center justify-center gap-2 mt-2">
                <div className="w-4 h-4 bg-yellow-500 rounded"></div>
                <p className="text-xl font-semibold text-gray-900">
                  {
                    utilizationChartData.filter(
                      (d) => d.utilizationRate >= 80 && d.utilizationRate <= 100
                    ).length
                  }
                </p>
              </div>
            </div>
            <div>
              <p className="text-sm text-gray-500">Overallocated ({'>'} 100%)</p>
              <div className="flex items-center justify-center gap-2 mt-2">
                <div className="w-4 h-4 bg-red-500 rounded"></div>
                <p className="text-xl font-semibold text-gray-900">
                  {utilizationChartData.filter((d) => d.utilizationRate > 100).length}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Calendar View: weekly load per resource */}
      {selectedView === 'calendar' && (
        <div className="bg-white p-3 rounded-lg border border-gray-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
               Weekly allocation, {TIMELINE_WEEKS} weeks
            </h3>
            <div className="flex items-center gap-2 text-sm">
              <Button variant="outline" size="sm" onClick={() => shiftTimeline(-4)}>← 4 weeks</Button>
              <Button variant="outline" size="sm" onClick={() => setTimelineFrom(today)}>This week</Button>
              <Button variant="outline" size="sm" onClick={() => shiftTimeline(4)}>4 weeks →</Button>
            </div>
          </div>
          {filteredResources.length === 0 ? (
            <p className="text-sm text-gray-500 py-3 text-center">No resources match these filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <DataGrid search={false} emptyText={null}>
                <thead>
                  <tr>
                    <th className="sticky left-0 bg-white">Resource</th>
                    {weeks.map((w) => (
                      <th key={w}>
                        {new Date(`${w}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' })}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredResources.map((r) => {
                    const load = weeklyLoad(r.allocations, weeks)
                    return (
                      <tr key={r.id} className="border-t">
                        <td className="sticky left-0 bg-white">
                          <div className="font-medium text-gray-900">{r.name}</div>
                          <div className="text-gray-500">{r.role}</div>
                        </td>
                        {load.map((pct, i) => {
                          const end = new Date(`${weeks[i]}T00:00:00Z`)
                          end.setUTCDate(end.getUTCDate() + 6)
                          const projects = r.allocations
                            .filter((a) => (!a.startDate || a.startDate.slice(0, 10) <= end.toISOString().slice(0, 10)) && (!a.endDate || a.endDate.slice(0, 10) >= weeks[i]))
                            .map((a) => `${a.projectName || a.projectId}: ${a.allocationPercentage}%`)
                          return (
                            <td key={weeks[i]}>
                              <div
                                title={projects.length ? projects.join('\n') : 'Free'}
                                className={`rounded text-center py-1 font-semibold ${loadClass(pct)}`}
                              >
                                {pct > 0 ? `${pct}%` : '–'}
                              </div>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </DataGrid>
            </div>
          )}
          <div className="flex flex-wrap gap-3 text-xs text-gray-600">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-400" /> Under 80%</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-yellow-400" /> 80-100%</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-500" /> Over 100%</span>
            <span>Hover a week to see the projects. Allocations without dates count in every week.</span>
          </div>
        </div>
      )}
    </div>
  )
}
