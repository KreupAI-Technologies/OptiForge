'use client';

import { Button } from '@/components/ui/button';
import RecordAttachments from '@/components/procurement/RecordAttachments';
import RecordedDetails from './RecordedDetails';
import { useState } from 'react';
import { X, Upload } from 'lucide-react';
import { ProjectOptions } from '@/components/ui/MasterOptions';
import { ListSelect } from '@/components/ui/ListSelect';

export const COMMISSIONING_DOCUMENT_ENTITY = 'commissioning_document';

// 1. Schedule Commissioning Modal (Blue)
export function ScheduleCommissioningModal({ isOpen, onClose, onSchedule }: any) {
  const [formData, setFormData] = useState({ projectId: '', equipmentSystem: '', type: 'Commissioning', scheduledDate: '', duration: '', engineer: '', clientRep: '' });
  const isValid = formData.projectId && formData.equipmentSystem && formData.scheduledDate && formData.engineer;
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-hidden">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3">
            <div><h2 className="text-base font-semibold text-gray-900">Schedule Commissioning Activity</h2><p className="text-gray-600 text-sm">Plan system commissioning and testing</p></div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}><X /></Button>
        </div>
        <div className="p-3 overflow-y-auto max-h-[calc(90vh-180px)] space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Project *</label>
              <select value={formData.projectId} onChange={(e) => setFormData({ ...formData, projectId: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="">Select Project</option><ProjectOptions />
              </select>
            </div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Commissioning Type</label>
              <ListSelect list="projects_commissioning_type" value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
            <div className="col-span-2"><label className="block text-sm font-medium text-gray-700 mb-1">Equipment/System *</label>
              <input type="text" value={formData.equipmentSystem} onChange={(e) => setFormData({ ...formData, equipmentSystem: e.target.value })} placeholder="e.g., Gas Cooking Range System" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Scheduled Date *</label>
              <input type="date" value={formData.scheduledDate} onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Duration (hours)</label>
              <input type="number" value={formData.duration} onChange={(e) => setFormData({ ...formData, duration: e.target.value })} placeholder="4" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Commissioning Engineer *</label>
              <input type="text" value={formData.engineer} onChange={(e) => setFormData({ ...formData, engineer: e.target.value })} placeholder="Engineer name" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Client Representative</label>
              <input type="text" value={formData.clientRep} onChange={(e) => setFormData({ ...formData, clientRep: e.target.value })} placeholder="Client rep name" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => isValid && onSchedule(formData)} disabled={!isValid}>Schedule</Button>
        </div>
      </div>
    </div>
  );
}

// 2. Edit Activity Modal (Green)
export function EditActivityModal({ isOpen, onClose, onEdit, activity }: any) {
  const [formData, setFormData] = useState({ commissioningType: activity?.commissioningType || 'Commissioning', scheduledDate: activity?.scheduledDate || '', duration: activity?.duration || '', engineer: activity?.engineer || '' });
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><div><h2 className="text-base font-semibold text-gray-900">Edit Activity</h2><p className="text-gray-600 text-sm">{activity.activityNumber}</p></div></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Type</label><ListSelect list="projects_commissioning_type" value={formData.commissioningType} onChange={(e) => setFormData({ ...formData, commissioningType: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Scheduled Date</label><input type="date" value={formData.scheduledDate} onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Duration (hours)</label><input type="number" value={formData.duration} onChange={(e) => setFormData({ ...formData, duration: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Engineer</label><input type="text" value={formData.engineer} onChange={(e) => setFormData({ ...formData, engineer: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onEdit(formData)}>Save</Button></div>
      </div>
    </div>
  );
}

// 3. Update Test Parameters Modal (Purple)
export function UpdateTestParametersModal({ isOpen, onClose, onUpdate, activity }: any) {
  const [parameters, setParameters] = useState(activity?.testParameters || []);
  const handleChange = (index: number, field: string, value: string) => {
    const updated = [...parameters];
    updated[index] = { ...updated[index], [field]: value };
    setParameters(updated);
  };
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><div><h2 className="text-base font-semibold text-gray-900">Update Test Parameters</h2><p className="text-gray-600 text-sm">{activity.equipmentSystem}</p></div></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 overflow-y-auto max-h-[calc(90vh-180px)]">
          <div className="space-y-3">
            {parameters.map((param: any, index: number) => (
              <div key={index} className="border rounded-lg p-3 grid grid-cols-12 gap-3">
                <div className="col-span-4"><p className="text-sm font-medium text-gray-900">{param.parameter}</p><p className="text-xs text-gray-600">Spec: {param.specification}</p></div>
                <div className="col-span-4"><label className="block text-xs font-medium text-gray-700 mb-1">Actual Value</label><input type="text" value={param.actualValue} onChange={(e) => handleChange(index, 'actualValue', e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
                <div className="col-span-4"><label className="block text-xs font-medium text-gray-700 mb-1">Result</label><select value={param.result} onChange={(e) => handleChange(index, 'result', e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="Pass">Pass</option><option value="Fail">Fail</option><option value="NA">N/A</option></select></div>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onUpdate({ parameters })}>Save</Button></div>
      </div>
    </div>
  );
}

// 4. Update Checklist Modal (Orange)
export function UpdateChecklistModal({ isOpen, onClose, onUpdate, activity }: any) {
  const [checklist, setChecklist] = useState(activity?.checklistItems || []);
  const handleChange = (index: number, status: string) => {
    const updated = [...checklist];
    updated[index] = { ...updated[index], status };
    setChecklist(updated);
  };
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-hidden">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><div><h2 className="text-base font-semibold text-gray-900">Update Checklist</h2><p className="text-gray-600 text-sm">{activity.activityNumber}</p></div></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 overflow-y-auto max-h-[calc(90vh-180px)] space-y-3">
          {checklist.map((item: any, index: number) => (
            <div key={index} className="border rounded-lg p-3 flex items-center justify-between">
              <p className="text-sm text-gray-900">{item.item}</p>
              <select value={item.status} onChange={(e) => handleChange(index, e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
                <option value="Complete">Complete</option><option value="Incomplete">Incomplete</option><option value="NA">N/A</option>
              </select>
            </div>
          ))}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onUpdate({ checklist })}>Save</Button></div>
      </div>
    </div>
  );
}

// 5. Add Observations Modal (Teal)
export function AddObservationsModal({ isOpen, onClose, onAdd, activity }: any) {
  const [observations, setObservations] = useState(activity?.observations || '');
  const [recommendations, setRecommendations] = useState(activity?.recommendations || '');
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><div><h2 className="text-base font-semibold text-gray-900">Add Observations</h2><p className="text-gray-600 text-sm">Document findings and recommendations</p></div></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Observations</label><textarea value={observations} onChange={(e) => setObservations(e.target.value)} placeholder="Record your observations during commissioning..." rows={5} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Recommendations</label><textarea value={recommendations} onChange={(e) => setRecommendations(e.target.value)} placeholder="Recommendations for operation and maintenance..." rows={4} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" /></div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onAdd({ observations, recommendations })}>Save</Button></div>
      </div>
    </div>
  );
}

// 6-15: Remaining modals in compact format
export function UploadDocumentsModal({ isOpen, onClose, onUpload, activity }: any) {
  const [files, setFiles] = useState<File[]>([]);
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Upload Documents</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div className="border-2 border-dashed rounded-lg p-3 text-center"><Upload className="h-4 w-4 text-gray-600 mb-3" /><p className="text-sm text-gray-600">Test reports, certificates, photos</p><input type="file" multiple aria-label="Files" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="mt-3 text-sm" /></div>
          {files.length > 0 && <div className="space-y-2">{files.map((f, i) => <div key={i} className="bg-gray-50 p-3 rounded-lg text-sm">{f.name}</div>)}</div>}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!files.length} onClick={() => onUpload(files)}>Upload</Button></div>
      </div>
    </div>
  );
}

export function UpdateStatusModal({ isOpen, onClose, onUpdate, activity }: any) {
  const [status, setStatus] = useState(activity?.status || 'Scheduled');
  const [progress, setProgress] = useState(activity?.progress || 0);
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Update Status</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Status</label><select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="Scheduled">Scheduled</option><option value="In Progress">In Progress</option><option value="Completed">Completed</option><option value="Failed">Failed</option><option value="Rescheduled">Rescheduled</option></select></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Progress: {progress}%</label><input type="range" min="0" max="100" value={progress} onChange={(e) => setProgress(parseInt(e.target.value))} className="w-full" /></div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onUpdate({ status, progress })}>Update</Button></div>
      </div>
    </div>
  );
}

export function IssueCertificateModal({ isOpen, onClose, onIssue, activity }: any) {
  const [certData, setCertData] = useState({ certificateNumber: '', issuedBy: '', issueDate: new Date().toISOString().split('T')[0] });
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><div><h2 className="text-base font-semibold text-gray-900">Issue Commissioning Certificate</h2><p className="text-gray-600 text-sm">{activity.equipmentSystem}</p></div></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div className="bg-emerald-50 p-3 rounded-lg"><p className="text-sm font-medium">System: {activity.equipmentSystem}</p><p className="text-sm text-gray-600">Checks passed: {activity.passedChecks}/{activity.totalChecks}</p></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Certificate Number *</label><input type="text" value={certData.certificateNumber} onChange={(e) => setCertData({ ...certData, certificateNumber: e.target.value })} placeholder="CERT-2025-XXX" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Issued By *</label><input type="text" value={certData.issuedBy} onChange={(e) => setCertData({ ...certData, issuedBy: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Issue Date</label><input type="date" value={certData.issueDate} onChange={(e) => setCertData({ ...certData, issueDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onIssue(certData)} disabled={!certData.certificateNumber || !certData.issuedBy}>Issue Certificate</Button></div>
      </div>
    </div>
  );
}

export function AssignEngineerModal({ isOpen, onClose, onAssign, activity }: any) {
  const [engineer, setEngineer] = useState({ name: '', id: '' });
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Assign Engineer</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Engineer Name</label><input type="text" value={engineer.name} onChange={(e) => setEngineer({ ...engineer, name: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Engineer ID</label><input type="text" value={engineer.id} onChange={(e) => setEngineer({ ...engineer, id: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!engineer.name.trim()} onClick={() => onAssign(engineer)}>Assign</Button></div>
      </div>
    </div>
  );
}

export function AddTestParameterModal({ isOpen, onClose, onAdd, activity }: any) {
  const [param, setParam] = useState({ parameter: '', specification: '', actualValue: '', result: 'Pass' });
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Add Test Parameter</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Parameter Name</label><input type="text" value={param.parameter} onChange={(e) => setParam({ ...param, parameter: e.target.value })} placeholder="e.g., Gas Pressure" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Specification</label><input type="text" value={param.specification} onChange={(e) => setParam({ ...param, specification: e.target.value })} placeholder="e.g., 17-20 mbar" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Actual Value</label><input type="text" value={param.actualValue} onChange={(e) => setParam({ ...param, actualValue: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Result</label><select value={param.result} onChange={(e) => setParam({ ...param, result: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="Pass">Pass</option><option value="Fail">Fail</option><option value="NA">N/A</option></select></div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!param.parameter.trim()} onClick={() => onAdd(param)}>Add</Button></div>
      </div>
    </div>
  );
}

export function GenerateReportModal({ isOpen, onClose, onGenerate, activity }: any) {
  const [options, setOptions] = useState({ includeTests: true, includeChecklist: true, includeObservations: true });
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Generate Report</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-3">
          <div className="flex items-center space-x-2"><input type="checkbox" checked={options.includeTests} onChange={(e) => setOptions({ ...options, includeTests: e.target.checked })} className="h-4 w-4" /><label className="text-sm">Include Test Parameters</label></div>
          <div className="flex items-center space-x-2"><input type="checkbox" checked={options.includeChecklist} onChange={(e) => setOptions({ ...options, includeChecklist: e.target.checked })} className="h-4 w-4" /><label className="text-sm">Include Checklist</label></div>
          <div className="flex items-center space-x-2"><input type="checkbox" checked={options.includeObservations} onChange={(e) => setOptions({ ...options, includeObservations: e.target.checked })} className="h-4 w-4" /><label className="text-sm">Include Observations</label></div>
          <p className="text-xs text-gray-500">The report is downloaded as a spreadsheet file (CSV).</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onGenerate(options)}>Generate</Button></div>
      </div>
    </div>
  );
}

export function ExportDataModal({ isOpen, onClose, onExport }: any) {
  const [format, setFormat] = useState('excel');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Export Data</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3"><select value={format} onChange={(e) => setFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="excel">Excel (.xlsx)</option><option value="csv">CSV (.csv)</option><option value="pdf">PDF Report</option></select></div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onExport({ format })}>Export</Button></div>
      </div>
    </div>
  );
}

export function RescheduleModal({ isOpen, onClose, onReschedule, activity }: any) {
  const [newDate, setNewDate] = useState('');
  const [reason, setReason] = useState('');
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Reschedule Activity</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div className="bg-rose-50 p-3 rounded-lg"><p className="text-sm">Current: {activity.scheduledDate}</p></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">New Date</label><input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Reason</label><textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" /></div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="destructive" disabled={!newDate} onClick={() => onReschedule({ newDate, reason })}>Reschedule</Button></div>
      </div>
    </div>
  );
}

export function AddDependenciesModal({ isOpen, onClose, onAdd, activity }: any) {
  const [dependency, setDependency] = useState('');
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="bg-gray-200 px-3 py-2 flex justify-between items-center">
          <h2 className="text-base font-semibold text-gray-900">Add Dependencies</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div><label className="block text-sm font-medium text-gray-700 mb-1">Dependency Activity</label><input type="text" value={dependency} onChange={(e) => setDependency(e.target.value)} placeholder="COM-2025-XXX" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div>
          {activity.dependencies && (activity.dependencies ?? []).length > 0 && (<div><p className="text-sm font-medium text-gray-700 mb-2">Current Dependencies:</p>{(activity.dependencies ?? []).map((d: string, i: number) => <div key={i} className="bg-gray-50 p-2 rounded text-sm">{d}</div>)}</div>)}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="outline" disabled={!dependency.trim()} onClick={() => onAdd({ dependency })}>Add</Button></div>
      </div>
    </div>
  );
}

export function ViewFullDetailsModal({ isOpen, onClose, activity }: any) {
  if (!isOpen || !activity) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden">
        <div className="bg-gray-200 px-3 py-2 flex justify-between items-center">
          <h2 className="text-base font-semibold text-gray-900">{activity.activityNumber} - {activity.equipmentSystem}</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 overflow-y-auto max-h-[calc(90vh-120px)] space-y-2">
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded px-3 py-2 bg-white border border-gray-200"><p className="text-xs text-gray-600">Passed</p><p className="text-xl font-semibold text-gray-900">{activity.passedChecks}</p></div>
            <div className="rounded px-3 py-2 bg-white border border-gray-200"><p className="text-xs text-gray-600">Failed</p><p className="text-xl font-semibold text-gray-900">{activity.failedChecks}</p></div>
            <div className="rounded px-3 py-2 bg-white border border-gray-200"><p className="text-xs text-gray-600">Progress</p><p className="text-xl font-semibold text-gray-900">{activity.progress}%</p></div>
            <div className="rounded px-3 py-2 bg-white border border-gray-200"><p className="text-xs text-gray-600">Duration</p><p className="text-xl font-semibold text-gray-900">{activity.duration}h</p></div>
          </div>
          <div><h3 className="font-semibold mb-2">Test Parameters</h3>{activity.testParameters?.map((p: any, i: number) => <div key={i} className="border-b py-2"><p className="text-sm font-medium">{p.parameter}: {p.actualValue || 'not measured'}</p><p className="text-xs text-gray-600">Result: <span className={p.result === 'Pass' ? 'text-green-600' : p.result === 'Fail' ? 'text-red-600' : ''}>{p.result}</span></p></div>)}</div>
          {activity.observations && <div className="bg-gray-50 p-3 rounded"><h3 className="font-semibold mb-2">Observations</h3><p className="text-sm text-gray-700">{activity.observations}</p></div>}
          {activity.certificateIssued && <div className="bg-emerald-50 p-3 rounded border border-emerald-200"><p className="text-sm font-semibold text-emerald-900">✓ Certificate Issued: {activity.certificateNumber}</p></div>}
          <RecordedDetails title="More details" row={activity} labels={{ recommendations: 'Recommendations', certificateIssuedBy: 'Certificate issued by', certificateIssueDate: 'Certificate date', rescheduleReason: 'Reason for the new date', engineerId: 'Engineer ID', dependencies: 'Comes after' }} />
          <div><h3 className="font-semibold mb-2">Documents</h3><RecordAttachments entityType={COMMISSIONING_DOCUMENT_ENTITY} entityId={activity.id} readOnly /></div>
        </div>
        <div className="bg-gray-50 px-3 py-2 border-t flex justify-end"><Button variant="outline" onClick={onClose}>Close</Button></div>
      </div>
    </div>
  );
}
