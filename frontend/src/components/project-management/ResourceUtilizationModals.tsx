import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { X } from 'lucide-react';

export function ViewUtilizationModal({ isOpen, onClose, resource }: any) {
  if (!isOpen || !resource) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Resource Utilization - {resource.name}</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">Utilization data for {resource.name}</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button onClick={onClose}>Close</Button></div></div></div>);
}

export function FilterUtilizationModal({ isOpen, onClose, onApply }: any) {
  const [filters, setFilters] = useState({ dateRange: 'month', department: 'all' });
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Filter Utilization</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><div className="grid grid-cols-2 gap-2"><div><label className="block text-sm font-medium mb-1">Date Range</label><select value={filters.dateRange} onChange={(e) => setFilters({...filters, dateRange: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="week">Week</option><option value="month">Month</option><option value="quarter">Quarter</option></select></div><div><label className="block text-sm font-medium mb-1">Department</label><select value={filters.department} onChange={(e) => setFilters({...filters, department: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="all">All</option></select></div></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onApply(filters)}>Apply</Button></div></div></div>);
}

export function ExportReportModal({ isOpen, onClose, onExport }: any) {
  const [format, setFormat] = useState('PDF');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Export Report</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Format</label><select value={format} onChange={(e) => setFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option>PDF</option><option>Excel</option><option>CSV</option></select></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onExport({ format })}>Export</Button></div></div></div>);
}

export function ComparePeriodsModal({ isOpen, onClose }: any) {
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-3xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Compare Periods</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">Period comparison view</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button onClick={onClose}>Close</Button></div></div></div>);
}

export function SetTargetsModal({ isOpen, onClose, onSet }: any) {
  const [target, setTarget] = useState(80);
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Set Target Utilization</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Target (%)</label><input type="number" value={target} onChange={(e) => setTarget(Number(e.target.value))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onSet({ target })}>Set</Button></div></div></div>);
}

export function ViewTrendsModal({ isOpen, onClose }: any) {
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Utilization Trends</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">Trend analysis view</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button onClick={onClose}>Close</Button></div></div></div>);
}

export function OptimizeSuggestionsModal({ isOpen, onClose }: any) {
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-3xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Optimization Suggestions</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">AI-powered optimization suggestions</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button onClick={onClose}>Close</Button></div></div></div>);
}

export function ViewDetailsModal({ isOpen, onClose, data }: any) {
  if (!isOpen || !data) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full"><div className="bg-gray-600 px-3 py-2 flex justify-between items-center"><h2 className="text-base font-semibold text-white">Utilization Details</h2><button onClick={onClose} className="text-white"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">Detailed utilization information</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button variant="outline" onClick={onClose}>Close</Button></div></div></div>);
}
