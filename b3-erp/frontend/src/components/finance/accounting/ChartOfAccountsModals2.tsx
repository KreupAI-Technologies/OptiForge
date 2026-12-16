import { useState } from 'react';
import { X, Download, Copy, Archive, Eye, Search, Filter, BarChart3, TrendingUp, FileText, AlertTriangle } from 'lucide-react';

// 6. Export Chart of Accounts Modal (Emerald)
export function ExportChartModal({ isOpen, onClose, onExport }: any) {
  const [settings, setSettings] = useState({
    format: 'Excel',
    includeInactive: false,
    includeBalances: true,
    includeOpeningBalances: true,
    includeChildren: true,
    accountTypes: {
      assets: true,
      liabilities: true,
      equity: true,
      income: true,
      expenses: true
    },
    detailLevel: 'all'
  });

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl">
        <div className="bg-gradient-to-r from-emerald-600 to-emerald-700 px-3 py-2 flex justify-between items-center">
          <h2 className="text-xl font-bold text-white">Export Chart of Accounts</h2>
          <button onClick={onClose} className="text-white hover:text-gray-200"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-6">
          <div className="space-y-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Export Format</label>
              <select
                value={settings.format}
                onChange={(e) => setSettings({...settings, format: e.target.value})}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500"
              >
                <option value="Excel">Excel (.xlsx)</option>
                <option value="CSV">CSV (.csv)</option>
                <option value="PDF">PDF Document</option>
                <option value="JSON">JSON (API Format)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Include Account Types</label>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(settings.accountTypes).map(([key, value]) => (
                  <label key={key} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={value}
                      onChange={(e) => setSettings({
                        ...settings,
                        accountTypes: {...settings.accountTypes, [key]: e.target.checked}
                      })}
                      className="w-4 h-4"
                    />
                    <span className="text-sm capitalize">{key}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Export Options</label>
              <div className="space-y-2">
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={settings.includeInactive}
                    onChange={(e) => setSettings({...settings, includeInactive: e.target.checked})}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Include Inactive Accounts</span>
                </label>
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={settings.includeBalances}
                    onChange={(e) => setSettings({...settings, includeBalances: e.target.checked})}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Include Current Balances</span>
                </label>
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={settings.includeOpeningBalances}
                    onChange={(e) => setSettings({...settings, includeOpeningBalances: e.target.checked})}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Include Opening Balances</span>
                </label>
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={settings.includeChildren}
                    onChange={(e) => setSettings({...settings, includeChildren: e.target.checked})}
                    className="w-4 h-4"
                  />
                  <span className="text-sm">Include Parent-Child Hierarchy</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Detail Level</label>
              <select
                value={settings.detailLevel}
                onChange={(e) => setSettings({...settings, detailLevel: e.target.value})}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">All Levels (Complete Hierarchy)</option>
                <option value="top">Top Level Only</option>
                <option value="leaf">Leaf Accounts Only (No Parents)</option>
              </select>
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100">Cancel</button>
          <button
            onClick={() => onExport(settings)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>
    </div>
  );
}
