'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Award, Users, CheckCircle, XCircle, Download, Key, Clock } from 'lucide-react'
import {
  ItAdminService,
  type ItUserDto,
  type LicenseFeatureDto,
  type LicenseUserDto,
} from '@/services/it-admin.service'
import { exportToCsv } from '@/lib/export'

const DAY = 86_400_000

/**
 * Licence use in this company: user accounts, licences assigned to people
 * (/it-admin/license-users) and the module features switched on
 * (/it-admin/license-features). The subscription itself (plan, term, billing)
 * is agreed with the provider and is not stored here.
 */
export default function LicenseManagement() {
  const [features, setFeatures] = useState<LicenseFeatureDto[]>([])
  const [assigned, setAssigned] = useState<LicenseUserDto[]>([])
  const [users, setUsers] = useState<ItUserDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([ItAdminService.getLicenseFeatures(), ItAdminService.getLicenseUsers(), ItAdminService.getUsers()])
      .then(([f, a, u]) => {
        if (cancelled) return
        setFeatures(f ?? [])
        setAssigned(a ?? [])
        setUsers(u ?? [])
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load licence data')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const summary = useMemo(() => {
    const now = Date.now()
    const activeUsers = users.filter((u) => (u.status ?? '').toLowerCase() === 'active')
    const signedInLast30 = activeUsers.filter((u) => u.lastLogin && now - Date.parse(u.lastLogin) <= 30 * DAY).length
    const activeAssigned = assigned.filter((a) => (a.status ?? '').toLowerCase() === 'active')
    const byType = new Map<string, number>()
    activeAssigned.forEach((a) => byType.set(a.licenseType || 'Unspecified', (byType.get(a.licenseType || 'Unspecified') ?? 0) + 1))
    return {
      activeUsers: activeUsers.length,
      signedInLast30,
      assigned: activeAssigned.length,
      byType: [...byType.entries()].sort((a, b) => b[1] - a[1]),
      featuresOn: features.filter((f) => f.enabled && f.included).length,
    }
  }, [users, assigned, features])

  const categories = useMemo(() => {
    const map = new Map<string, LicenseFeatureDto[]>()
    features.forEach((f) => map.set(f.category || 'Other', [...(map.get(f.category || 'Other') ?? []), f]))
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [features])

  const handleDownloadReport = () => {
    exportToCsv(
      'license-features',
      features.map((f) => ({
        feature: f.name,
        category: f.category,
        included: f.included ? 'yes' : 'no',
        enabled: f.enabled ? 'yes' : 'no',
        used: f.usageCount ?? 0,
        limit: f.usageLimit ?? '',
      })),
    )
  }

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">License Management</h1>
          <p className="text-gray-600 mt-1">User accounts, assigned licences and the modules enabled for this company</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadReport}
            disabled={features.length === 0}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4 inline mr-2" />
            Download Report
          </button>
          <Link
            href="/it-admin/license/users"
            className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-purple-600 to-blue-600 rounded-lg hover:from-purple-700 hover:to-blue-700"
          >
            <Key className="h-4 w-4 inline mr-2" />
            Assign Licences
          </Link>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {loading && <div className="text-sm text-gray-500">Loading licence data…</div>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {[
          { title: 'Active user accounts', value: summary.activeUsers, icon: Users, note: 'Status active' },
          { title: 'Signed in, last 30 days', value: summary.signedInLast30, icon: Clock, note: 'Active accounts with a recent login' },
          { title: 'Licences assigned', value: summary.assigned, icon: Award, note: summary.byType.map(([t, n]) => `${t}: ${n}`).join(', ') || 'None assigned' },
          { title: 'Modules enabled', value: summary.featuresOn, icon: CheckCircle, note: `of ${features.length} features` },
        ].map((card) => (
          <div key={card.title} className="bg-white border border-gray-200 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-600">{card.title}</p>
              <card.icon className="h-5 w-5 text-purple-600" />
            </div>
            <p className="text-3xl font-bold text-gray-900 mt-1">{card.value}</p>
            <p className="text-xs text-gray-500 mt-1">{card.note}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Modules and features</h2>
        </div>
        {categories.length === 0 && !loading ? (
          <p className="p-4 text-sm text-gray-500">No licence features are configured for this company.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2 text-left">Feature</th>
                <th className="px-4 py-2 text-left">Category</th>
                <th className="px-4 py-2 text-left">Included</th>
                <th className="px-4 py-2 text-left">Enabled</th>
                <th className="px-4 py-2 text-right">Usage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categories.flatMap(([category, list]) =>
                list.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-2">
                      <div className="font-medium text-gray-900">{f.name}</div>
                      {f.description && <div className="text-xs text-gray-500">{f.description}</div>}
                    </td>
                    <td className="px-4 py-2">{category}</td>
                    <td className="px-4 py-2">
                      {f.included ? <CheckCircle className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-gray-400" />}
                    </td>
                    <td className="px-4 py-2">
                      {f.enabled ? <CheckCircle className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-gray-400" />}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {f.usageCount ?? 0}{f.usageLimit ? ` / ${f.usageLimit}` : ''}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        )}
      </div>

      <p className="text-xs text-gray-500">
        Subscription plan, term and billing are agreed with your OptiForge provider and are not shown here.
      </p>
    </div>
  )
}
