'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BarChart3, TrendingUp, Filter, Share2 } from 'lucide-react'
import { fetchSavedReportItems, type ReportSavedItem } from '@/services/reports-management.service'

export default function SelfServiceBI() {
  const router = useRouter()
  const [items, setItems] = useState<ReportSavedItem[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchSavedReportItems()
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load saved reports'))
  }, [])

  const views = items.reduce((s, r) => s + (r.runCount ?? 0), 0)
  const favourites = items.filter((r) => r.isFavorite).length
  const shared = items.filter((r) => r.isShared).length

  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
          <BarChart3 className="h-8 w-8 text-blue-600" />
          Self-Service BI
        </h2>
        <p className="text-gray-600 mt-1">Drag-and-drop report builder with no-code analytics</p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <BarChart3 className="h-8 w-8 text-blue-600 mb-3" />
          <div className="text-3xl font-bold text-gray-900 mb-1">{items.length}</div>
          <div className="text-sm text-gray-600">Custom Reports</div>
        </div>
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <TrendingUp className="h-8 w-8 text-green-600 mb-3" />
          <div className="text-3xl font-bold text-green-600 mb-1">{views.toLocaleString()}</div>
          <div className="text-sm text-gray-600">Report Runs</div>
        </div>
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <Filter className="h-8 w-8 text-purple-600 mb-3" />
          <div className="text-3xl font-bold text-purple-600 mb-1">{favourites}</div>
          <div className="text-sm text-gray-600">Favourites</div>
        </div>
        <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
          <Share2 className="h-8 w-8 text-orange-600 mb-3" />
          <div className="text-3xl font-bold text-orange-600 mb-1">{shared}</div>
          <div className="text-sm text-gray-600">Shared Reports</div>
        </div>
      </div>

      <div className="bg-white shadow-lg border border-gray-200 rounded-lg p-3">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Report Builder</h3>
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-8 rounded-lg border-2 border-dashed border-blue-300">
          <div className="text-center">
            <BarChart3 className="h-16 w-16 text-blue-600 mb-2" />
            <h4 className="text-xl font-bold text-gray-900 mb-2">Drag & Drop Report Builder</h4>
            <p className="text-gray-600 mb-2">Create custom reports with no SQL required - just drag dimensions and measures</p>
            <div className="flex justify-center gap-2">
              <button onClick={() => router.push('/reports/custom?new=1')} className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Start Building</button>
              <button onClick={() => router.push('/reports/custom#templates')} className="px-3 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">Use Template</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
