'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { goodsReceiptService } from '@/services/goods-receipt.service';
import { purchaseOrderService } from '@/services/purchase-order.service';
import { warehouseService } from '@/services/warehouse.service';
import {
  Package,
  Save,
  X,
  Trash2,
  AlertCircle,
  CheckCircle,
  XCircle,
  Edit,
  Loader,
  ArrowLeft,
  FileCheck,
  Send,
  RefreshCw,
  ChevronRight,
} from 'lucide-react';
import { AttachmentsService } from '@/services/attachments.service';
import { ListSelect } from '@/components/ui/ListSelect';
import { useOptionList } from '@/lib/option-lists';
import { useAuth } from '@/context/AuthContext';
import { companyCurrency } from '@/lib/currency';

// TypeScript Interfaces
interface PurchaseOrder {
  id: string;
  po_number: string;
  po_date: string;
  vendor_id: string;
  vendor_name: string;
  vendor_code: string;
  status: 'open' | 'partially_received' | 'closed';
  total_value: number;
  currency: string;
  pending_items: number;
  delivery_date: string;
}

interface POLineItem {
  id: string;
  item_code: string;
  item_name: string;
  description: string;
  unit: string;
  ordered_quantity: number;
  received_quantity: number;
  pending_quantity: number;
  unit_price: number;
  qc_required: boolean;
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
  receiving_now: number;
  accepted_quantity: number;
  rejected_quantity: number;
  rejection_reason?: string;
  batch_number?: string;
  lot_number?: string;
  storage_location: string;
  unit_price: number;
  qc_required: boolean;
  qc_status?: 'pending' | 'pass' | 'fail';
  accept_reject: 'accept' | 'reject' | 'pending';
}

interface DocumentFile {
  id: string;
  document_type: 'invoice' | 'packing_list' | 'test_certificate' | 'photo' | 'lr_copy' | 'other';
  document_name: string;
  file: File;
  file_size: number;
}

interface GRNFormData {
  grn_number: string;
  grn_date: string;
  grn_time: string;
  po_id: string;
  po_number: string;
  po_date: string;
  po_value: number;
  vendor_id: string;
  vendor_name: string;
  vendor_code: string;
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
  notes: string;
}

// Fallback used only until warehouse master data loads (or if it is empty).
const DEFAULT_STORAGE_LOCATION = 'UNASSIGNED';

const GRNAddPage = () => {
  const router = useRouter();
  const { user } = useAuth();
  const rejectionReasons = useOptionList('procurement_grn_rejection_reason');

  const [step, setStep] = useState<'po_selection' | 'grn_details' | 'qc_setup'>('po_selection');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchingPO, setSearchingPO] = useState(false);
  const [showPOList, setShowPOList] = useState(false);
  const [availablePOs, setAvailablePOs] = useState<PurchaseOrder[]>([]);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [poLineItems, setPOLineItems] = useState<POLineItem[]>([]);
  const [selectedItemForQC, setSelectedItemForQC] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [filterVendor, setFilterVendor] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'partially_received'>('all');
  const [storageLocations, setStorageLocations] = useState<string[]>([]);
  // storage location code -> owning warehouse (the GRN is booked against a warehouse)
  const [locationWarehouse, setLocationWarehouse] = useState<Record<string, { id: string; name: string }>>({});
  const [defaultWarehouse, setDefaultWarehouse] = useState<{ id: string; name: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [formData, setFormData] = useState<GRNFormData>({
    grn_number: '',
    grn_date: new Date().toISOString().split('T')[0],
    grn_time: new Date().toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit' }),
    po_id: '',
    po_number: '',
    po_date: '',
    po_value: 0,
    vendor_id: '',
    vendor_name: '',
    vendor_code: '',
    receipt_date: new Date().toISOString().split('T')[0],
    receipt_time: new Date().toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit' }),
    received_by: '',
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
    notes: ''
  });

  // Load available POs from purchase-order master
  useEffect(() => {
    const fetchPOs = async () => {
      setSearchingPO(true);
      try {
        const res = await purchaseOrderService.getAllPurchaseOrders();
        const rows = Array.isArray(res) ? res : res?.data ?? [];
        const mapStatus = (s: string): PurchaseOrder['status'] => {
          const key = (s || '').toLowerCase();
          if (key.includes('partial')) return 'partially_received';
          if (key.includes('close') || key.includes('complete') || key.includes('received')) return 'closed';
          return 'open';
        };
        // The server takes goods only against these.
        const receivable = rows.filter((po: any) => /^(approved|sent to vendor|in progress|partially received)$/i.test(String(po.status ?? '')));
        const mapped: PurchaseOrder[] = receivable.map((po: any) => ({
          id: po.id,
          po_number: po.poNumber,
          po_date: po.orderDate,
          vendor_id: po.vendorId,
          vendor_name: po.vendorName,
          vendor_code: po.vendorCode,
          status: mapStatus(po.status),
          total_value: Number(po.totalAmount ?? 0),
          currency: po.currency ?? companyCurrency(),
          pending_items: Array.isArray(po.items)
            ? (po.items ?? []).filter((it: any) => Number(it.quantity ?? 0) - Number(it.receivedQuantity ?? 0) > 0).length
            : 0,
          delivery_date: po.deliveryDate,
        }));
        setAvailablePOs(mapped);
      } catch {
        setAvailablePOs([]);
      } finally {
        setSearchingPO(false);
      }
    };

    fetchPOs();
  }, []);

  // Load storage locations from warehouse master data
  useEffect(() => {
    const fetchStorageLocations = async () => {
      try {
        const warehouses = await warehouseService.getAllWarehouses();
        const locations: string[] = [];
        const owner: Record<string, { id: string; name: string }> = {};
        (warehouses ?? []).forEach((wh) => {
          const ref = { id: wh.id, name: wh.name };
          if (Array.isArray(wh.locations) && (wh.locations ?? []).length > 0) {
            (wh.locations ?? []).forEach((loc) => {
              const key = loc.code || loc.name;
              locations.push(key);
              if (key && !owner[key]) owner[key] = ref;
            });
          } else {
            locations.push(wh.code);
            if (wh.code && !owner[wh.code]) owner[wh.code] = ref;
          }
        });
        setStorageLocations(Array.from(new Set(locations.filter(Boolean))));
        setLocationWarehouse(owner);
        setDefaultWarehouse(warehouses && warehouses[0] ? { id: warehouses[0].id, name: warehouses[0].name } : null);
      } catch {
        setStorageLocations([]);
      }
    };

    fetchStorageLocations();
  }, []);

  useEffect(() => {
    if (submitError) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [submitError]);

  const handlePOSelection = (po: PurchaseOrder) => {
    setSelectedPO(po);
    setFormData(prev => ({
      ...prev,
      po_id: po.id,
      po_number: po.po_number,
      po_date: po.po_date,
      po_value: po.total_value,
      vendor_id: po.vendor_id,
      vendor_name: po.vendor_name,
      vendor_code: po.vendor_code
    }));

    // Load PO line items
    loadPOLineItems(po.id);
    setShowPOList(false);
  };

  const loadPOLineItems = async (poId: string) => {
    setLoading(true);
    let poLineItems: POLineItem[] = [];
    try {
      const po = await purchaseOrderService.getPurchaseOrderById(poId);
      poLineItems = (po?.items ?? []).map((it: any) => {
        const ordered = Number(it.quantity ?? 0);
        const received = Number(it.receivedQuantity ?? 0);
        return {
          id: it.id,
          item_code: it.itemCode,
          item_name: it.itemName,
          description: it.description ?? '',
          unit: it.unit ?? '',
          ordered_quantity: ordered,
          received_quantity: received,
          pending_quantity: ordered - received,
          unit_price: Number(it.unitPrice ?? 0),
          qc_required: false,
        };
      });
    } catch {
      poLineItems = [];
    }

    {
      const lineItems = poLineItems;

      setPOLineItems(lineItems);

      // Convert to GRN line items
      const grnLineItems: GRNLineItem[] = lineItems.map(item => ({
        id: item.id,
        item_code: item.item_code,
        item_name: item.item_name,
        description: item.description,
        unit: item.unit,
        po_quantity: item.ordered_quantity,
        previously_received: item.received_quantity,
        pending_quantity: item.pending_quantity,
        receiving_now: 0,
        accepted_quantity: 0,
        rejected_quantity: 0,
        batch_number: '',
        lot_number: '',
        storage_location: storageLocations[0] ?? DEFAULT_STORAGE_LOCATION,
        unit_price: item.unit_price,
        qc_required: item.qc_required,
        qc_status: 'pending',
        accept_reject: 'pending'
      }));

      setFormData(prev => ({ ...prev, line_items: grnLineItems }));
      setLoading(false);
    }
  };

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

    // Goods are accepted unless the line is marked as rejected.
    if (field === 'receiving_now' || field === 'accept_reject') {
      const line = newLineItems[index];
      const received = Number(line.receiving_now) || 0;
      if (line.accept_reject === 'reject') {
        line.accepted_quantity = 0;
        line.rejected_quantity = received;
      } else {
        line.accept_reject = 'accept';
        line.accepted_quantity = received;
        line.rejected_quantity = 0;
        line.rejection_reason = undefined;
      }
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

    // Validate at least one item is being received
    const totalReceiving = (formData.line_items ?? []).reduce((sum, item) => sum + (Number(item.receiving_now) || 0), 0);
    if (totalReceiving === 0) {
      newErrors.line_items = 'At least one item must have receiving quantity > 0';
    }

    // Validate line items
    (formData.line_items ?? []).forEach((item, index) => {
      if (item.receiving_now > item.pending_quantity) {
        newErrors[`line_item_${index}_receiving`] = 'Receiving quantity cannot exceed pending quantity';
      }
      if (item.receiving_now < 0) {
        newErrors[`line_item_${index}_receiving`] = 'Receiving quantity cannot be negative';
      }
      if (item.rejected_quantity > 0 && !item.rejection_reason) {
        newErrors[`line_item_${index}_rejection`] = 'Rejection reason is required';
      }
      if (item.receiving_now > 0 && !item.batch_number) {
        newErrors[`line_item_${index}_batch`] = 'Batch number is required';
      }
      if (item.receiving_now > 0 && !item.lot_number) {
        newErrors[`line_item_${index}_lot`] = 'Lot number is required';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (submitType: 'draft' | 'inspection' | 'accept_post') => {
    setSubmitError(null);
    if (!validateForm()) {
      setSubmitError('Please fix the highlighted fields before saving.');
      return;
    }
    const receiving = (formData.line_items ?? []).filter((li) => Number(li.receiving_now ?? 0) > 0);
    if (receiving.length === 0) {
      setSubmitError('Enter a quantity received for at least one line.');
      return;
    }
    const warehouse =
      receiving.map((li) => locationWarehouse[li.storage_location]).find(Boolean) ?? defaultWarehouse;
    if (!warehouse) {
      setSubmitError('No warehouse is set up. Create a warehouse in Inventory before receiving goods.');
      return;
    }

    const rejection = (li: GRNLineItem) =>
      li.accept_reject === 'reject'
        ? (rejectionReasons?.values.find((v) => v.value === li.rejection_reason)?.label ?? li.rejection_reason)
        : undefined;

    setSaving(true);
    try {
      const created = await goodsReceiptService.createGoodsReceipt({
        poId: formData.po_id,
        deliveryNoteNumber: formData.invoice_number || undefined,
        deliveryDate: formData.invoice_date || formData.receipt_date,
        receivedAt: new Date(`${formData.receipt_date}T${formData.receipt_time || '00:00'}`).toISOString(),
        vehicleNumber: formData.vehicle_number,
        driverName: formData.driver_name,
        driverPhone: formData.driver_mobile,
        transporterName: formData.transporter_name,
        lrNumber: formData.lr_number,
        lrDate: formData.lr_date,
        gateEntryNumber: formData.gate_entry_no,
        invoiceValue: Number(formData.invoice_value) || undefined,
        freightCharges: Number(formData.freight_charges) || undefined,
        freightPaidBy: formData.freight_paid_by,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        notes: formData.notes || undefined,
        items: receiving.map((li) => ({
          poItemId: li.id,
          receivedQuantity: Number(li.receiving_now ?? 0),
          batchNumber: li.batch_number || undefined,
          lotNumber: li.lot_number || undefined,
          locationId: li.storage_location || undefined,
          notes: rejection(li) && `Rejected on receipt: ${rejection(li)}`,
        })),
      });

      for (const doc of formData.documents) {
        await AttachmentsService.upload(doc.file, 'goods_receipt', created.id);
      }

      if (submitType === 'accept_post') {
        await goodsReceiptService.decideLines(created.id, receiving.map(rejection));
        if (receiving.some((li) => !rejection(li))) await goodsReceiptService.postToInventory(created.id);
      }

      router.push(
        submitType === 'inspection'
          ? `/procurement/grn/${created.id}/inspect`
          : `/procurement/grn/view/${created.id}`,
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create GRN');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (confirm('Are you sure you want to cancel? All entered data will be lost.')) {
      router.push('/procurement/grn');
    }
  };

  const filteredPOs = availablePOs.filter(po => {
    const matchesVendor = !filterVendor || (po.vendor_name ?? '').toLowerCase().includes(filterVendor.toLowerCase());
    const matchesStatus = filterStatus === 'all' || po.status === filterStatus;
    return matchesVendor && matchesStatus;
  });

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
                onClick={() => router.push('/procurement/grn')}
              >
                <ArrowLeft />
              </Button>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Create New GRN</h1>
                <p className="text-sm text-gray-600 mt-1">GRN Number: {formData.grn_number || 'assigned on save'}</p>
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
            </div>
          </div>

          {/* Step Indicator */}
          <div className="flex items-center justify-center gap-2">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step === 'po_selection' ? 'bg-blue-600 text-white' : 'bg-green-500 text-white'
                }`}>
                {step === 'po_selection' ? '1' : <CheckCircle className="w-4 h-4" />}
              </div>
              <span className={`text-sm font-medium ${step === 'po_selection' ? 'text-blue-600' : 'text-gray-600'}`}>
                Select PO
              </span>
            </div>
            <div className="w-24 h-1 bg-gray-300"></div>
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step === 'grn_details' ? 'bg-blue-600 text-white' :
                  step === 'qc_setup' ? 'bg-green-500 text-white' : 'bg-gray-300 text-gray-600'
                }`}>
                {step === 'qc_setup' ? <CheckCircle className="w-4 h-4" /> : '2'}
              </div>
              <span className={`text-sm font-medium ${step === 'grn_details' ? 'text-blue-600' : 'text-gray-600'}`}>
                GRN Details
              </span>
            </div>
            <div className="w-24 h-1 bg-gray-300"></div>
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${step === 'qc_setup' ? 'bg-blue-600 text-white' : 'bg-gray-300 text-gray-600'
                }`}>
                3
              </div>
              <span className={`text-sm font-medium ${step === 'qc_setup' ? 'text-blue-600' : 'text-gray-600'}`}>
                QC Setup
              </span>
            </div>
          </div>
        </div>

        {/* Step 1: PO Selection */}
        {step === 'po_selection' && (
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Search & Select Purchase Order
            </h2>

            {/* Filters */}
            <div className="grid grid-cols-3 gap-2 mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Vendor</label>
                <input
                  type="text"
                  value={filterVendor}
                  onChange={(e) => setFilterVendor(e.target.value)}
                  placeholder="Search vendor name..."
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Status</label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as any)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Status</option>
                  <option value="open">Open</option>
                  <option value="partially_received">Partially Received</option>
                </select>
              </div>
              <div className="flex items-end">
                <Button
                  variant="outline"
                  onClick={() => { setFilterVendor(''); setFilterStatus('all'); }}
                >
                  <RefreshCw />
                  Reset Filters
                </Button>
              </div>
            </div>

            {/* PO List */}
            {searchingPO ? (
              <div className="flex items-center justify-center py-6">
                <Loader className="w-5 h-5 text-blue-600 animate-spin" />
              </div>
            ) : (
              <div className="space-y-2">
                {filteredPOs.length === 0 ? (
                  <div className="text-center py-6">
                    <AlertCircle className="w-5 h-5 text-gray-400 mb-3" />
                    <p className="text-gray-600">No purchase orders to receive. An order must be approved first, and still have items to come.</p>
                  </div>
                ) : (
                  filteredPOs.map(po => (
                    <div
                      key={po.id}
                      onClick={() => handlePOSelection(po)}
                      className={`p-3 border rounded-lg cursor-pointer ${selectedPO?.id === po.id
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:border-blue-300'
                        }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-sm font-semibold text-gray-900">{po.po_number}</h3>
                            <span className={`px-1.5 py-0.5 text-xs font-medium rounded ${po.status === 'open' ? 'bg-green-100 text-green-700' :
                                'bg-yellow-100 text-yellow-700'
                              }`}>
                              {(po.status ?? '').replace('_', ' ').toUpperCase()}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-2 text-sm">
                            <div>
                              <span className="text-gray-500">Vendor:</span>
                              <p className="font-medium text-gray-900">{po.vendor_name}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">PO Date:</span>
                              <p className="font-medium text-gray-900">{po.po_date}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Delivery Date:</span>
                              <p className="font-medium text-gray-900">{po.delivery_date}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Value:</span>
                              <p className="font-medium text-gray-900">
                                {po.currency} {(po.total_value ?? 0).toLocaleString()}
                              </p>
                            </div>
                          </div>
                          <div className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                            <span className="flex items-center gap-1">
                              <Package className="w-3 h-3" />
                              {po.pending_items} pending items
                            </span>
                          </div>
                        </div>
                        <ChevronRight className={`w-5 h-5 ${selectedPO?.id === po.id ? 'text-blue-600' : 'text-gray-400'
                          }`} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {selectedPO && (
              <div className="mt-3 flex justify-end">
                <Button
                  onClick={() => setStep('grn_details')}
                >
                  Continue
                  <ChevronRight />
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Step 2: GRN Details */}
        {step === 'grn_details' && (
          <div className="space-y-2">
            {/* PO Summary */}
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Selected PO: {formData.po_number}</h3>
                  <div className="grid grid-cols-4 gap-2 text-sm">
                    <div>
                      <span className="text-gray-600">Vendor:</span>
                      <p className="font-medium text-gray-900">{formData.vendor_name}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">PO Date:</span>
                      <p className="font-medium text-gray-900">{formData.po_date}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">PO Value:</span>
                      <p className="font-medium text-gray-900">INR {(formData.po_value ?? 0).toLocaleString()}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Pending Items:</span>
                      <p className="font-medium text-gray-900">{(formData.line_items ?? []).length}</p>
                    </div>
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => setStep('po_selection')}
                >
                  <Edit />
                  Change PO
                </Button>
              </div>
            </div>

            {/* Receipt Details */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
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
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Receipt Time</label>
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
                    value={user?.fullName || user?.username || ''}
                    readOnly
                    className="h-8 w-full bg-gray-100 rounded border border-gray-300 px-2 text-sm"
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
            <div className="bg-white rounded-lg border border-gray-200 p-3">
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
                </div>
              </div>
            </div>

            {/* Transporter Details */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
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
              </div>
            </div>

            {/* Line Items */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                Line Items - Material Receipt
              </h2>

              {errors.line_items && (
                <div className="mb-2 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                  <span className="text-sm text-red-700">{errors.line_items}</span>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="of-table">
                  <thead>
                    <tr className="bg-gray-100">
                      <th>Item</th>
                      <th className="text-center">Unit</th>
                      <th className="text-right">Ordered</th>
                      <th className="text-right">Pending</th>
                      <th className="text-right">Receiving</th>
                      <th>Batch No</th>
                      <th>Lot No</th>
                      <th>Storage</th>
                      <th className="text-center">Action</th>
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
                        <td className="text-center">{item.unit}</td>
                        <td className="text-right">{(item.po_quantity ?? 0).toLocaleString()}</td>
                        <td className="text-right font-medium text-blue-700">
                          {(item.pending_quantity ?? 0).toLocaleString()}
                        </td>
                        <td>
                          <input
                            type="number"
                            value={item.receiving_now}
                            onChange={(e) => handleLineItemChange(index, 'receiving_now', parseFloat(e.target.value) || 0)}
                            max={item.pending_quantity}
                            className={`w-24 px-2 py-1 border rounded text-right ${errors[`line_item_${index}_receiving`] ? 'border-red-500' : 'border-gray-300'
                              }`}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.batch_number}
                            onChange={(e) => handleLineItemChange(index, 'batch_number', e.target.value)}
                            placeholder="Batch..."
                            className={`w-32 px-2 py-1 border rounded ${errors[`line_item_${index}_batch`] ? 'border-red-500' : 'border-gray-300'
                              }`}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={item.lot_number}
                            onChange={(e) => handleLineItemChange(index, 'lot_number', e.target.value)}
                            placeholder="Lot..."
                            className={`w-32 px-2 py-1 border rounded ${errors[`line_item_${index}_lot`] ? 'border-red-500' : 'border-gray-300'
                              }`}
                          />
                        </td>
                        <td>
                          <select
                            value={item.storage_location}
                            onChange={(e) => handleLineItemChange(index, 'storage_location', e.target.value)}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          >
                            {(storageLocations.includes(item.storage_location)
                              ? storageLocations
                              : [item.storage_location, ...storageLocations]
                            ).map(location => (
                              <option key={location} value={location}>{location}</option>
                            ))}
                          </select>
                        </td>
                        <td className="text-center">
                          <div className="flex gap-1">
                            <button
                              onClick={() => handleLineItemChange(index, 'accept_reject', 'accept')}
                              className={`p-1 rounded ${item.accept_reject === 'accept' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                                }`}
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleLineItemChange(index, 'accept_reject', 'reject')}
                              className={`p-1 rounded ${item.accept_reject === 'reject' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'
                                }`}
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                          {item.accept_reject === 'reject' && (
                            <ListSelect
                              list="procurement_grn_rejection_reason"
                              keepEmpty
                              aria-label="Reason for rejection"
                              value={item.rejection_reason ?? ''}
                              onChange={(e) => handleLineItemChange(index, 'rejection_reason', e.target.value)}
                              className={`mt-1 h-8 w-full rounded border px-2 text-sm ${errors[`line_item_${index}_rejection`] ? 'border-red-500' : 'border-gray-300'}`}
                            >
                              <option value="">Reason...</option>
                            </ListSelect>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Document Upload */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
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
                  <h3 className="text-sm font-medium text-gray-700">Uploaded Documents ({(formData.documents ?? []).length})</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(formData.documents ?? []).map(doc => (
                      <div key={doc.id} className="flex items-center justify-between p-2 bg-gray-50 rounded border">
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
            <div className="bg-white rounded-lg border border-gray-200 p-3">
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

            {/* Navigation Buttons */}
            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                onClick={() => setStep('po_selection')}
              >
                <ArrowLeft />
                Back
              </Button>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  onClick={() => handleSubmit('draft')}
                  disabled={saving}
                >
                  <Save />
                  Save Receipt
                </Button>
                <Button
                  onClick={() => handleSubmit('inspection')}
                  disabled={saving}
                >
                  {saving ? <Loader className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Save & Inspect
                </Button>
                <Button
                  onClick={() => handleSubmit('accept_post')}
                  disabled={saving}
                >
                  {saving ? <Loader className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                  Accept & Post
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default GRNAddPage;
