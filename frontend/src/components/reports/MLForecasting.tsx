'use client'
import { TrendingUp, Sparkles, BarChart3 } from 'lucide-react'
export default function MLForecasting() {
  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <h1 className="text-xl font-semibold text-gray-900">
          ML Forecasting
        </h1>
        <p className="text-gray-600 mt-1">Predictive analytics and forecasting</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <TrendingUp className="h-5 w-5 text-green-600 mb-3" />
          <div className="text-xl font-semibold text-green-600 mb-1">95%</div>
          <div className="text-sm text-gray-600">Accuracy</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <BarChart3 className="h-5 w-5 text-blue-600 mb-3" />
          <div className="text-xl font-semibold text-gray-900 mb-1">12</div>
          <div className="text-sm text-gray-600">Models</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Sparkles className="h-5 w-5 text-purple-600 mb-3" />
          <div className="text-xl font-semibold text-gray-900 mb-1">1,234</div>
          <div className="text-sm text-gray-600">Predictions</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <TrendingUp className="h-5 w-5 text-orange-600 mb-3" />
          <div className="text-xl font-semibold text-orange-600 mb-1">90d</div>
          <div className="text-sm text-gray-600">Forecast Horizon</div>
        </div>
      </div>
    </div>
  );
}
