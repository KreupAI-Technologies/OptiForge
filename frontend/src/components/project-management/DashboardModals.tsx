import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { X } from 'lucide-react';
import { currencySign } from '@/lib/currency';

export interface DashboardFilters {
  status: string;
  /** Only projects due on or before this day; empty for all. */
  dueBy: string;
}

// 2. Quick Actions Modal (Green)
export function QuickActionsModal({ isOpen, onClose, onAction }: any) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Quick Actions</h2>
          <button onClick={onClose} className="text-gray-900 hover:text-gray-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <button onClick={() => onAction('/project-management/tasks')} className="w-full px-4 py-3 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 text-left font-medium">Create Task</button>
          <button onClick={() => onAction('/project-management/milestone-timeline')} className="w-full px-4 py-3 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 text-left font-medium">Add Milestone</button>
          <button onClick={() => onAction('/project-management/issues')} className="w-full px-4 py-3 bg-red-50 text-red-700 rounded-lg hover:bg-red-100 text-left font-medium">Log Issue</button>
          <button onClick={() => onAction('/project-management/documents')} className="w-full px-4 py-3 bg-orange-50 text-orange-700 rounded-lg hover:bg-orange-100 text-left font-medium">Upload Document</button>
          <button onClick={() => onAction('/project-management/resources')} className="w-full px-4 py-3 bg-teal-50 text-teal-700 rounded-lg hover:bg-teal-100 text-left font-medium">Add Resource</button>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

// 3. Filter Dashboard Modal (Purple)
export function FilterDashboardModal({ isOpen, onClose, onApply }: any) {
  const [filters, setFilters] = useState<DashboardFilters>({ status: 'all', dueBy: '' });
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Filter Dashboard</h2>
          <button onClick={onClose} className="text-gray-900 hover:text-gray-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <div className="grid grid-cols-2 gap-2">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Status</label><select value={filters.status} onChange={(e) => setFilters({...filters, status: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="all">All Status</option>{['On Track', 'At Risk', 'Delayed', 'Not Started', 'Completed'].map((s) => <option key={s}>{s}</option>)}</select></div>
            <div><label htmlFor="dash-due" className="block text-sm font-medium text-gray-700 mb-1">Due until</label><input id="dash-due" type="date" value={filters.dueBy} onChange={(e) => setFilters({ ...filters, dueBy: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onApply(filters)}>Apply Filters</Button>
        </div>
      </div>
    </div>
  );
}

// 5. Export Dashboard Modal (Teal)
export function ExportDashboardModal({ isOpen, onClose, onExport }: any) {
  const [settings, setSettings] = useState({ format: 'PDF', includeCharts: true, includeData: true, dateRange: 'current' });
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Export Dashboard</h2>
          <button onClick={onClose} className="text-gray-900 hover:text-gray-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Export Format</label><select value={settings.format} onChange={(e) => setSettings({...settings, format: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option>PDF</option><option>Excel</option><option>PowerPoint</option></select></div>
          <div><label className="flex items-center"><input type="checkbox" checked={settings.includeCharts} onChange={(e) => setSettings({...settings, includeCharts: e.target.checked})} className="mr-2" /><span className="text-sm">Include Charts</span></label></div>
          <div><label className="flex items-center"><input type="checkbox" checked={settings.includeData} onChange={(e) => setSettings({...settings, includeData: e.target.checked})} className="mr-2" /><span className="text-sm">Include Raw Data</span></label></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Date Range</label><select value={settings.dateRange} onChange={(e) => setSettings({...settings, dateRange: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="current">Current View</option><option value="week">Last 7 Days</option><option value="month">Last 30 Days</option><option value="quarter">Last Quarter</option></select></div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onExport(settings)}>Export</Button>
        </div>
      </div>
    </div>
  );
}

// 6. View Alerts Modal (Red)
export function ViewAlertsModal({ isOpen, onClose, projects = [] }: any) {
  const today = new Date().toISOString().slice(0, 10);
  const alerts = projects.flatMap((p: any) => {
    const found: Array<{ id: string; type: string; message: string }> = [];
    if (p.budget > 0 && p.spent > p.budget)
      found.push({ id: `${p.id}-budget`, type: 'warning', message: `${p.name} is ${Math.round((p.spent / p.budget - 1) * 100)}% over budget` });
    if (p.dueDate && p.status !== 'Completed' && String(p.dueDate).slice(0, 10) < today)
      found.push({ id: `${p.id}-due`, type: 'danger', message: `${p.name} was due on ${String(p.dueDate).slice(0, 10)}` });
    return found;
  });
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Alerts & Notifications</h2>
          <button onClick={onClose} className="text-gray-900 hover:text-gray-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 max-h-96 overflow-y-auto">
          <div className="space-y-2">
            {alerts.length === 0 && <p className="text-sm text-gray-500">No project is over budget or past its due date.</p>}
            {alerts.map((alert: any) => (
              <div key={alert.id} className={`p-3 rounded-lg border ${alert.type === 'warning' ? 'bg-yellow-50 border-yellow-200' : alert.type === 'danger' ? 'bg-red-50 border-red-200' : 'bg-blue-50 border-blue-200'}`}>
                <p className="font-medium text-gray-900">{alert.message}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="destructive" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

// 7. Refresh Dashboard Modal (Indigo)
export function RefreshDashboardModal({ isOpen, onClose, onRefresh }: any) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Refresh Dashboard</h2>
          <button onClick={onClose} className="text-gray-900 hover:text-gray-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <p className="text-sm text-gray-600">Do you want to refresh all dashboard data? This will fetch the latest information from all data sources.</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onRefresh()}>Refresh Now</Button>
        </div>
      </div>
    </div>
  );
}

// 8. View Details Modal (Slate)
export function ViewDetailsModal({ isOpen, onClose, project }: any) {
  if (!isOpen || !project) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden">
        <div className="bg-gray-200 px-3 py-2 flex justify-between items-center">
          <div><h2 className="text-base font-semibold text-gray-900">{project.name || 'Project Details'}</h2><p className="text-sm text-slate-200">{project.code}</p></div>
          <button onClick={onClose} className="text-gray-900 hover:text-gray-700"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 overflow-y-auto max-h-[calc(90vh-180px)]">
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-blue-50 p-3 rounded-lg"><p className="text-sm text-blue-600 font-medium">Customer</p><p className="text-base font-semibold text-gray-900">{project.customer || 'N/A'}</p></div>
            <div className="bg-green-50 p-3 rounded-lg"><p className="text-sm text-green-600 font-medium">Status</p><p className="text-base font-semibold text-gray-900">{project.status || 'Active'}</p></div>
            <div className="bg-purple-50 p-3 rounded-lg"><p className="text-sm text-purple-600 font-medium">Budget</p><p className="text-base font-semibold text-gray-900">{project.budget || `${currencySign()}0`}</p></div>
            <div className="bg-orange-50 p-3 rounded-lg"><p className="text-sm text-orange-600 font-medium">Progress</p><p className="text-base font-semibold text-gray-900">{project.progress || '0'}%</p></div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}
