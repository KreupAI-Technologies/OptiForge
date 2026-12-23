import { Button } from '@/components/ui/button';
import { PeopleOptions, ProjectOptions } from '@/components/ui/MasterOptions';
import { useState } from 'react';
import { X } from 'lucide-react';

export function AllocateResourceModal({ isOpen, onClose, onAllocate }: any) {
  const [data, setData] = useState({ resource: '', task: '', hours: '' });
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Allocate Resource</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3 space-y-2"><div><label className="block text-sm font-medium mb-1">Resource</label><select value={data.resource} onChange={(e) => setData({...data, resource: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="">Select a person</option><PeopleOptions /></select></div><div><label className="block text-sm font-medium mb-1">Project</label><select value={data.task} onChange={(e) => setData({...data, task: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="">Select a project</option><ProjectOptions /></select></div><div><label className="block text-sm font-medium mb-1">Allocation %</label><input type="number" min={0} max={100} value={data.hours} onChange={(e) => setData({...data, hours: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onAllocate(data)}>Allocate</Button></div></div></div>);
}

export function EditAllocationModal({ isOpen, onClose, onEdit, allocation }: any) {
  const [data, setData] = useState({ hours: allocation?.hours || 0 });
  if (!isOpen || !allocation) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Edit Allocation</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Hours</label><input type="number" value={data.hours} onChange={(e) => setData({...data, hours: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onEdit(data)}>Save</Button></div></div></div>);
}

export function ReassignResourceModal({ isOpen, onClose, onReassign }: any) {
  const [newResource, setNewResource] = useState('');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Reassign Resource</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">New Resource</label><select value={newResource} onChange={(e) => setNewResource(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="">Select a person</option><PeopleOptions /></select></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onReassign({ newResource })}>Reassign</Button></div></div></div>);
}

export function BulkAllocateModal({ isOpen, onClose, onAllocate }: any) {
  const [data, setData] = useState<{ resources: string[]; tasks: string }>({ resources: [], tasks: '' });
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Bulk Allocate</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3 space-y-2"><div><label className="block text-sm font-medium mb-1">People (Ctrl or Cmd for more than one)</label><select multiple size={6} value={data.resources} onChange={(e) => setData({...data, resources: Array.from(e.target.selectedOptions, (o) => o.value)})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><PeopleOptions /></select></div><div><label className="block text-sm font-medium mb-1">Project</label><select value={data.tasks} onChange={(e) => setData({...data, tasks: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="">Select a project</option><ProjectOptions /></select></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onAllocate(data)}>Allocate</Button></div></div></div>);
}

export function ViewWorkloadModal({ isOpen, onClose, resource }: any) {
  if (!isOpen || !resource) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-3xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Workload - {resource.name}</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">Workload details for {resource.name}</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button onClick={onClose}>Close</Button></div></div></div>);
}

export function SetCapacityModal({ isOpen, onClose, onSet }: any) {
  const [capacity, setCapacity] = useState(40);
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Set Capacity</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Hours per Week</label><input type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onSet({ capacity })}>Set</Button></div></div></div>);
}

export function FilterAllocationModal({ isOpen, onClose, onApply }: any) {
  const [filters, setFilters] = useState({ resource: 'all', project: 'all' });
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Filter Allocations</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><div className="grid grid-cols-2 gap-2"><div><label className="block text-sm font-medium mb-1">Resource</label><select value={filters.resource} onChange={(e) => setFilters({...filters, resource: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="all">All</option></select></div><div><label className="block text-sm font-medium mb-1">Project</label><select value={filters.project} onChange={(e) => setFilters({...filters, project: e.target.value})} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="all">All</option></select></div></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onApply(filters)}>Apply</Button></div></div></div>);
}

export function ExportAllocationModal({ isOpen, onClose, onExport }: any) {
  const [format, setFormat] = useState('Excel');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Export Allocation</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Format</label><select value={format} onChange={(e) => setFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option>Excel</option><option>PDF</option><option>CSV</option></select></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onExport({ format })}>Export</Button></div></div></div>);
}

export function DeleteAllocationModal({ isOpen, onClose, onDelete }: any) {
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Delete Allocation</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-700">Are you sure you want to delete this allocation?</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="destructive" onClick={() => onDelete()}>Delete</Button></div></div></div>);
}

export function ViewDetailsModal({ isOpen, onClose, allocation }: any) {
  if (!isOpen || !allocation) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-3xl"><div className="bg-gray-200 px-3 py-2 flex justify-between items-center"><h2 className="text-base font-semibold text-gray-900">Allocation Details</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">Details for allocation</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button variant="outline" onClick={onClose}>Close</Button></div></div></div>);
}
