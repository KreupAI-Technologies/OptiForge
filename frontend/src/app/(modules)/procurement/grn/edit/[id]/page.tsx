'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { goodsReceiptService } from '@/services/goods-receipt.service';
import {
  Save,
  X,
  Trash2,
  AlertCircle,
  CheckCircle,
  Loader,
  ArrowLeft,
  FileCheck,
} from 'lucide-react';
import { AttachmentsService } from '@/services/attachments.service';
import { currentActorName } from '@/lib/current-actor';
import { ListSelect } from '@/components/ui/ListSelect';
import { RecordOptions } from '@/components/ui/RecordOptions';

// TypeScript Interfaces
interface PurchaseOrder {
  id: string;
  po_number: string;
  po_date: string;
  vendor_id: string;
  vendor_name: string;
  status: string;
  total_value: number;
  pending_items: number;
}

interface QualityParameter {
  id: string;
  parameter_name: string;
  test_method: string;
  acceptance_criteria: string;
  actual_value: string;
  unit: string;
  status: 'pass' | 'fail' | 'pending';
  remarks?: string;
}

interface QualityInspection {
  item_id: string;
  qc_required: boolean;
  inspector_id?: string;
  inspector_name?: string;
  sample_size?: number;
  parameters: QualityParameter[];
  overall_status: 'pass' | 'fail' | 'pending';
  remarks?: string;
}

interface GRNLineItem {
  id: string;
  item_code: string;
  item_name: string;
  description: string;
  unit: string;
  po_quantity: number;
  previously_received: number;
  pending_quantity: number;
  received_quantity: number;
  accepted_quantity: number;
  rejected_quantity: number;
  rejection_reason?: string;
  batch_number?: string;
  lot_number?: string;
  storage_location: string;
  unit_price: number;
  qc_required: boolean;
  qc_status?: 'pending' | 'pass' | 'fail';
}

interface DocumentFile {
  id: string;
  document_type: 'invoice' | 'packing_list' | 'test_certificate' | 'photo' | 'lr_copy' | 'other';
  document_name: string;
  file?: File;
  document_url?: string;
  file_size: number;
}

interface GRNFormData {
  grn_number: string;
  grn_date: string;
  grn_time: string;
  po_id: string;
  po_number: string;
  vendor_id: string;
  vendor_name: string;
  receipt_date: string;
  receipt_time: string;
  received_by: string;
  gate_entry_no: string;
  invoice_number: string;
  invoice_date: string;
  invoice_value: number;
  transporter_name: string;
  vehicle_number: string;
  driver_name: string;
  driver_mobile: string;
  lr_number: string;
  lr_date: string;
  freight_charges: number;
  freight_paid_by: 'vendor' | 'company';
  line_items: GRNLineItem[];
  quality_inspections: QualityInspection[];
  documents: DocumentFile[];
  status: 'draft' | 'under_inspection' | 'partially_accepted' | 'accepted' | 'rejected';
  notes: string;
}

const localDate = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
const localTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const GRNEditPage = () => {
  const params = useParams();
  const router = useRouter();
  const grnId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchingPO, setSearchingPO] = useState(false);
  const [showPOSearch, setShowPOSearch] = useState(false);
  const [availablePOs, setAvailablePOs] = useState<PurchaseOrder[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [formData, setFormData] = useState<GRNFormData>({
    grn_number: '',
    grn_date: new Date().toISOString().split('T')[0],
    grn_time: new Date().toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit' }),
    po_id: '',
    po_number: '',
    vendor_id: '',
    vendor_name: '',
    receipt_date: new Date().toISOString().split('T')[0],
    receipt_time: new Date().toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit' }),
    received_by: currentActorName(),
    gate_entry_no: '',
    invoice_number: '',
    invoice_date: '',
    invoice_value: 0,
    transporter_name: '',
    vehicle_number: '',
    driver_name: '',
    driver_mobile: '',
    lr_number: '',
    lr_date: '',
    freight_charges: 0,
    freight_paid_by: 'vendor',
    line_items: [],
    quality_inspections: [],
    documents: [],
    status: 'draft',
    notes: ''
  });

  // Load existing GRN data
  useEffect(() => {
    let cancelled = false;
    const fetchGRNData = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const raw = (await goodsReceiptService.getGoodsReceiptById(grnId)) as any;
        if (cancelled) return;
        if (raw && (raw.id || raw.grnNumber)) {
          setFormData((prev) => ({
            ...prev,
            grn_number: raw.grNumber ?? prev.grn_number,
            grn_date: (raw.receiptDate ?? raw.grnDate ?? prev.grn_date)?.toString().slice(0, 10),
            po_id: raw.poId ?? raw.poNumber ?? prev.po_id,
            po_number: raw.poNumber ?? prev.po_number,
            vendor_id: raw.vendorId ?? prev.vendor_id,
            vendor_name: raw.vendorName ?? prev.vendor_name,
            receipt_date: raw.receivedAt ? localDate(raw.receivedAt) : (raw.receiptDate ?? prev.receipt_date)?.toString().slice(0, 10),
            receipt_time: raw.receivedAt ? localTime(raw.receivedAt) : prev.receipt_time,
            received_by: raw.receivedByName || prev.received_by,
            gate_entry_no: raw.gateEntryNumber ?? '',
            invoice_date: raw.deliveryDate ?? '',
            invoice_value: Number(raw.invoiceValue) || 0,
            transporter_name: raw.transporterName ?? '',
            vehicle_number: raw.vehicleNumber ?? '',
            driver_name: raw.driverName ?? '',
            driver_mobile: raw.driverPhone ?? '',
            lr_number: raw.lrNumber ?? '',
            lr_date: raw.lrDate ?? '',
            freight_charges: Number(raw.freightCharges) || 0,
            freight_paid_by: raw.freightPaidBy ?? prev.freight_paid_by,
            invoice_number: raw.deliveryNoteNumber ?? prev.invoice_number,
            status: ((): GRNFormData['status'] => {
              const s = String(raw.status ?? '').toLowerCase();
              const allowed: GRNFormData['status'][] = ['draft', 'under_inspection', 'partially_accepted', 'accepted', 'rejected'];
              return (allowed as string[]).includes(s) ? (s as GRNFormData['status']) : prev.status;
            })(),
            notes: raw.notes ?? prev.notes,
            line_items: Array.isArray(raw.items) && (raw.items ?? []).length
              ? (raw.items ?? []).map((it: any, idx: number) => ({
                  ...(prev.line_items[idx] ?? prev.line_items[0]),
                  id: it.id ?? String(idx),
                  item_code: it.itemCode ?? prev.line_items[idx]?.item_code ?? '',
                  item_name: it.itemName ?? prev.line_items[idx]?.item_name ?? '',
                  received_quantity: Number(it.receivedQuantity ?? 0),
                  accepted_quantity: Number(it.acceptedQuantity ?? 0),
                  rejected_quantity: Number(it.rejectedQuantity ?? 0),
                  batch_number: it.batchNumber ?? '',
                  lot_number: it.lotNumber ?? '',
                  description: it.description ?? '',
                  unit: it.unit ?? '',
                  unit_price: Number(it.unitPrice ?? 0),
                  po_quantity: Number(it.orderedQuantity ?? 0),
                  storage_location: it.locationName ?? '',
                }))
              : prev.line_items,
          }));
        } else {
          setLoadError('Goods Receipt not found.');
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load GRN.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchGRNData();
    return () => { cancelled = true; };
  }, [grnId]);

  const handleInputChange = (field: keyof GRNFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const handleLineItemChange = (index: number, field: keyof GRNLineItem, value: any) => {
    const newLineItems = [...formData.line_items];
    newLineItems[index] = { ...newLineItems[index], [field]: value };

    // Auto-calculate rejected quantity
    if (field === 'received_quantity' || field === 'accepted_quantity') {
      const received = field === 'received_quantity' ? Number(value) : newLineItems[index].received_quantity;
      const accepted = field === 'accepted_quantity' ? Number(value) : newLineItems[index].accepted_quantity;
      newLineItems[index].rejected_quantity = received - accepted;
    }

    setFormData(prev => ({ ...prev, line_items: newLineItems }));
  };

  const handleDocumentUpload = (type: DocumentFile['document_type'], files: FileList | null) => {
    if (!files) return;

    const newDocuments: DocumentFile[] = Array.from(files).map(file => ({
      id: `DOC-${Date.now()}-${Math.random()}`,
      document_type: type,
      document_name: file.name,
      file: file,
      file_size: file.size
    }));

    setFormData(prev => ({
      ...prev,
      documents: [...prev.documents, ...newDocuments]
    }));
  };

  const removeDocument = (docId: string) => {
    setFormData(prev => ({
      ...prev,
      documents: (prev.documents ?? []).filter(doc => doc.id !== docId)
    }));
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.po_number) newErrors.po_number = 'PO selection is required';
    if (!formData.receipt_date) newErrors.receipt_date = 'Receipt date is required';
    if (!formData.invoice_number) newErrors.invoice_number = 'Invoice number is required';
    if (!formData.invoice_date) newErrors.invoice_date = 'Invoice date is required';
    if (formData.invoice_value <= 0) newErrors.invoice_value = 'Invoice value must be greater than 0';

    // Validate line items
    (formData.line_items ?? []).forEach((item, index) => {
      if (item.received_quantity > item.pending_quantity) {
        newErrors[`line_item_${index}_received`] = 'Received quantity cannot exceed pending quantity';
      }
      if (item.received_quantity < 0) {
        newErrors[`line_item_${index}_received`] = 'Received quantity cannot be negative';
      }
      if (item.rejected_quantity > 0 && !item.rejection_reason) {
        newErrors[`line_item_${index}_rejection`] = 'Rejection reason is required';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (saveType: 'draft' | 'submit') => {
    setSubmitError(null);
    if (!validateForm()) {
      setSubmitError('Please fix the highlighted fields before saving.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSaving(true);
    try {
      await goodsReceiptService.updateGoodsReceipt(grnId, {
        deliveryNoteNumber: formData.invoice_number || undefined,
        notes: formData.notes,
        grnDate: formData.grn_date || undefined,
        receivedByName: formData.received_by,
        receivedAt: new Date(`${formData.receipt_date}T${formData.receipt_time || '00:00'}`).toISOString(),
        deliveryDate: formData.invoice_date || undefined,
        gateEntryNumber: formData.gate_entry_no,
        invoiceValue: Number(formData.invoice_value) || 0,
        transporterName: formData.transporter_name,
        vehicleNumber: formData.vehicle_number,
        driverName: formData.driver_name,
        driverPhone: formData.driver_mobile,
        lrNumber: formData.lr_number,
        lrDate: formData.lr_date || undefined,
        freightCharges: Number(formData.freight_charges) || 0,
        freightPaidBy: formData.freight_paid_by,
        items: (formData.line_items ?? []).map((li) => ({
          id: li.id,
          receivedQuantity: Number(li.received_quantity ?? 0),
          batchNumber: li.batch_number || undefined,
          locationId: li.storage_location || undefined,
        })),
      });
      for (const doc of formData.documents) {
        if (doc.file) await AttachmentsService.upload(doc.file, 'goods_receipt', grnId);
      }
      router.push(saveType === 'submit' ? `/procurement/grn/${grnId}/inspect` : `/procurement/grn/view/${grnId}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save GRN');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (confirm('Are you sure you want to cancel? All unsaved changes will be lost.')) {
      router.push(`/procurement/grn/view/${grnId}`);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <Loader className="w-5 h-5 text-blue-600 animate-spin mb-2" />
          <p className="text-gray-600">Loading GRN data...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <AlertCircle className="w-5 h-5 text-red-500 mb-2 mx-auto" />
          <h2 className="text-base font-semibold text-gray-800 mb-2">Unable to load GRN</h2>
          <p className="text-gray-600 mb-2">{loadError}</p>
          <Button
            onClick={() => router.push('/procurement/grn')}
          >
            Back to GRN List
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="w-full">
        {submitError && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{submitError}</div>
        )}
        {/* Header */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push(`/procurement/grn/view/${grnId}`)}
              >
                <ArrowLeft />
              </Button>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Edit GRN</h1>
                <p className="text-sm text-gray-600 mt-1">GRN Number: {formData.grn_number}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                onClick={handleCancel}
                disabled={saving}
              >
                <X />
                Cancel
              </Button>
              <Button
                variant="outline"
                onClick={() => handleSubmit('draft')}
                disabled={saving}
              >
                <Save />
                Save Draft
              </Button>
              <Button
                onClick={() => handleSubmit('submit')}
                disabled={saving}
              >
                {saving ? <Loader className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                {saving ? 'Saving...' : 'Submit for QC'}
              </Button>
            </div>
          </div>

          {/* Progress Indicator */}
          <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
            <div className="flex items-center justify-between text-sm">
              <span className="text-blue-900 font-medium">Editing Mode - Draft Status</span>
              <span className="text-blue-700">Last saved: {new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          </div>
        </div>

        {/* PO and Vendor Details */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Purchase Order Details
          </h2>

          <div className="grid grid-cols-3 gap-2 mb-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                PO Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.po_number}
                readOnly
                className="h-8 w-full bg-gray-100 text-gray-700 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Vendor Name</label>
              <input
                type="text"
                value={formData.vendor_name}
                readOnly
                className="h-8 w-full bg-gray-100 text-gray-700 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                GRN Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.grn_date}
                onChange={(e) => handleInputChange('grn_date', e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Receipt Details */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Receipt Details
          </h2>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Receipt Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.receipt_date}
                onChange={(e) => handleInputChange('receipt_date', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg ${errors.receipt_date ? 'border-red-500' : 'border-gray-300'
                  }`}
              />
              {errors.receipt_date && <p className="text-xs text-red-500 mt-1">{errors.receipt_date}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Receipt Time <span className="text-red-500">*</span>
              </label>
              <input
                type="time"
                value={formData.receipt_time}
                onChange={(e) => handleInputChange('receipt_time', e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Received By</label>
              <input
                type="text"
                value={formData.received_by}
                onChange={(e) => handleInputChange('received_by', e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Gate Entry No</label>
              <input
                type="text"
                value={formData.gate_entry_no}
                onChange={(e) => handleInputChange('gate_entry_no', e.target.value)}
                placeholder="Optional"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Invoice Details */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Invoice Details
          </h2>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Invoice Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.invoice_number}
                onChange={(e) => handleInputChange('invoice_number', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg ${errors.invoice_number ? 'border-red-500' : 'border-gray-300'
                  }`}
              />
              {errors.invoice_number && <p className="text-xs text-red-500 mt-1">{errors.invoice_number}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Invoice Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={formData.invoice_date}
                onChange={(e) => handleInputChange('invoice_date', e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg ${errors.invoice_date ? 'border-red-500' : 'border-gray-300'
                  }`}
              />
              {errors.invoice_date && <p className="text-xs text-red-500 mt-1">{errors.invoice_date}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Invoice Value <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={formData.invoice_value}
                onChange={(e) => handleInputChange('invoice_value', parseFloat(e.target.value))}
                className={`w-full px-3 py-2 border rounded-lg ${errors.invoice_value ? 'border-red-500' : 'border-gray-300'
                  }`}
              />
              {errors.invoice_value && <p className="text-xs text-red-500 mt-1">{errors.invoice_value}</p>}
            </div>
          </div>
        </div>

        {/* Transporter Details */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Transporter Details
          </h2>

          <div className="grid grid-cols-3 gap-2 mb-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Transporter Name</label>
              <input
                type="text"
                value={formData.transporter_name}
                onChange={(e) => handleInputChange('transporter_name', e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle Number</label>
              <input
                type="text"
                value={formData.vehicle_number}
                onChange={(e) => handleInputChange('vehicle_number', e.target.value)}
                placeholder="MH-12-AB-1234"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Driver Name</label>
              <input
                type="text"
                value={formData.driver_name}
                onChange={(e) => handleInputChange('driver_name', e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Driver Mobile</label>
              <input
                type="tel"
                value={formData.driver_mobile}
                onChange={(e) => handleInputChange('driver_mobile', e.target.value)}
                placeholder="+91 98765 43210"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">LR Number</label>
              <input
                type="text"
                value={formData.lr_number}
                onChange={(e) => handleInputChange('lr_number', e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">LR Date</label>
              <input
                type="date"
                value={formData.lr_date}
                onChange={(e) => handleInputChange('lr_date', e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Freight Charges</label>
              <input
                type="number"
                value={formData.freight_charges}
                onChange={(e) => handleInputChange('freight_charges', parseFloat(e.target.value))}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Freight Paid By</label>
              <ListSelect list="freight_paid_by" keepEmpty
                value={formData.freight_paid_by}
                onChange={(e) => handleInputChange('freight_paid_by', e.target.value as 'vendor' | 'company')}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Line Items
          </h2>

          <div className="overflow-x-auto">
            <table className="of-table">
              <thead>
                <tr className="bg-gray-100">
                  <th>Item</th>
                  <th className="text-center">Unit</th>
                  <th className="text-right">Ordered</th>
                  <th className="text-right">Prev. Recv.</th>
                  <th className="text-right">Pending</th>
                  <th className="text-right">Receiving</th>
                  <th className="text-right">Accepted</th>
                  <th className="text-right">Rejected</th>
                  <th>Rejection Reason</th>
                  <th>Storage Location</th>
                  <th className="text-center">QC</th>
                </tr>
              </thead>
              <tbody>
                {(formData.line_items ?? []).map((item, index) => (
                  <tr key={item.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td>
                      <div>
                        <p className="font-medium text-gray-900">{item.item_code}</p>
                        <p className="text-xs text-gray-500">{item.item_name}</p>
                      </div>
                    </td>
                    <td className="text-center text-gray-700">{item.unit}</td>
                    <td className="text-right text-gray-700">
                      {(item.po_quantity ?? 0).toLocaleString()}
                    </td>
                    <td className="text-right text-gray-500">
                      {(item.previously_received ?? 0).toLocaleString()}
                    </td>
                    <td className="text-right font-medium text-blue-700">
                      {(item.pending_quantity ?? 0).toLocaleString()}
                    </td>
                    <td>
                      <input
                        type="number"
                        value={item.received_quantity}
                        onChange={(e) => handleLineItemChange(index, 'received_quantity', parseFloat(e.target.value))}
                        max={item.pending_quantity}
                        className={`w-24 px-2 py-1 border rounded text-right ${errors[`line_item_${index}_received`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        value={item.accepted_quantity}
                        onChange={(e) => handleLineItemChange(index, 'accepted_quantity', parseFloat(e.target.value))}
                        max={item.received_quantity}
                        className="h-8 w-24 text-right rounded border border-gray-300 px-2 text-sm"
                      />
                    </td>
                    <td className="text-right font-medium text-red-600">
                      {item.rejected_quantity}
                    </td>
                    <td>
                      {item.rejected_quantity > 0 && (
                        <ListSelect list="procurement_grn_rejection_reason" keepEmpty
                          value={item.rejection_reason || ''}
                          onChange={(e) => handleLineItemChange(index, 'rejection_reason', e.target.value)}
                          className={`w-full px-2 py-1 border rounded ${errors[`line_item_${index}_rejection`] ? 'border-red-500' : 'border-gray-300'
                            }`}
                        >
                          <option value="">Select reason...</option>
                        </ListSelect>
                      )}
                    </td>
                    <td>
                      <select
                        value={item.storage_location}
                        onChange={(e) => handleLineItemChange(index, 'storage_location', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="">Select location...</option>
                        <RecordOptions of="storageLocations" value={item.storage_location} by="id" />
                      </select>
                    </td>
                    <td className="text-center">
                      {item.qc_required && (
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() => router.push(`/procurement/grn/${grnId}/inspect`)}
                        >
                          Inspect
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Document Upload */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Documents
          </h2>

          <div className="grid grid-cols-2 gap-2 mb-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Invoice</label>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => handleDocumentUpload('invoice', e.target.files)}
                className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Packing List</label>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => handleDocumentUpload('packing_list', e.target.files)}
                className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Test Certificate</label>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => handleDocumentUpload('test_certificate', e.target.files)}
                className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Photos</label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png"
                multiple
                onChange={(e) => handleDocumentUpload('photo', e.target.files)}
                className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
          </div>

          {(formData.documents ?? []).length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-gray-700">Uploaded Documents</h3>
              <div className="grid grid-cols-2 gap-2">
                {(formData.documents ?? []).map(doc => (
                  <div key={doc.id} className="flex items-center justify-between p-2 bg-gray-50 rounded border border-gray-200">
                    <span className="text-sm text-gray-700 truncate">{doc.document_name}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeDocument(doc.id)}
                      className="text-red-700"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Notes */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-gray-600" />
            Notes
          </h2>
          <textarea
            value={formData.notes}
            onChange={(e) => handleInputChange('notes', e.target.value)}
            rows={4}
            placeholder="Add any additional notes or comments..."
            className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 mb-2">
          <Button
            variant="outline"
            onClick={handleCancel}
            disabled={saving}
          >
            <X />
            Cancel
          </Button>
          <Button
            variant="outline"
            onClick={() => handleSubmit('draft')}
            disabled={saving}
          >
            <Save />
            Save Draft
          </Button>
          <Button
            onClick={() => handleSubmit('submit')}
            disabled={saving}
          >
            {saving ? <Loader className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Submit for QC'}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default GRNEditPage;
