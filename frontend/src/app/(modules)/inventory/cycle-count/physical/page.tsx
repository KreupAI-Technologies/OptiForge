'use client';

import { useNames } from '@/lib/names';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { inventoryService } from '@/services/InventoryService';
import {
  Scan,
  Package,
  CheckCircle,
  AlertCircle,
  Save,
  Send,
  Camera,
  BarChart3,
  MapPin,
  Hash,
  Plus,
  Minus
} from 'lucide-react';

interface CountItem {
  id: string;
  itemCode: string;
  itemName: string;
  location: string;
  systemQty: number;
  physicalQty: number | null;
  uom: string;
  batchNumber: string;
  serialNumber: string;
  variance: number;
  status: 'pending' | 'counted' | 'variance';
}

export default function PhysicalCountPage() {
  const nameOf = useNames();
  const [scanMode, setScanMode] = useState<'barcode' | 'manual'>('manual');
  const [barcodeInput, setBarcodeInput] = useState('');

  const [countItems, setCountItems] = useState<CountItem[]>([]);

  // The count session being worked: open (scheduled / in-progress) plans.
  const [plans, setPlans] = useState<any[]>([]);
  const [planId, setPlanId] = useState('');
  const [plan, setPlan] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const loadPlans = async () => {
    try {
      const rows = await inventoryService.getCycleCounts();
      const open = (Array.isArray(rows) ? rows : []).filter(
        (r: any) => r?.status === 'scheduled' || r?.status === 'in-progress',
      );
      setPlans(open);
      setPlanId((current) => current || (open[0]?.id ? String(open[0].id) : ''));
    } catch (err) {
      console.error('Failed to load cycle counts', err);
      setPlans([]);
    }
  };

  const loadCounts = async (id = planId) => {
    if (!id) {
      setPlan(null);
      setCountItems([]);
      return;
    }
    try {
      const data = await inventoryService.getCycleCount(id);
      setPlan(data);
      setCountItems(
        (data?.items ?? []).map((i: any) => {
          const systemQty = Number(i.systemQuantity) || 0;
          const physicalQty = i.actualQuantity != null ? Number(i.actualQuantity) : null;
          const variance = physicalQty !== null ? physicalQty - systemQty : 0;
          return {
            id: i.itemId,
            itemCode: i.itemCode ?? '-',
            itemName: i.itemName ?? '-',
            location: data?.warehouse || '-',
            systemQty,
            physicalQty,
            uom: '',
            batchNumber: '',
            serialNumber: '',
            variance,
            status: physicalQty === null ? 'pending' : variance === 0 ? 'counted' : 'variance',
          } as CountItem;
        }),
      );
    } catch (err) {
      console.error('Failed to load the count', err);
      setPlan(null);
      setCountItems([]);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  useEffect(() => {
    loadCounts(planId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId]);

  const recorded = () =>
    countItems
      .filter((i) => i.physicalQty !== null)
      .map((i) => ({ itemId: String(i.id), actualQty: Number(i.physicalQty) }));

  const apiError = (err: unknown) =>
    (err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : 'The request failed');

  const saveProgress = async () => {
    if (!planId) return;
    setSaving(true);
    setMessage(null);
    try {
      await inventoryService.saveCycleCountItems(planId, recorded());
      setMessage({ kind: 'ok', text: 'Count progress saved.' });
      await loadCounts();
    } catch (err) {
      setMessage({ kind: 'error', text: apiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const submitCount = async () => {
    if (!planId) return;
    const pending = countItems.filter((i) => i.physicalQty === null).length;
    if (pending > 0 && !confirm(`${pending} item(s) are not counted yet and will be left as they are. Submit the count?`)) {
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await inventoryService.completeCycleCount(planId, recorded());
      setMessage({
        kind: 'ok',
        text: 'Count submitted. Any variances were raised as a cycle count adjustment for approval (Variance Analysis).',
      });
      setPlanId('');
      await loadPlans();
    } catch (err) {
      setMessage({ kind: 'error', text: apiError(err) });
    } finally {
      setSaving(false);
    }
  };

  const updatePhysicalQty = (id: string, qty: number) => {
    setCountItems(prev =>
      prev.map(item => {
        if (item.id === id) {
          const variance = qty - item.systemQty;
          const status = variance === 0 ? 'counted' : 'variance';
          return { ...item, physicalQty: qty, variance, status };
        }
        return item;
      })
    );
  };

  const incrementQty = (id: string) => {
    const item = countItems.find(i => i.id === id);
    if (item) {
      updatePhysicalQty(id, (item.physicalQty || 0) + 1);
    }
  };

  const decrementQty = (id: string) => {
    const item = countItems.find(i => i.id === id);
    if (item && (item.physicalQty || 0) > 0) {
      updatePhysicalQty(id, (item.physicalQty || 0) - 1);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      case 'counted':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'variance':
        return 'text-red-600 bg-red-50 border-red-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const totalItems = countItems.length;
  const countedItems = countItems.filter(item => item.status !== 'pending').length;
  const varianceItems = countItems.filter(item => item.status === 'variance').length;
  const completionRate = totalItems > 0 ? (countedItems / totalItems) * 100 : 0;

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Physical Count{plan?.countNumber ? ` - ${plan.countNumber}` : ''}</span>
          </h1>
          <p className="text-gray-600 mt-1">
            {plan ? `${plan.warehouse || '-'}${plan.zone ? ` - ${plan.zone}` : ''} | Assigned to: ${nameOf(plan.assignedTo) || '-'}` : 'No open count selected'}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <select
            aria-label="Count session"
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            {plans.length === 0 && <option value="">No open counts</option>}
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.countNumber} - {p.title || p.warehouse}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={saveProgress} disabled={saving || !planId}>
            <Save />
            <span>Save Progress</span>
          </Button>
          <Button onClick={submitCount} disabled={saving || !planId}>
            <Send />
            <span>Submit Count</span>
          </Button>
        </div>
      </div>

      {message && (
        <div className={`rounded-lg border p-3 text-sm ${message.kind === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          {message.text}
        </div>
      )}

      {/* Progress Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalItems}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Items</div>
          <div className="text-xs text-gray-600 mt-1">To Count</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{countedItems}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Items Counted</div>
          <div className="text-xs text-gray-600 mt-1">{completionRate.toFixed(0)}% Complete</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{varianceItems}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Variances Found</div>
          <div className="text-xs text-gray-600 mt-1">Needs Review</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">
              {((countedItems - varianceItems) / (countedItems || 1) * 100 || 0).toFixed(0)}%
            </span>
          </div>
          <div className="text-sm font-medium text-gray-600">Accuracy Rate</div>
          <div className="text-xs text-gray-600 mt-1">Match Rate</div>
        </div>
      </div>

      {/* Scan Mode Toggle */}
      <div className="bg-white rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-900">Count Mode</h3>
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setScanMode('barcode')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                scanMode === 'barcode'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Scan className="w-4 h-4 inline mr-2" />
              Barcode Scan
            </button>
            <button
              onClick={() => setScanMode('manual')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                scanMode === 'manual'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Hash className="w-4 h-4 inline mr-2" />
              Manual Entry
            </button>
          </div>
        </div>

        {scanMode === 'barcode' && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-center space-x-3">
              <Scan className="w-5 h-5 text-blue-600" />
              <div className="flex-1">
                <input
                  type="text"
                  placeholder="Scan barcode or enter item code..."
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    const code = barcodeInput.trim().toLowerCase();
                    const hit = countItems.find((i) => (i.itemCode ?? '').toLowerCase() === code);
                    if (hit) incrementQty(hit.id);
                    setBarcodeInput('');
                  }}
                  className="w-full px-4 py-3 border-2 border-blue-300 rounded-lg text-lg"
                  autoFocus
                />
              </div>
              <Camera className="w-4 h-4 text-blue-600 cursor-pointer hover:text-blue-800" />
            </div>
            <p className="text-sm text-blue-700 mt-2">
              Scan the barcode or type the item code to quickly locate and count items
            </p>
          </div>
        )}
      </div>

      {/* Count Items Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Items to Count</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="of-table">
            <thead>
              <tr>
                <th>Item Code</th>
                <th>Item Name</th>
                <th>Location</th>
                <th>Batch/Serial</th>
                <th>System Qty</th>
                <th>Physical Count</th>
                <th>Variance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {countItems.map((item) => (
                <tr key={item.id}>
                  <td className="font-medium text-gray-900">
                    {item.itemCode}
                  </td>
                  <td className="text-gray-900">{item.itemName}</td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <MapPin className="w-4 h-4 text-gray-400" />
                      <span>{item.location}</span>
                    </div>
                  </td>
                  <td className="text-gray-600">
                    {item.batchNumber && <div className="text-xs">Batch: {item.batchNumber}</div>}
                    {item.serialNumber && <div className="text-xs">S/N: {item.serialNumber}</div>}
                    {!item.batchNumber && !item.serialNumber && <span className="text-gray-400">-</span>}
                  </td>
                  <td className="font-semibold text-gray-900">
                    {item.systemQty} {item.uom}
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => decrementQty(item.id)}
                        className="h-7 w-7"
                      >
                        <Minus />
                      </Button>
                      <input
                        type="number"
                        value={item.physicalQty ?? ''}
                        onChange={(e) => updatePhysicalQty(item.id, parseInt(e.target.value) || 0)}
                        className="h-8 w-20 text-center rounded border border-gray-300 px-2 text-sm"
                        placeholder="0"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => incrementQty(item.id)}
                        className="h-7 w-7"
                      >
                        <Plus />
                      </Button>
                      <span className="text-xs text-gray-500">{item.uom}</span>
                    </div>
                  </td>
                  <td>
                    {item.physicalQty !== null ? (
                      <span className={`font-semibold ${
                        item.variance === 0 ? 'text-green-600' :
                        item.variance > 0 ? 'text-blue-600' : 'text-red-600'
                      }`}>
                        {item.variance > 0 ? '+' : ''}{item.variance} {item.uom}
                      </span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(item.status)}`}>
                      {item.status === 'pending' && 'Pending'}
                      {item.status === 'counted' && 'Counted'}
                      {item.status === 'variance' && 'Variance'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Instructions */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h4 className="font-semibold text-blue-900 mb-2">Counting Instructions:</h4>
        <ul className="text-sm text-blue-700 space-y-1 list-disc list-inside">
          <li>Count all items in the assigned zone carefully</li>
          <li>Enter the physical quantity for each item</li>
          <li>Verify batch/serial numbers match the system records</li>
          <li>Note any damaged or expired items in comments</li>
          <li>Save progress regularly to avoid data loss</li>
          <li>Submit the count once all items are verified</li>
        </ul>
      </div>
    </div>
  );
}
