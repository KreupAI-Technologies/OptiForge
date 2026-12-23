'use client'
import { ZoomIn } from 'lucide-react';
export default function DrillThroughAnalysis() {
  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <h1 className="text-xl font-semibold text-gray-900">
          Drill-Through Analysis
        </h1>
        <p className="text-gray-600 mt-1">Interactive data exploration with hierarchical drill-down</p>
      </div>
      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <div className="text-center py-6">
          <ZoomIn className="h-5 w-5 text-purple-600 mb-2" />
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Click any data point to drill deeper</h3>
          <p className="text-gray-600">Navigate through data hierarchies: Year → Quarter → Month → Day</p>
        </div>
      </div>
    </div>
  );
}
