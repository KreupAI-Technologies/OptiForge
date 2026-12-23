'use client'
import { Bell, AlertTriangle, TrendingUp, Target } from 'lucide-react'
export default function KPIAlerts() {
  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
          KPI Alerts
        </h2>
        <p className="text-gray-600 mt-1">Real-time notifications when KPIs exceed thresholds</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Bell className="h-5 w-5 text-orange-600 mb-3" />
          <div className="text-xl font-semibold text-gray-900 mb-1">45</div>
          <div className="text-sm text-gray-600">Active Alerts</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <AlertTriangle className="h-5 w-5 text-red-600 mb-3" />
          <div className="text-xl font-semibold text-red-600 mb-1">12</div>
          <div className="text-sm text-gray-600">Critical</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <TrendingUp className="h-5 w-5 text-green-600 mb-3" />
          <div className="text-xl font-semibold text-green-600 mb-1">89%</div>
          <div className="text-sm text-gray-600">Target Met</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Target className="h-5 w-5 text-blue-600 mb-3" />
          <div className="text-xl font-semibold text-blue-600 mb-1">67</div>
          <div className="text-sm text-gray-600">KPIs Tracked</div>
        </div>
      </div>
    </div>
  );
}
