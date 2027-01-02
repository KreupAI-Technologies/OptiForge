'use client';

import { Button } from '@/components/ui/button';
import RecordedDetails from './RecordedDetails';
import { useState } from 'react';
import { X, Upload } from 'lucide-react';
import { currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

// ==================== 1. Add Consumption Modal ====================
interface AddConsumptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (data: any) => void;
}

export function AddConsumptionModal({ isOpen, onClose, onAdd }: AddConsumptionModalProps) {
  const [formData, setFormData] = useState({
    date: '',
    projectId: '',
    workPackage: '',
    materialCode: '',
    materialName: '',
    category: listStart('projects_material_consumption_category'),
    unit: listStart('units'),
    plannedQty: '',
    consumedQty: '',
    unitCost: '',
    source: listStart('projects_material_consumption_source'),
    issuedBy: '',
    receivedBy: '',
    warehouseLocation: '',
    remarks: '',
  });

  if (!isOpen) return null;

  const isValid = formData.date && formData.projectId && formData.materialCode && formData.materialName && formData.plannedQty && formData.consumedQty;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Add Material Consumption</h2>
              <p className="text-gray-600 text-sm">Record material usage for project</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date *</label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Project *</label>
              <input
                type="text"
                value={formData.projectId}
                onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
                placeholder="e.g., PRJ-2025-001"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Work Package</label>
              <input
                type="text"
                value={formData.workPackage}
                onChange={(e) => setFormData({ ...formData, workPackage: e.target.value })}
                placeholder="e.g., WP-001 - Equipment Installation"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Material Code *</label>
              <input
                type="text"
                value={formData.materialCode}
                onChange={(e) => setFormData({ ...formData, materialCode: e.target.value })}
                placeholder="e.g., MAT-CK-001"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Material Name *</label>
              <input
                type="text"
                value={formData.materialName}
                onChange={(e) => setFormData({ ...formData, materialName: e.target.value })}
                placeholder="e.g., Stainless Steel Sheet 304 Grade"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
              <ListSelect list="projects_material_consumption_category"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Unit</label>
              <ListSelect list="units"
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Planned Quantity *</label>
              <input
                type="number"
                value={formData.plannedQty}
                onChange={(e) => setFormData({ ...formData, plannedQty: e.target.value })}
                placeholder="e.g., 500"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Consumed Quantity *</label>
              <input
                type="number"
                value={formData.consumedQty}
                onChange={(e) => setFormData({ ...formData, consumedQty: e.target.value })}
                placeholder="e.g., 520"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Unit Cost ({currencySign()})</label>
              <input
                type="number"
                value={formData.unitCost}
                onChange={(e) => setFormData({ ...formData, unitCost: e.target.value })}
                placeholder="e.g., 450"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Source</label>
              <ListSelect list="projects_material_consumption_source"
                value={formData.source}
                onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Issued By</label>
              <input
                type="text"
                value={formData.issuedBy}
                onChange={(e) => setFormData({ ...formData, issuedBy: e.target.value })}
                placeholder="Store keeper name"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Received By</label>
              <input
                type="text"
                value={formData.receivedBy}
                onChange={(e) => setFormData({ ...formData, receivedBy: e.target.value })}
                placeholder="Site engineer name"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Warehouse Location</label>
              <input
                type="text"
                value={formData.warehouseLocation}
                onChange={(e) => setFormData({ ...formData, warehouseLocation: e.target.value })}
                placeholder="e.g., WH-MUM-01"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Remarks</label>
              <textarea
                rows={3}
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                placeholder="Any additional notes..."
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (isValid) {
                onAdd(formData);
              }
            }}
            disabled={!isValid}
          >
            Save Consumption Record
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 2. Edit Consumption Modal ====================
interface EditConsumptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  consumption: any;
}

const CONSUMPTION_FIELDS: { key: string; label: string; type?: string }[] = [
  { key: 'date', label: 'Date', type: 'date' },
  { key: 'workPackage', label: 'Work package' },
  { key: 'plannedQty', label: 'Planned quantity', type: 'number' },
  { key: 'consumedQty', label: 'Consumed quantity', type: 'number' },
  { key: 'unitCost', label: 'Unit cost', type: 'number' },
  { key: 'warehouseLocation', label: 'Location' },
  { key: 'issuedBy', label: 'Issued by' },
  { key: 'receivedBy', label: 'Received by' },
  { key: 'remarks', label: 'Remarks' },
];

export function EditConsumptionModal({ isOpen, onClose, onSave, consumption }: EditConsumptionModalProps) {
  const [form, setForm] = useState(() =>
    Object.fromEntries(CONSUMPTION_FIELDS.map((f) => [f.key, String(consumption?.[f.key] ?? '')])),
  );

  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Edit Consumption</h2>
              <p className="text-gray-600 text-sm">{consumption.materialName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {CONSUMPTION_FIELDS.map((f) => (
              <label key={f.key} className="block text-sm font-medium text-gray-700">
                <span className="mb-1 block">{f.label}</span>
                <input
                  type={f.type ?? 'text'}
                  min={f.type === 'number' ? 0 : undefined}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() =>
              onSave(Object.fromEntries(CONSUMPTION_FIELDS.map((f) => [f.key, f.type === 'number' ? Number(form[f.key]) || 0 : form[f.key]])))
            }
          >
            Save Changes
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 3. View Details Modal ====================
interface ViewDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  consumption: any;
}

export function ViewDetailsModal({ isOpen, onClose, consumption }: ViewDetailsModalProps) {
  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Consumption Details</h2>
              <p className="text-gray-600 text-sm">{consumption.materialCode}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{consumption.materialName}</h3>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Project</p>
                  <p className="text-sm font-medium text-gray-900">{consumption.projectName}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Work Package</p>
                  <p className="text-sm font-medium text-gray-900">{consumption.workPackage}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">{consumption.plannedQty}</p>
                <p className="text-xs text-gray-600">Planned {consumption.unit}</p>
              </div>
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">{consumption.consumedQty}</p>
                <p className="text-xs text-gray-600">Consumed {consumption.unit}</p>
              </div>
              <div className={`rounded-lg p-3 text-center ${consumption.variance < 0 ? 'bg-red-50' : 'bg-green-50'}`}>
                <p className={`text-xl font-semibold ${consumption.variance < 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {consumption.variance > 0 ? '+' : ''}{consumption.variance}
                </p>
                <p className="text-xs text-gray-600">Variance {consumption.unit}</p>
              </div>
              <div className="bg-purple-50 rounded-lg p-3 text-center">
                <p className="text-base font-semibold text-purple-600">{currencySign()}{(consumption.totalCost ?? 0).toLocaleString('en-IN')}</p>
                <p className="text-xs text-gray-600">Total Cost</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">Source & Location</h4>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm text-gray-900">Source: {consumption.source}</p>
                  <p className="text-sm text-gray-600 mt-1">Location: {consumption.warehouseLocation}</p>
                </div>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">Personnel</h4>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm text-gray-900">Issued: {consumption.issuedBy}</p>
                  <p className="text-sm text-gray-600 mt-1">Received: {consumption.receivedBy}</p>
                </div>
              </div>
            </div>

            {consumption.remarks && (
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">Remarks</h4>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm text-gray-700">{consumption.remarks}</p>
                </div>
              </div>
            )}
            <RecordedDetails
              title="Approval and changes"
              row={consumption}
              labels={{
                approval: 'Approval',
                approvalNotes: 'Approval notes',
                rejectionReason: 'Reason for rejecting',
                returnedQty: 'Returned to store',
                returnReason: 'Reason for the return',
                adjustmentReason: 'Reason for the corrected quantity',
                comments: 'Comments',
              }}
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 4. Variance Analysis Modal ====================
interface VarianceAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  consumption: any;
}

export function VarianceAnalysisModal({ isOpen, onClose, consumption }: VarianceAnalysisModalProps) {
  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Variance Analysis</h2>
              <p className="text-gray-600 text-sm">{consumption.materialName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <div className="space-y-2">
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-xl font-semibold text-gray-900">{consumption.plannedQty} {consumption.unit}</p>
                  <p className="text-xs text-gray-600">Planned</p>
                </div>
                <div>
                  <p className="text-xl font-semibold text-green-600">{consumption.consumedQty} {consumption.unit}</p>
                  <p className="text-xs text-gray-600">Consumed</p>
                </div>
                <div>
                  <p className={`text-xl font-semibold ${consumption.variance < 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {consumption.variance > 0 ? '+' : ''}{consumption.variance} {consumption.unit}
                  </p>
                  <p className="text-xs text-gray-600">Variance</p>
                </div>
              </div>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <p className="text-sm font-medium text-yellow-800">
                Variance: {consumption.variancePercent > 0 ? '+' : ''}{Number(consumption.variancePercent ?? 0).toFixed(2)}%
              </p>
              <p className="text-sm text-yellow-700 mt-1">
                {consumption.variance < 0 ? 'Material overused beyond planned quantity' : 'Material usage within planned limits'}
              </p>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Analysis</h4>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-sm text-gray-700">{consumption.remarks || 'No additional analysis provided'}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 5. Approve Consumption Modal ====================
interface ApproveConsumptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApprove: (data: any) => void;
  consumption: any;
}

export function ApproveConsumptionModal({ isOpen, onClose, onApprove, consumption }: ApproveConsumptionModalProps) {
  const [approvalNotes, setApprovalNotes] = useState('');

  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Approve Consumption</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Approve consumption record for {consumption.materialName}</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Approval Notes</label>
            <textarea
              rows={3}
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              placeholder="Add approval notes (optional)..."
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onApprove({ approvalNotes })}
          >
            Approve
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 6. Reject/Flag Consumption Modal ====================
interface RejectConsumptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReject: (data: any) => void;
  consumption: any;
}

export function RejectConsumptionModal({ isOpen, onClose, onReject, consumption }: RejectConsumptionModalProps) {
  const [reason, setReason] = useState('');

  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Reject/Flag Consumption</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Flag consumption record for {consumption.materialName}</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Reason for Rejection *</label>
            <textarea
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the reason for rejection..."
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => onReject({ reason })}
            disabled={!reason}
          >
            Reject
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 7. Bulk Upload Modal ====================
interface BulkUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (data: any) => void;
}

export function BulkUploadModal({ isOpen, onClose, onUpload }: BulkUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Bulk Upload</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Upload multiple consumption records from a CSV file</p>
          <p className="text-xs text-gray-500 mb-2">
            First row must be a header of field names (e.g. projectName, materialCode, materialName, unit, plannedQty, consumedQty, unitCost, totalCost, status).
          </p>
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center">
            <Upload className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-sm text-gray-600 mb-2">Drop your CSV file here or click to browse</p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
            />
          </div>
          {file && <p className="text-sm text-gray-600 mt-2">Selected: {file.name}</p>}
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onUpload({ file })}
            disabled={!file}
          >
            Upload
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 8. Export Report Modal ====================
interface ExportReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (data: any) => void;
}

export function ExportReportModal({ isOpen, onClose, onExport }: ExportReportModalProps) {
  const [format, setFormat] = useState('Excel');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Export Report</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Export material consumption data</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Export Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option>Excel</option>
              <option>PDF</option>
              <option>CSV</option>
            </select>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onExport({ format })}
          >
            Export
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 9. Material Return Modal ====================
interface MaterialReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReturn: (data: any) => void;
  consumption: any;
}

export function MaterialReturnModal({ isOpen, onClose, onReturn, consumption }: MaterialReturnModalProps) {
  const [returnQty, setReturnQty] = useState('');
  const [reason, setReason] = useState('');

  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Material Return</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          <p className="text-gray-600">Return unused material for {consumption.materialName}</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Return Quantity</label>
            <input
              type="number"
              value={returnQty}
              onChange={(e) => setReturnQty(e.target.value)}
              placeholder={`Max: ${consumption.consumedQty} ${consumption.unit}`}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Reason</label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for return..."
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onReturn({ returnQty, reason })}
            disabled={!returnQty}
          >
            Process Return
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 10. Adjust Quantity Modal ====================
interface AdjustQuantityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdjust: (data: any) => void;
  consumption: any;
}

export function AdjustQuantityModal({ isOpen, onClose, onAdjust, consumption }: AdjustQuantityModalProps) {
  const [newQty, setNewQty] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');

  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Adjust Quantity</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          <p className="text-gray-600">Adjust consumed quantity for {consumption.materialName}</p>
          <div className="bg-gray-50 rounded-lg p-3">
            <p className="text-sm text-gray-600">Current: {consumption.consumedQty} {consumption.unit}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">New Quantity</label>
            <input
              type="number"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              placeholder="Enter new quantity"
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Adjustment Reason</label>
            <textarea
              rows={3}
              value={adjustmentReason}
              onChange={(e) => setAdjustmentReason(e.target.value)}
              placeholder="Explain the adjustment..."
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onAdjust({ newQty, adjustmentReason })}
            disabled={!newQty || !adjustmentReason}
          >
            Adjust
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 11. Add Comments/Notes Modal ====================
interface AddCommentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (data: any) => void;
  consumption: any;
}

export function AddCommentsModal({ isOpen, onClose, onAdd, consumption }: AddCommentsModalProps) {
  const [comment, setComment] = useState('');

  if (!isOpen || !consumption) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Add Comment</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Add comment for {consumption.materialName}</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Comment</label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add your comment..."
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onAdd({ comment })}
            disabled={!comment}
          >
            Add Comment
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 12. Generate Variance Report Modal ====================
interface GenerateVarianceReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (data: any) => void;
}

export function GenerateVarianceReportModal({ isOpen, onClose, onGenerate }: GenerateVarianceReportModalProps) {
  const [reportType, setReportType] = useState('Summary');
  const [dateRange, setDateRange] = useState('This Month');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Generate Variance Report</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option>Summary</option>
              <option>Detailed Analysis</option>
              <option>By Project</option>
              <option>By Material</option>
              <option>By Category</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Date Range</label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option>This Month</option>
              <option>Last Month</option>
              <option>Last 3 Months</option>
              <option>Last 6 Months</option>
              <option>This Year</option>
            </select>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onGenerate({ reportType, dateRange })}
          >
            Generate Report
          </Button>
        </div>
      </div>
    </div>
  );
}
