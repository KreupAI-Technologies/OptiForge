import { Button } from '@/components/ui/button';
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
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Export Chart of Accounts</h2>
          <button onClick={onClose} className="text-gray-900 hover:text-gray-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <div className="space-y-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Export Format</label>
              <select
                value={settings.format}
                onChange={(e) => setSettings({...settings, format: e.target.value})}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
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
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Levels (Complete Hierarchy)</option>
                <option value="top">Top Level Only</option>
                <option value="leaf">Leaf Accounts Only (No Parents)</option>
              </select>
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => onExport(settings)}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>
    </div>
  );
}
