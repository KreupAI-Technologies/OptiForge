'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { inventoryService } from '@/services/InventoryService';
import { stockTransferService } from '@/services/stock-transfer.service';
import { ItemPicker, type PickedItem } from '@/components/inventory/StockPickers';
import { Plus, Save, Send, Package, MapPin, Calendar, User, Hash, Search, AlertCircle } from 'lucide-react';

interface TransferItem {
  id: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uom: string;
  availableQty: number;
  batchNumber: string;
}

interface WarehouseOption {
  value: string;
  label: string;
}

export default function CreateTransferPage() {
  const router = useRouter();
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);
  const [fromWarehouse, setFromWarehouse] = useState('');
  const [toWarehouse, setToWarehouse] = useState('');
  const [transferType, setTransferType] = useState<'regular' | 'urgent' | 'scheduled'>('regular');
  const [requestedBy, setRequestedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [transferItems, setTransferItems] = useState<TransferItem[]>([]);
  const [warehouseOptions, setWarehouseOptions] = useState<WarehouseOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const whs = await inventoryService.getWarehouses();
        if (!active) return;
        const options = (whs ?? []).map((w: any) => ({
          value: String(w?.id ?? w?.value ?? w?.code ?? ''),
          label: String(w?.name ?? w?.label ?? w?.warehouseName ?? w?.code ?? ''),
        }));
        if (options.length > 0) setWarehouseOptions(options);
      } catch (err) {
        console.error('Failed to load warehouses', err);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const addTransferItem = () => {
    setTransferItems([
      ...transferItems,
      {
        id: Date.now(),
        itemId: '',
        itemCode: '',
        itemName: '',
        quantity: 0,
        uom: '',
        availableQty: 0,
        batchNumber: ''
      }
    ]);
  };

  /** Free stock of an item in the source warehouse. */
  const availableIn = async (itemId: string, warehouseId: string): Promise<number> => {
    if (!itemId || !warehouseId) return 0;
    try {
      const rows = await inventoryService.getStockBalances({ itemId, warehouseId });
      return rows.reduce((sum, b: any) => sum + Number(b.freeQuantity ?? b.availableQuantity ?? 0), 0);
    } catch {
      return 0;
    }
  };

  const pickItem = async (rowId: number, it: PickedItem | null) => {
    setTransferItems((rows) =>
      rows.map((r) =>
        r.id === rowId
          ? { ...r, itemId: it?.id ?? '', itemCode: it?.code ?? '', itemName: it?.name ?? '', uom: it?.uom ?? '', availableQty: 0 }
          : r,
      ),
    );
    if (!it) return;
    const qty = await availableIn(it.id, fromWarehouse);
    setTransferItems((rows) => rows.map((r) => (r.id === rowId && r.itemId === it.id ? { ...r, availableQty: qty } : r)));
  };

  // Source warehouse changed: refresh every line's available quantity.
  useEffect(() => {
    let live = true;
    (async () => {
      const ids = transferItems.filter((r) => r.itemId).map((r) => [r.id, r.itemId] as const);
      for (const [rowId, itemId] of ids) {
        const qty = await availableIn(itemId, fromWarehouse);
        if (!live) return;
        setTransferItems((rows) => rows.map((r) => (r.id === rowId && r.itemId === itemId ? { ...r, availableQty: qty } : r)));
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromWarehouse]);

  const removeTransferItem = (id: number) => {
    setTransferItems(transferItems.filter(item => item.id !== id));
  };

  const updateTransferItem = (id: number, field: keyof TransferItem, value: any) => {
    setTransferItems(transferItems.map(item =>
      item.id === id ? { ...item, [field]: value } : item
    ));
  };

  const validate = (): string | null => {
    if (!fromWarehouse || !toWarehouse) return 'Choose the source and destination warehouses';
    if (fromWarehouse === toWarehouse) return 'Source and destination must differ';
    if (transferItems.length === 0) return 'Add at least one item';
    const bad = transferItems.findIndex((i) => !i.itemId || !(i.quantity > 0));
    if (bad >= 0) return `Line ${bad + 1} needs an item and a quantity`;
    const over = transferItems.findIndex((i) => i.quantity > i.availableQty);
    if (over >= 0) return `Line ${over + 1}: only ${transferItems[over].availableQty} available in the source warehouse`;
    return null;
  };

  const buildPayload = () => ({
    transferType: 'Warehouse to Warehouse',
    transferDate: transferDate || new Date().toISOString().split('T')[0],
    fromWarehouseId: fromWarehouse,
    toWarehouseId: toWarehouse,
    purpose: transferType,
    remarks: [requestedBy ? `Requested by ${requestedBy}` : '', notes].filter(Boolean).join(' · ') || undefined,
    lines: transferItems.map((item, idx) => ({
      lineNumber: idx + 1,
      itemId: item.itemId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      requestedQuantity: item.quantity,
      uom: item.uom,
      remarks: item.batchNumber ? `Batch: ${item.batchNumber}` : undefined,
    })),
  });

  const save = async (submit: boolean) => {
    if (submitting) return;
    const problem = validate();
    if (problem) {
      setFormError(problem);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const created = await inventoryService.createStockTransfer(buildPayload());
      if (submit && created?.id) await stockTransferService.submitTransfer(created.id);
      router.push('/inventory/transfers');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save the transfer');
    } finally {
      setSubmitting(false);
    }
  };
  const handleSaveDraft = () => save(false);
  const handleSubmit = () => save(true);

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Create Stock Transfer</span>
          </h1>
          <p className="text-gray-600 mt-1">Transfer inventory between warehouses</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            variant="outline"
            onClick={handleSaveDraft}
            disabled={submitting}
          >
            <Save />
            <span>Save Draft</span>
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
          >
            <Send />
            <span>Submit Transfer</span>
          </Button>
        </div>
      </div>

      {formError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {formError}
        </div>
      )}

      {/* Transfer Information */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Transfer Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Transfer Date <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Transfer Type <span className="text-red-500">*</span>
            </label>
            <select
              value={transferType}
              onChange={(e) => setTransferType(e.target.value as any)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              required
            >
              <option value="regular">Regular Transfer</option>
              <option value="urgent">Urgent Transfer</option>
              <option value="scheduled">Scheduled Transfer</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Requested By <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={requestedBy}
                onChange={(e) => setRequestedBy(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                placeholder="Employee name"
                required
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              From Warehouse <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <select
                value={fromWarehouse}
                onChange={(e) => setFromWarehouse(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                required
              >
                <option value="">Select source warehouse</option>
                {warehouseOptions.map((wh) => (
                  <option key={wh.value} value={wh.value}>{wh.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              To Warehouse <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <select
                value={toWarehouse}
                onChange={(e) => setToWarehouse(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                required
              >
                <option value="">Select destination warehouse</option>
                {warehouseOptions.map((wh) => (
                  <option key={wh.value} value={wh.value}>{wh.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-3">
          <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            rows={3}
            placeholder="Add any additional notes or instructions..."
          />
        </div>
      </div>

      {/* Transfer Items */}
      <div className="bg-white rounded-lg">
        <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900">Transfer Items</h3>
          <Button
            onClick={addTransferItem}
          >
            <Plus />
            <span>Add Item</span>
          </Button>
        </div>

        {transferItems.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="of-table">
              <thead>
                <tr>
                  <th>
                    Item Code
                  </th>
                  <th>
                    Item Name
                  </th>
                  <th>
                    Available Qty
                  </th>
                  <th>
                    Transfer Qty
                  </th>
                  <th>
                    UOM
                  </th>
                  <th>
                    Batch Number
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {transferItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <ItemPicker
                        className="w-56"
                        value={item.itemId ? { id: item.itemId, code: item.itemCode, name: item.itemName, uom: item.uom } : null}
                        onPick={(it) => pickItem(item.id, it)}
                      />
                    </td>
                    <td>
                      <span className="text-gray-900">{item.itemName || '—'}</span>
                    </td>
                    <td>
                      <span className="font-semibold text-gray-900">{item.availableQty}</span>
                    </td>
                    <td>
                      <input
                        type="number"
                        value={item.quantity || ''}
                        onChange={(e) => updateTransferItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                        className="h-8 w-24 rounded border border-gray-300 px-2 text-sm"
                        min="0"
                      />
                    </td>
                    <td>
                      <span className="text-gray-700">{item.uom || '—'}</span>
                    </td>
                    <td>
                      <input
                        type="text"
                        value={item.batchNumber}
                        onChange={(e) => updateTransferItem(item.id, 'batchNumber', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="Batch #"
                      />
                    </td>
                    <td>
                      <button
                        onClick={() => removeTransferItem(item.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-6">
            <Package className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-gray-500 mb-2">No items added yet</p>
            <Button
              onClick={addTransferItem}
            >
              <Plus />
              <span>Add First Item</span>
            </Button>
          </div>
        )}
      </div>

      {/* Validation Warnings */}
      {transferItems.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
          <div className="flex items-start space-x-3">
            <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5" />
            <div>
              <h4 className="font-semibold text-yellow-900">Transfer Checklist</h4>
              <ul className="text-sm text-yellow-700 mt-2 space-y-1 list-disc list-inside">
                <li>Verify all item quantities are within available stock</li>
                <li>Ensure batch numbers are correctly specified for tracked items</li>
                <li>Confirm source and destination warehouses are correct</li>
                <li>Add transportation details if applicable</li>
                <li>Get necessary approvals before submitting</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
