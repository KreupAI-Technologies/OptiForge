'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Calendar,
  Hash,
  AlertCircle,
  Clock,
  MapPin,
  TrendingDown,
  Box,
} from 'lucide-react';
import { ItemOptions } from '@/components/ui/MasterOptions';
import { manufacturingMastersService, Batch as BackendBatch } from '../../services/manufacturing-masters.service';
import { lookup } from '@/lib/lookup';

interface BatchLot {
  id: string;
  batchNumber: string;
  lotNumber: string;
  item: string;
  itemCode: string;
  itemId: string;
  quantity: number;
  uom: string;
  manufacturingDate?: Date;
  details: Record<string, any>;
  expiryDate?: Date;
  shelfLife?: number;
  supplier?: string;
  poNumber?: string;
  warehouse: string;
  location: string;
  productionOrder?: string;
  qualityStatus: string;
  attributes: {
    color?: string;
    grade?: string;
    revision?: string;
    serialRange?: string;
  };
  traceability: {
    rawMaterialBatches?: string[];
    workOrders?: string[];
    operators?: string[];
  };
  testing: {
    inspectionDate?: Date;
    inspector?: string;
    testResults?: string;
    certificateNumber?: string;
  };
  status: string;
  notes: string;
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export default function BatchLotMaster() {
  const [batches, setBatches] = useState<BatchLot[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchBatches();
  }, []);

  const fetchBatches = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await manufacturingMastersService.getAllBatches('1');
      const mapped: BatchLot[] = data.map((b: BackendBatch) => ({
        id: b.id,
        batchNumber: b.batchNumber,
        lotNumber: b.details?.lotNumber ?? '',
        details: b.details ?? {},
        item: b.item?.name ?? '',
        itemCode: b.item?.code ?? '',
        itemId: b.itemId ?? '',
        quantity: b.quantity || 0,
        uom: b.details?.uom ?? '',
        manufacturingDate: b.manufacturingDate ? new Date(b.manufacturingDate) : undefined,
        expiryDate: b.expiryDate ? new Date(b.expiryDate) : undefined,
        warehouse: b.details?.warehouse ?? '',
        location: b.details?.location ?? '',
        qualityStatus: b.details?.qualityStatus ?? '',
        attributes: {},
        traceability: {},
        testing: {},
        status: b.status ?? '',
        notes: b.details?.notes ?? '',
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: 'admin',
          updatedBy: 'admin'
        }
      }));
      setBatches(mapped);
    } catch (err) {
      console.error('Error fetching batches:', err);
      setError('Failed to load batch/lot records. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const [selectedBatch, setSelectedBatch] = useState<BatchLot | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [filterQualityStatus, setFilterQualityStatus] = useState<string>('All');
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [form, setForm] = useState({
    batchNumber: '',
    lotNumber: '',
    itemId: '',
    quantity: 0,
    uom: 'units',
    warehouse: '',
    location: '',
    qualityStatus: 'Pending',
    status: 'Active',
    notes: ''
  });

  const openCreateModal = () => {
    setSelectedBatch(null);
    setModalError(null);
    setForm({
      batchNumber: '',
      lotNumber: '',
      itemId: '',
      quantity: 0,
      uom: 'units',
      warehouse: '',
      location: '',
      qualityStatus: 'Pending',
      status: 'Active',
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleEdit = (batch: BatchLot) => {
    setSelectedBatch(batch);
    setModalError(null);
    setForm({
      batchNumber: batch.batchNumber,
      lotNumber: batch.lotNumber,
      itemId: batch.itemId,
      quantity: batch.quantity,
      uom: batch.uom,
      warehouse: batch.warehouse,
      location: batch.location,
      qualityStatus: batch.qualityStatus,
      status: batch.status,
      notes: batch.notes
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.batchNumber.trim()) {
      setModalError('Batch Number is required.');
      return;
    }
    try {
      setIsSaving(true);
      setModalError(null);
      const payload = {
        batchNumber: form.batchNumber,
        itemId: form.itemId,
        quantity: Number(form.quantity) || 0,
        status: form.status,
        details: {
          ...selectedBatch?.details,
          lotNumber: form.lotNumber,
          uom: form.uom,
          warehouse: form.warehouse,
          location: form.location,
          qualityStatus: form.qualityStatus,
          notes: form.notes,
        },
        companyId: '1'
      };
      if (selectedBatch) {
        await manufacturingMastersService.updateBatch(selectedBatch.id, payload);
      } else {
        await manufacturingMastersService.createBatch(payload);
      }
      setIsModalOpen(false);
      await fetchBatches();
    } catch (err) {
      console.error('Error saving batch:', err);
      setModalError('Failed to save batch/lot. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this batch/lot?')) {
      try {
        await manufacturingMastersService.deleteBatch(id);
        await fetchBatches();
      } catch (err) {
        console.error('Error deleting batch:', err);
        alert('Failed to delete batch/lot. Please try again.');
      }
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      'Active': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2 },
      'Consumed': { bg: 'bg-gray-100', text: 'text-gray-800', icon: Box },
      'Quarantined': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: AlertCircle },
      'Expired': { bg: 'bg-red-100', text: 'text-red-800', icon: XCircle },
      'Returned': { bg: 'bg-purple-100', text: 'text-purple-800', icon: TrendingDown }
    };
    const config = lookup(statusConfig, status);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {status}
      </span>
    );
  };

  const getQualityBadge = (qualityStatus: string) => {
    const qualityConfig = {
      'Approved': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2 },
      'Pending': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: Clock },
      'Rejected': { bg: 'bg-red-100', text: 'text-red-800', icon: XCircle },
      'On Hold': { bg: 'bg-orange-100', text: 'text-orange-800', icon: AlertCircle }
    };
    const config = lookup(qualityConfig, qualityStatus);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {qualityStatus}
      </span>
    );
  };

  const getDaysUntilExpiry = (expiryDate?: Date) => {
    if (!expiryDate) return null;
    const days = Math.floor((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (days < 0) return <span className="text-red-600 font-medium">Expired</span>;
    if (days < 30) return <span className="text-orange-600 font-medium">{days} days</span>;
    if (days < 90) return <span className="text-yellow-600">{days} days</span>;
    return <span className="text-green-600">{days} days</span>;
  };

  const filteredBatches = useMemo(() => {
    return batches.filter(batch => {
      const matchesSearch = (batch.batchNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (batch.lotNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (batch.item ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'All' || batch.status === filterStatus;
      const matchesQuality = filterQualityStatus === 'All' || batch.qualityStatus === filterQualityStatus;
      return matchesSearch && matchesStatus && matchesQuality;
    });
  }, [batches, searchTerm, filterStatus, filterQualityStatus]);

  if (isLoading) {
    return (
      <div className="p-3 flex items-center justify-center min-h-[300px]">
        <div className="flex items-center gap-3 text-gray-500">
          <Clock className="h-4 w-4 animate-spin" />
          <span>Loading batch/lot records...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3">
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3 text-red-700">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Batch/Lot Master</h1>
        <p className="text-gray-600">Manage production batches and lot traceability</p>
      </div>

      {batches.length === 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-2 flex items-center gap-3 text-blue-700">
          <Package className="h-4 w-4" />
          <span>No batch/lot records found.</span>
        </div>
      )}

      <div className="bg-white rounded-lg">
        <div className="p-3 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search batches/lots..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Status</option>
                <option value="In Production">In Production</option>
                <option value="Active">Active</option>
                <option value="Consumed">Consumed</option>
                <option value="Quarantined">Quarantined</option>
                <option value="Expired">Expired</option>
                <option value="Returned">Returned</option>
              </select>
              <select
                value={filterQualityStatus}
                onChange={(e) => setFilterQualityStatus(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Quality Status</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
                <option value="On Hold">On Hold</option>
              </select>
            </div>
            <Button
              onClick={openCreateModal}
            >
              <Plus />
              Add Batch/Lot
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>
                  Batch/Lot Info
                </th>
                <th>
                  Item
                </th>
                <th>
                  Quantity
                </th>
                <th>
                  Location
                </th>
                <th>
                  Dates
                </th>
                <th>
                  Quality
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.map((batch) => (
                <tr key={batch.id}>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900 flex items-center gap-1">
                        <Hash className="h-3 w-3 text-gray-400" />
                        {batch.batchNumber}
                      </div>
                      {batch.lotNumber && <div className="text-xs text-gray-500">Lot: {batch.lotNumber}</div>}
                      {batch.supplier && (
                        <div className="text-xs text-gray-400">{batch.supplier}</div>
                      )}
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="text-gray-900">{batch.item}</div>
                      <div className="text-xs text-gray-500">{batch.itemCode}</div>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium">
                      {(batch.quantity ?? 0).toLocaleString()} {batch.uom}
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-gray-400" />
                        {batch.warehouse}
                      </div>
                      <div className="text-xs text-gray-500">{batch.location}</div>
                    </div>
                  </td>
                  <td>
                    <div className="text-xs">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-gray-400" />
                        <span>Mfg: {batch.manufacturingDate ? batch.manufacturingDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not set'}</span>
                      </div>
                      {batch.expiryDate && (
                        <div className="mt-1">
                          <span className="text-gray-500">Expires: </span>
                          {getDaysUntilExpiry(batch.expiryDate)}
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    {batch.qualityStatus ? getQualityBadge(batch.qualityStatus) : <span className="text-gray-400">Not checked</span>}
                  </td>
                  <td>
                    {getStatusBadge(batch.status)}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(batch)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(batch.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200 flex justify-between items-center">
              <h3 className="text-sm font-semibold">
                {selectedBatch ? 'Edit Batch/Lot' : 'Add New Batch/Lot'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-700">
                ✕
              </button>
            </div>

            <div className="p-3 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Batch Number *
                    </label>
                    <input
                      type="text"
                      value={form.batchNumber}
                      onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="BATCH-YYYY-NNN"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Lot Number *
                    </label>
                    <input
                      type="text"
                      value={form.lotNumber}
                      onChange={(e) => setForm({ ...form, lotNumber: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="LOT-X-NNNNN"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Item *
                    </label>
                    <select
                      value={form.itemId}
                      onChange={(e) => setForm({ ...form, itemId: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="">Select item</option>
                      <ItemOptions />
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Quantity *
                      </label>
                      <input
                        type="number"
                        value={form.quantity}
                        onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        UOM *
                      </label>
                      <input
                        type="text"
                        value={form.uom}
                        onChange={(e) => setForm({ ...form, uom: e.target.value })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="kg"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Warehouse *
                    </label>
                    <input
                      type="text"
                      value={form.warehouse}
                      onChange={(e) => setForm({ ...form, warehouse: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Select warehouse"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Location *
                    </label>
                    <input
                      type="text"
                      value={form.location}
                      onChange={(e) => setForm({ ...form, location: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Zone-Rack-Bin"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Quality Status
                    </label>
                    <select
                      value={form.qualityStatus}
                      onChange={(e) => setForm({ ...form, qualityStatus: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="Approved">Approved</option>
                      <option value="Pending">Pending</option>
                      <option value="Rejected">Rejected</option>
                      <option value="On Hold">On Hold</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="In Production">In Production</option>
                      <option value="Active">Active</option>
                      <option value="Consumed">Consumed</option>
                      <option value="Quarantined">Quarantined</option>
                      <option value="Expired">Expired</option>
                      <option value="Returned">Returned</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Notes
                  </label>
                  <textarea
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    rows={2}
                    placeholder="Additional notes"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-gray-200 flex justify-end items-center gap-2">
              {modalError && (
                <span className="mr-auto text-sm text-red-600 flex items-center gap-1">
                  <AlertCircle className="h-4 w-4" />
                  {modalError}
                </span>
              )}
              <Button
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={isSaving}
              >
                {isSaving ? 'Saving...' : 'Save Batch/Lot'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
