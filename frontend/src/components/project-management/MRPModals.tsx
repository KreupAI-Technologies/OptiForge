'use client';

import { Button } from '@/components/ui/button';
import RecordedDetails from './RecordedDetails';
import { useState } from 'react';
import { X, Upload } from 'lucide-react';
import { companyCurrency, currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

// ==================== 1. Add Material Modal ====================
interface AddMaterialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (data: any) => void;
}

export function AddMaterialModal({ isOpen, onClose, onAdd }: AddMaterialModalProps) {
  const [formData, setFormData] = useState({
    itemCode: '',
    itemName: '',
    category: listStart('projects_mrp_category'),
    requiredQuantity: '',
    unit: listStart('units'),
    requiredDate: '',
    supplier: '',
    unitCost: '',
    projectPhase: '',
  });

  if (!isOpen) return null;

  const isValid = formData.itemCode && formData.itemName && formData.requiredQuantity && formData.requiredDate;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Add Material Requirement</h2>
              <p className="text-gray-600 text-sm">Add new material to MRP</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Item Code *</label>
                <input
                  type="text"
                  value={formData.itemCode}
                  onChange={(e) => setFormData({ ...formData, itemCode: e.target.value })}
                  placeholder="e.g., STOVE-COM-001"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Category *</label>
                <ListSelect list="projects_mrp_category"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Item Name *</label>
              <input
                type="text"
                value={formData.itemName}
                onChange={(e) => setFormData({ ...formData, itemName: e.target.value })}
                placeholder="e.g., Commercial Gas Range - 6 Burner"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Required Qty *</label>
                <input
                  type="number"
                  value={formData.requiredQuantity}
                  onChange={(e) => setFormData({ ...formData, requiredQuantity: e.target.value })}
                  placeholder="0"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Unit</label>
                <ListSelect list="units"
                  value={formData.unit}
                  onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Unit Cost</label>
                <input
                  type="number"
                  value={formData.unitCost}
                  onChange={(e) => setFormData({ ...formData, unitCost: e.target.value })}
                  placeholder={`${currencySign()}0`}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Required Date *</label>
                <input
                  type="date"
                  value={formData.requiredDate}
                  onChange={(e) => setFormData({ ...formData, requiredDate: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Project Phase</label>
                <input
                  type="text"
                  value={formData.projectPhase}
                  onChange={(e) => setFormData({ ...formData, projectPhase: e.target.value })}
                  placeholder="e.g., Equipment Installation"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Supplier</label>
              <input
                type="text"
                value={formData.supplier}
                onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                placeholder="Supplier name"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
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
            Add Material
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 2. Edit Material Modal ====================
interface EditMaterialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  material: any;
}

const MATERIAL_FIELDS: { key: string; label: string; type?: string }[] = [
  { key: 'itemCode', label: 'Item code' },
  { key: 'itemName', label: 'Item name' },
  { key: 'requiredQuantity', label: 'Required quantity', type: 'number' },
  { key: 'unit', label: 'Unit' },
  { key: 'requiredDate', label: 'Required by', type: 'date' },
  { key: 'supplier', label: 'Supplier' },
  { key: 'unitCost', label: 'Unit cost', type: 'number' },
  { key: 'leadTime', label: 'Lead time (days)', type: 'number' },
  { key: 'projectPhase', label: 'Project phase' },
];

export function EditMaterialModal({ isOpen, onClose, onSave, material }: EditMaterialModalProps) {
  const [form, setForm] = useState(() =>
    Object.fromEntries(MATERIAL_FIELDS.map((f) => [f.key, String(material?.[f.key] ?? '')])),
  );

  if (!isOpen || !material) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Edit Material</h2>
              <p className="text-gray-600 text-sm">{material.itemName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {MATERIAL_FIELDS.map((f) => (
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
              onSave({
                ...Object.fromEntries(MATERIAL_FIELDS.map((f) => [f.key, f.type === 'number' ? Number(form[f.key]) || 0 : form[f.key]])),
                totalCost: (Number(form.requiredQuantity) || 0) * (Number(form.unitCost) || 0),
              })
            }
          >
            Save Changes
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 3. View Material Details Modal ====================
interface ViewMaterialDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: any;
}

export function ViewMaterialDetailsModal({ isOpen, onClose, material }: ViewMaterialDetailsModalProps) {
  if (!isOpen || !material) return null;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), minimumFractionDigits: 0 }).format(amount);
  };

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Material Details</h2>
              <p className="text-gray-600 text-sm">{material.itemCode}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{material.itemName}</h3>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Category</p>
                  <p className="text-sm font-medium text-gray-900">{material.category}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Project Phase</p>
                  <p className="text-sm font-medium text-gray-900">{material.projectPhase}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">{material.requiredQuantity}</p>
                <p className="text-xs text-gray-600">Required</p>
              </div>
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">{material.availableStock}</p>
                <p className="text-xs text-gray-600">Available</p>
              </div>
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">{material.leadTime}d</p>
                <p className="text-xs text-gray-600">Lead Time</p>
              </div>
              <div className="bg-purple-50 rounded-lg p-3 text-center">
                <p className="text-base font-semibold text-purple-600">{formatCurrency(material.totalCost)}</p>
                <p className="text-xs text-gray-600">Total Cost</p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Supplier Information</h4>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-900 font-medium">{material.supplier}</p>
                <p className="text-sm text-gray-600 mt-1">Unit Cost: {formatCurrency(material.unitCost)}</p>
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

// ==================== 4. Create Purchase Order Modal ====================
interface CreatePurchaseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (data: any) => void;
  material: any;
}

export function CreatePurchaseOrderModal({ isOpen, onClose, onCreate, material }: CreatePurchaseOrderModalProps) {
  if (!isOpen || !material) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Create Purchase Order</h2>
              <p className="text-gray-600 text-sm">{material.itemName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Create a purchase order for this material requirement.</p>
          <div className="bg-gray-50 rounded-lg p-3">
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-gray-600">Quantity:</span>
                <span className="font-medium">{material.requiredQuantity - material.availableStock} {material.unit}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Supplier:</span>
                <span className="font-medium">{material.supplier}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Lead Time:</span>
                <span className="font-medium">{material.leadTime} days</span>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onCreate({})}
          >
            Create PO
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 5. Update Stock Modal ====================
interface UpdateStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (data: any) => void;
  material: any;
}

export function UpdateStockModal({ isOpen, onClose, onUpdate, material }: UpdateStockModalProps) {
  const [quantity, setQuantity] = useState('');

  if (!isOpen || !material) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Update Stock</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Update available stock for {material.itemName}</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">New Stock Quantity</label>
            <input
              type="number"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder={`Current: ${material.availableStock} ${material.unit}`}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onUpdate({ quantity })}
            disabled={!quantity}
          >
            Update Stock
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 6. Track Delivery Modal ====================
interface TrackDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: any;
}

export function TrackDeliveryModal({ isOpen, onClose, material }: TrackDeliveryModalProps) {
  if (!isOpen || !material) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Track Delivery</h2>
              <p className="text-gray-600 text-sm">{material.itemName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <RecordedDetails
            title="Delivery"
            row={material}
            labels={{ status: 'Status', supplier: 'Supplier', expectedDelivery: 'Expected delivery', requiredDate: 'Required by', leadTime: 'Lead time (days)', shortageNotes: 'Shortage notes' }}
          />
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

// ==================== 7. Schedule Delivery Modal ====================
interface ScheduleDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSchedule: (data: any) => void;
  material: any;
}

export function ScheduleDeliveryModal({ isOpen, onClose, onSchedule, material }: ScheduleDeliveryModalProps) {
  const [deliveryDate, setDeliveryDate] = useState('');

  if (!isOpen || !material) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Schedule Delivery</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Schedule delivery date for {material.itemName}</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Delivery Date</label>
            <input
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onSchedule({ deliveryDate })}
            disabled={!deliveryDate}
          >
            Schedule
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 8. Mark as Shortage Modal ====================
interface MarkShortageModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMark: (data: any) => void;
  material: any;
}

export function MarkShortageModal({ isOpen, onClose, onMark, material }: MarkShortageModalProps) {
  const [notes, setNotes] = useState('');

  if (!isOpen || !material) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Mark as Shortage</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Report shortage for {material.itemName}</p>
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-2">
            <p className="text-sm text-red-800">
              Short by: {material.requiredQuantity - material.availableStock} {material.unit}
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes about the shortage..."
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
            onClick={() => onMark({ notes })}
          >
            Mark Shortage
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 9. Export MRP Modal ====================
interface ExportMRPModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (data: any) => void;
}

export function ExportMRPModal({ isOpen, onClose, onExport }: ExportMRPModalProps) {
  const [format, setFormat] = useState('Excel');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Export MRP</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Export material requirements planning data</p>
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
              <option>JSON</option>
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

// ==================== 10. Import Materials Modal ====================
interface ImportMaterialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (data: any) => void;
}

export function ImportMaterialsModal({ isOpen, onClose, onImport }: ImportMaterialsModalProps) {
  const [file, setFile] = useState<File | null>(null);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Import Materials</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Import materials from file</p>
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center">
            <Upload className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-sm text-gray-600 mb-2">Choose a CSV file with a heading row: itemCode, itemName, category, requiredQuantity, unit, availableStock, requiredDate, supplier, unitCost, projectPhase</p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-cyan-50 file:text-cyan-700 hover:file:bg-cyan-100"
            />
          </div>
          {file && <p className="text-sm text-gray-600 mt-2">Selected: {file.name}</p>}
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onImport({ file })}
            disabled={!file}
          >
            Import
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 11. Generate Report Modal ====================
interface GenerateReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (data: any) => void;
}

export function GenerateReportModal({ isOpen, onClose, onGenerate }: GenerateReportModalProps) {
  const [reportType, setReportType] = useState('Summary');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Generate Report</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Generate MRP analysis report</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option>Summary</option>
              <option>Shortage Analysis</option>
              <option>Cost Analysis</option>
              <option>Supplier Analysis</option>
              <option>Lead Time Analysis</option>
            </select>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onGenerate({ reportType })}
          >
            Generate
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 12. Forecast Demand Modal ====================
interface ForecastDemandModalProps {
  isOpen: boolean;
  onClose: () => void;
  onForecast: (data: any) => void;
}

export function ForecastDemandModal({ isOpen, onClose, onForecast }: ForecastDemandModalProps) {
  const [period, setPeriod] = useState('3');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Forecast Demand</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Generate demand forecast based on historical data</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Forecast Period (Months)</label>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="1">1 Month</option>
              <option value="3">3 Months</option>
              <option value="6">6 Months</option>
              <option value="12">12 Months</option>
            </select>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onForecast({ period })}
          >
            Generate Forecast
          </Button>
        </div>
      </div>
    </div>
  );
}
