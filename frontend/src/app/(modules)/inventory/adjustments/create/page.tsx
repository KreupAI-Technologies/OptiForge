'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import { ItemPicker, type PickedItem } from '@/components/inventory/StockPickers';
import { useRouter } from 'next/navigation';
import { inventoryService, AdjustmentReason } from '@/services/InventoryService';
import {
  Plus,
  Package,
  TrendingUp,
  TrendingDown,
  Calendar,
  AlertCircle,
  Save,
  Send,
  X,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface AdjustmentItem {
  id: number;
  item: PickedItem | null;
  currentQty: number;
  adjustedQty: number;
  adjustment: number;
  unitValue: number;
  valueImpact: number;
  reason: string;
  batchNumber?: string;
}

export default function CreateAdjustmentPage() {
  const router = useRouter();
  const [adjustmentDate, setAdjustmentDate] = useState(new Date().toISOString().split('T')[0]);
  const [warehouse, setWarehouse] = useState('');
  const [adjustmentType, setAdjustmentType] = useState<'quantity' | 'value' | 'write-off'>('quantity');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [reasons, setReasons] = useState<AdjustmentReason[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const list = await inventoryService.getAdjustmentReasons({ status: 'Active' });
        setReasons(Array.isArray(list) ? list : []);
      } catch (e) {
        console.error('Failed to load adjustment reasons', e);
        setReasons([]);
      }
    })();
  }, []);

  // Map the form's adjustment-type selector to the backend enum
  const mapAdjustmentType = (
    t: 'quantity' | 'value' | 'write-off'
  ): 'Cycle Count' | 'Physical Inventory' | 'Write Off' | 'Write On' | 'Revaluation' | 'Damage' => {
    switch (t) {
      case 'write-off':
        return 'Write Off';
      case 'value':
        return 'Revaluation';
      case 'quantity':
      default:
        return 'Physical Inventory';
    }
  };

  const buildPayload = () => ({
    adjustmentType: mapAdjustmentType(adjustmentType),
    adjustmentDate: adjustmentDate || new Date().toISOString().split('T')[0],
    warehouseId: warehouse,
    reason,
    remarks: [referenceNumber && `Reference: ${referenceNumber}`, notes].filter(Boolean).join('\n') || undefined,
    lines: adjustmentItems.map((item, idx) => ({
      lineNumber: idx + 1,
      itemId: item.item?.id ?? '',
      itemCode: item.item?.code ?? '',
      itemName: item.item?.name ?? '',
      systemQuantity: item.currentQty,
      physicalQuantity: item.adjustedQty,
      uom: item.item?.uom ?? '',
      valuationRate: item.unitValue || undefined,
      adjustmentReason: item.reason || reason,
      remarks: item.batchNumber ? `Batch: ${item.batchNumber}` : '',
    })),
  });

  // `submitForApproval` = create the draft, then submit it for approval.
  const submitAdjustment = async (submitForApproval: boolean) => {
    if (submitting) return;
    if (!warehouse) {
      alert('Please select a warehouse');
      return;
    }
    if (adjustmentItems.length === 0) {
      alert('Please add at least one item');
      return;
    }
    if (adjustmentItems.some((line) => !line.item)) {
      alert('Pick an item from the item master on every line');
      return;
    }
    setSubmitting(true);
    try {
      const created = await inventoryService.createStockAdjustment(buildPayload());
      const newId = created?.id != null ? String(created.id) : undefined;
      if (submitForApproval && newId) {
        await inventoryService.submitStockAdjustment(newId);
      }
      router.push('/inventory/adjustments');
    } catch (e) {
      console.error('Failed to create stock adjustment', e);
      alert(e instanceof Error ? e.message : 'Failed to create stock adjustment.');
    } finally {
      setSubmitting(false);
    }
  };

  const [adjustmentItems, setAdjustmentItems] = useState<AdjustmentItem[]>([]);

  const addAdjustmentItem = () => {
    const newItem: AdjustmentItem = {
      id: Date.now(),
      item: null,
      currentQty: 0,
      adjustedQty: 0,
      adjustment: 0,
      unitValue: 0,
      valueImpact: 0,
      reason: '',
      batchNumber: ''
    };
    setAdjustmentItems([...adjustmentItems, newItem]);
  };

  /** Fills quantity and rate from the current stock of the picked item. */
  const pickItem = async (id: number, item: PickedItem | null) => {
    updateAdjustmentItem(id, { item });
    if (!item || !warehouse) return;
    try {
      const balances = await inventoryService.getStockBalances({ itemId: item.id, warehouseId: warehouse });
      const quantity = balances.reduce((sum, b) => sum + Number(b.availableQuantity ?? 0), 0);
      const rate = quantity > 0 ? balances.reduce((sum, b) => sum + Number(b.stockValue ?? 0), 0) / quantity : 0;
      updateAdjustmentItem(id, { currentQty: quantity, adjustedQty: quantity, unitValue: rate });
    } catch {
      // The quantities can still be typed in.
    }
  };

  const removeAdjustmentItem = (id: number) => {
    setAdjustmentItems(adjustmentItems.filter(item => item.id !== id));
  };

  const updateAdjustmentItem = (id: number, change: Partial<AdjustmentItem>) => {
    setAdjustmentItems((items) => items.map((item) => {
      if (item.id !== id) return item;
      const updated = { ...item, ...change };
      updated.adjustment = updated.adjustedQty - updated.currentQty;
      updated.valueImpact = updated.adjustment * updated.unitValue;
      return updated;
    }));
  };

  const totalItems = adjustmentItems.length;
  const totalValueImpact = adjustmentItems.reduce((sum, item) => sum + (Number(item.valueImpact) || 0), 0);
  const positiveAdjustments = adjustmentItems.filter(item => item.adjustment > 0).length;
  const negativeAdjustments = adjustmentItems.filter(item => item.adjustment < 0).length;

  const handleSaveDraft = async () => {
    await submitAdjustment(false);
  };

  const handleSubmit = async () => {
    await submitAdjustment(true);
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Create Inventory Adjustment</span>
          </h1>
          <p className="text-gray-600 mt-1">Record inventory quantity or value adjustments</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            variant="outline"
            onClick={handleSaveDraft}
            disabled={submitting}
          >
            <Save />
            <span>{submitting ? 'Saving…' : 'Save Draft'}</span>
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
          >
            <Send />
            <span>{submitting ? 'Submitting…' : 'Submit for Approval'}</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalItems}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Items</div>
          <div className="text-xs text-gray-600 mt-1">In Adjustment</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{positiveAdjustments}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Increases</div>
          <div className="text-xs text-gray-600 mt-1">Positive Adjustments</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingDown className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{negativeAdjustments}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Decreases</div>
          <div className="text-xs text-gray-600 mt-1">Negative Adjustments</div>
        </div>

        <div className={` ${totalValueImpact >= 0 ? 'bg-primary-50 border-purple-200' : 'bg-orange-50 border-orange-200'} rounded-lg p-3 border`}>
          <div className="flex items-center justify-between mb-2">
            {totalValueImpact >= 0 ? <TrendingUp className="w-5 h-5 text-purple-600" /> : <TrendingDown className="w-5 h-5 text-orange-600" />}
            <span className={`text-xl font-semibold ${totalValueImpact >= 0 ? 'text-purple-900' : 'text-orange-900'}`}>
              {currencySign()}{Math.abs(totalValueImpact / 1000).toFixed(1)}K
            </span>
          </div>
          <div className={`text-sm font-medium ${totalValueImpact >= 0 ? 'text-purple-700' : 'text-orange-700'}`}>Value Impact</div>
          <div className={`text-xs ${totalValueImpact >= 0 ? 'text-purple-600' : 'text-orange-600'} mt-1`}>
            {totalValueImpact >= 0 ? 'Increase' : 'Decrease'}
          </div>
        </div>
      </div>

      {/* Adjustment Form */}
      <div className="bg-white rounded-lg p-3 space-y-3">
        <h3 className="text-sm font-semibold">Adjustment Details</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Adjustment Date</label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={adjustmentDate}
                onChange={(e) => setAdjustmentDate(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Warehouse</label>
            <select
              value={warehouse}
              onChange={(e) => setWarehouse(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="">Select Warehouse</option>
              <WarehouseOptions />
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Adjustment Type</label>
            <select
              value={adjustmentType}
              onChange={(e) => setAdjustmentType(e.target.value as 'quantity' | 'value' | 'write-off')}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="quantity">Quantity Adjustment</option>
              <option value="value">Value Adjustment</option>
              <option value="write-off">Write-Off</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reason Code</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="">Select Reason</option>
              {reasons.map((r) => (
                <option key={r.id || r.code} value={r.code}>{r.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reference Number</label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="PO/Transfer/Cycle Count Number"
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Additional notes or comments..."
            className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
          />
        </div>
      </div>

      {/* Adjustment Items */}
      <div className="bg-white rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Adjustment Items</h3>
          <Button
            onClick={addAdjustmentItem}
          >
            <Plus />
            <span>Add Item</span>
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="of-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Current Qty</th>
                <th>Adjusted Qty</th>
                <th>Adjustment</th>
                <th>Unit Value</th>
                <th>Value Impact</th>
                <th>Reason</th>
                <th>Batch #</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {adjustmentItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <ItemPicker value={item.item} onPick={(picked) => pickItem(item.id, picked)} className="w-64" />
                  </td>
                  <td>
                    <input
                      type="number"
                      value={item.currentQty}
                      onChange={(e) => updateAdjustmentItem(item.id, { currentQty: Number(e.target.value) })}
                      className="h-8 w-24 rounded border border-gray-300 px-2 text-sm"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      value={item.adjustedQty}
                      onChange={(e) => updateAdjustmentItem(item.id, { adjustedQty: Number(e.target.value) })}
                      className="h-8 w-24 rounded border border-gray-300 px-2 text-sm"
                    />
                  </td>
                  <td>
                    <span className={`font-medium ${item.adjustment >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {item.adjustment >= 0 ? '+' : ''}{item.adjustment}
                    </span>
                  </td>
                  <td>
                    <input
                      type="number"
                      value={item.unitValue}
                      onChange={(e) => updateAdjustmentItem(item.id, { unitValue: Number(e.target.value) })}
                      className="h-8 w-28 rounded border border-gray-300 px-2 text-sm"
                    />
                  </td>
                  <td>
                    <span className={`font-medium ${item.valueImpact >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {currencySign()}{Math.abs(item.valueImpact).toLocaleString()}
                    </span>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={item.reason}
                      onChange={(e) => updateAdjustmentItem(item.id, { reason: e.target.value })}
                      placeholder="Reason"
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      value={item.batchNumber}
                      onChange={(e) => updateAdjustmentItem(item.id, { batchNumber: e.target.value })}
                      placeholder="Batch #"
                      className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
                    />
                  </td>
                  <td>
                    <button
                      onClick={() => removeAdjustmentItem(item.id)}
                      className="text-red-600 hover:text-red-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Validation Warnings */}
      {totalValueImpact < -50000 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-start space-x-3">
          <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5" />
          <div>
            <h4 className="text-sm font-medium text-yellow-900">High Value Adjustment Warning</h4>
            <p className="text-sm text-yellow-700 mt-1">
              This adjustment has a significant negative impact on inventory value ({currencySign()}{Math.abs(totalValueImpact / 1000).toFixed(1)}K). 
              Additional approval may be required.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
