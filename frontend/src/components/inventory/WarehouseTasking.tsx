'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle, Loader2, MapPin, Package, Play, RefreshCw, User, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  apiErrorMessage,
  BinStockRow,
  WarehouseTask,
  WarehouseTaskPriority,
  WarehouseTaskStatus,
  WarehouseTaskType,
  warehouseTaskService,
} from '@/services/warehouse-task.service';
import {
  num,
  StockLocation,
  stockLocationService,
  WarehouseOption,
} from '@/services/stock-location.service';

export type { WarehouseTask };
export type TaskType = WarehouseTaskType;
export type TaskPriority = WarehouseTaskPriority;
export type TaskStatus = WarehouseTaskStatus;

const STORAGE_TYPES = ['Bin', 'Rack', 'Shelf', 'Pallet', 'Floor'];
const OPEN: WarehouseTaskStatus[] = ['OPEN', 'ASSIGNED', 'IN_PROGRESS'];

const priorityColor: Record<WarehouseTaskPriority, string> = {
  URGENT: 'bg-red-50 border-red-300',
  HIGH: 'bg-orange-50 border-orange-300',
  MEDIUM: 'bg-yellow-50 border-yellow-200',
  LOW: 'bg-green-50 border-green-200',
};
const statusColor: Record<WarehouseTaskStatus, string> = {
  OPEN: 'bg-gray-100 text-gray-800',
  ASSIGNED: 'bg-purple-100 text-purple-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

const isToday = (d: string | null) => !!d && new Date(d).toDateString() === new Date().toDateString();

/**
 * Putaway and pick tasks of a warehouse. Putaway tasks are created when a
 * goods receipt lands in stock, with a suggested bin; confirming one moves
 * the stock into the chosen bin.
 */
export default function WarehouseTasking() {
  const { toast } = useToast();
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [typeFilter, setTypeFilter] = useState<WarehouseTaskType | ''>('');
  const [showDone, setShowDone] = useState(false);
  const [tasks, setTasks] = useState<WarehouseTask[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [binStock, setBinStock] = useState<BinStockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ task: WarehouseTask; locationId: string } | null>(null);
  const [assigning, setAssigning] = useState<{ task: WarehouseTask; name: string } | null>(null);
  const [newPick, setNewPick] = useState<{ key: string; quantity: string; priority: WarehouseTaskPriority } | null>(null);

  const fail = useCallback(
    (err: unknown, title: string) =>
      toast({ title, description: apiErrorMessage(err), variant: 'destructive' }),
    [toast],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, locs, stock] = await Promise.all([
        warehouseTaskService.list({ warehouseId: warehouseId || undefined, taskType: typeFilter || undefined }),
        warehouseId ? stockLocationService.list({ warehouseId }) : Promise.resolve([]),
        warehouseId ? warehouseTaskService.binStock({ warehouseId }) : Promise.resolve([]),
      ]);
      setTasks(list);
      setLocations(locs);
      setBinStock(stock);
    } catch (err) {
      fail(err, 'Could not load warehouse tasks');
    } finally {
      setLoading(false);
    }
  }, [warehouseId, typeFilter, fail]);

  useEffect(() => {
    stockLocationService
      .warehouses()
      .then((w) => {
        setWarehouses(w);
        if (w.length === 1) setWarehouseId(w[0].id);
      })
      .catch((err) => fail(err, 'Could not load warehouses'));
    // Receipts posted while nobody was looking get their tasks now.
    warehouseTaskService.syncPutaway().catch(() => undefined);
  }, [fail]);

  useEffect(() => {
    load();
  }, [load]);

  const locationCode = (id: string | null) => locations.find((l) => l.id === id)?.locationCode ?? '';

  const run = async (id: string, label: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    try {
      await fn();
      toast({ title: label, variant: 'success' });
      await load();
    } catch (err) {
      fail(err, `${label} failed`);
    } finally {
      setBusy(null);
    }
  };

  const handleSync = () =>
    run('sync', 'Putaway tasks updated', async () => {
      const { created } = await warehouseTaskService.syncPutaway();
      if (created) toast({ title: `${created} new putaway task(s) from goods receipts` });
    });

  const openConfirm = async (task: WarehouseTask) => {
    let locationId = task.taskType === 'PICK' ? task.fromLocationId ?? '' : task.suggestedLocationId ?? '';
    if (task.taskType === 'PUTAWAY') {
      try {
        const s = await warehouseTaskService.suggestion(task.id);
        if (s) locationId = s.locationId;
      } catch {
        // keep the stored suggestion
      }
    }
    if (!warehouseId) setWarehouseId(task.warehouseId);
    setConfirming({ task, locationId });
  };

  const handleConfirm = () => {
    if (!confirming) return;
    const { task, locationId } = confirming;
    return run(task.id, `Task ${task.taskNumber} confirmed`, async () => {
      await warehouseTaskService.confirm(task.id, { locationId: locationId || undefined });
      setConfirming(null);
    });
  };

  const handleAssign = () => {
    if (!assigning?.name.trim()) return;
    const { task, name } = assigning;
    return run(task.id, `Task ${task.taskNumber} assigned to ${name}`, async () => {
      await warehouseTaskService.assign(task.id, name.trim());
      setAssigning(null);
    });
  };

  const pickableItems = useMemo(() => {
    const byItem = new Map<string, BinStockRow & { total: number }>();
    for (const r of binStock) {
      const loc = locations.find((l) => l.id === r.locationId);
      if (!loc || !STORAGE_TYPES.includes(loc.locationType)) continue;
      const prev = byItem.get(r.itemId);
      byItem.set(r.itemId, { ...r, total: (prev?.total ?? 0) + num(r.quantity) });
    }
    return [...byItem.values()];
  }, [binStock, locations]);

  const handleCreatePick = () => {
    if (!newPick || !warehouseId) return;
    const item = pickableItems.find((i) => i.itemId === newPick.key);
    const quantity = Number(newPick.quantity);
    if (!item || !(quantity > 0)) {
      toast({ title: 'Choose an item and a quantity', variant: 'destructive' });
      return;
    }
    return run('new-pick', 'Pick task created', async () => {
      await warehouseTaskService.create({
        taskType: 'PICK',
        warehouseId,
        itemId: item.itemId,
        itemCode: item.itemCode ?? undefined,
        itemName: item.itemName ?? undefined,
        uom: item.uom ?? undefined,
        quantity,
        priority: newPick.priority,
      });
      setNewPick(null);
    });
  };

  const visible = tasks.filter((t) => showDone || OPEN.includes(t.status));
  const now = Date.now();
  const stats = [
    { label: 'Open', count: tasks.filter((t) => t.status === 'OPEN' || t.status === 'ASSIGNED').length, color: 'text-gray-700' },
    { label: 'In Progress', count: tasks.filter((t) => t.status === 'IN_PROGRESS').length, color: 'text-blue-600' },
    { label: 'Completed Today', count: tasks.filter((t) => t.status === 'COMPLETED' && isToday(t.completedAt)).length, color: 'text-green-600' },
    {
      label: 'Overdue',
      count: tasks.filter((t) => OPEN.includes(t.status) && t.dueAt && new Date(t.dueAt).getTime() < now).length,
      color: 'text-red-600',
    },
  ];

  const confirmChoices = confirming
    ? confirming.task.taskType === 'PICK'
      ? binStock
          .filter((r) => r.itemId === confirming.task.itemId && num(r.quantity) > 0)
          .map((r) => ({ id: r.locationId, label: `${locationCode(r.locationId) || r.locationId} (holds ${num(r.quantity)})` }))
      : locations
          .filter((l) => STORAGE_TYPES.includes(l.locationType) && l.status === 'Active')
          .map((l) => {
            const free = l.maxCapacity == null ? null : num(l.maxCapacity) - num(l.currentCapacity);
            return {
              id: l.id,
              label: `${l.locationCode}${l.zone ? ` - zone ${l.zone}` : ''}${free == null ? '' : ` (free ${free})`}`,
            };
          })
    : [];

  return (
    <div className="w-full h-full bg-gradient-to-br from-gray-50 via-orange-50 to-amber-50 p-3">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-1">Warehouse Task Management</h1>
          <p className="text-gray-600">Putaway of received goods and picking from bins</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            aria-label="Warehouse"
          >
            <option value="">All warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.warehouseCode} - {w.warehouseName}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as WarehouseTaskType | '')}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            aria-label="Task type"
          >
            <option value="">All tasks</option>
            <option value="PUTAWAY">Putaway</option>
            <option value="PICK">Pick</option>
          </select>
          <label className="flex items-center gap-1 text-sm text-gray-700">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            Show finished
          </label>
          <button
            onClick={handleSync}
            disabled={busy === 'sync'}
            className="flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50"
          >
            <RefreshCw className={`h-4 w-4 ${busy === 'sync' ? 'animate-spin' : ''}`} /> Pull receipts
          </button>
          <button
            onClick={() => setNewPick({ key: '', quantity: '', priority: 'MEDIUM' })}
            disabled={!warehouseId}
            title={warehouseId ? 'Create a pick task' : 'Choose a warehouse first'}
            className="flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-2 text-sm text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Package className="h-4 w-4" /> New pick task
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-xl shadow p-3 border border-gray-200">
            <p className="text-sm text-gray-600 mb-1">{s.label}</p>
            <p className={`text-3xl font-bold ${s.color}`}>{s.count}</p>
          </div>
        ))}
      </div>

      {newPick && (
        <div className="mb-3 rounded-xl border border-orange-200 bg-white p-3 shadow">
          <h3 className="mb-2 font-semibold text-gray-900">New pick task</h3>
          {pickableItems.length === 0 ? (
            <p className="text-sm text-gray-600">No item is stored in a bin of this warehouse yet.</p>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <select
                value={newPick.key}
                onChange={(e) => setNewPick({ ...newPick, key: e.target.value })}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                aria-label="Item"
              >
                <option value="">Choose item</option>
                {pickableItems.map((i) => (
                  <option key={i.itemId} value={i.itemId}>
                    {i.itemCode ?? i.itemId} {i.itemName ? `- ${i.itemName}` : ''} ({i.total} in bins)
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                value={newPick.quantity}
                onChange={(e) => setNewPick({ ...newPick, quantity: e.target.value })}
                placeholder="Quantity"
                className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <select
                value={newPick.priority}
                onChange={(e) => setNewPick({ ...newPick, priority: e.target.value as WarehouseTaskPriority })}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                aria-label="Priority"
              >
                {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as WarehouseTaskPriority[]).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                onClick={handleCreatePick}
                disabled={busy === 'new-pick'}
                className="rounded-lg bg-orange-600 px-3 py-2 text-sm text-white hover:bg-orange-700"
              >
                Create
              </button>
            </div>
          )}
          <button onClick={() => setNewPick(null)} className="mt-2 text-sm text-gray-600 hover:underline">
            Close
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl shadow border border-gray-200 p-3">
        <h2 className="text-xl font-bold text-gray-900 mb-3">{showDone ? 'All Tasks' : 'Active Tasks'}</h2>
        {loading ? (
          <div className="flex items-center gap-2 p-3 text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading tasks...
          </div>
        ) : visible.length === 0 ? (
          <p className="p-3 text-sm text-gray-600">
            No tasks. Putaway tasks appear here when a goods receipt is posted to inventory.
          </p>
        ) : (
          <div className="space-y-2">
            {visible.map((task) => {
              const Icon = task.taskType === 'PICK' ? Package : MapPin;
              const open = OPEN.includes(task.status);
              const overdue = open && task.dueAt && new Date(task.dueAt).getTime() < now;
              return (
                <div key={task.id} className={`rounded-lg p-3 border-2 ${priorityColor[task.priority]}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-3">
                      <Icon className="w-6 h-6 text-gray-700" />
                      <div>
                        <h3 className="font-semibold text-gray-900">
                          {task.taskNumber} - {task.itemName ?? task.itemCode ?? task.itemId}
                        </h3>
                        <p className="text-sm text-gray-600">
                          SKU: {task.itemCode ?? task.itemId} - Qty: {num(task.quantity)} {task.uom ?? ''}
                          {task.sourceReference ? ` - from ${task.sourceType} ${task.sourceReference}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusColor[task.status]}`}>
                        {(task.status ?? '').replace('_', ' ')}
                      </span>
                      <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        {task.taskType}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
                    <div>
                      <p className="text-gray-600">From</p>
                      <p className="font-semibold text-gray-900">{task.fromLocationCode ?? 'Unbinned'}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">{task.status === 'COMPLETED' ? 'To' : task.taskType === 'PICK' ? 'To' : 'Suggested bin'}</p>
                      <p className="font-semibold text-gray-900">
                        {task.toLocationCode ?? task.suggestedLocationCode ?? '-'}
                      </p>
                      {open && task.taskType === 'PUTAWAY' && task.suggestionReason && (
                        <p className="text-xs text-gray-500">{task.suggestionReason}</p>
                      )}
                    </div>
                    <div>
                      <p className="text-gray-600">Due</p>
                      <p className={`font-semibold ${overdue ? 'text-red-600' : 'text-orange-600'}`}>
                        {task.dueAt ? dateTimeText(task.dueAt) : '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-600">Assigned To</p>
                      <p className="font-semibold text-gray-900">{task.assignedTo ?? '-'}</p>
                    </div>
                    {task.completedAt && (
                      <div>
                        <p className="text-gray-600">Completed</p>
                        <p className="font-semibold text-gray-900">{dateTimeText(task.completedAt)}</p>
                      </div>
                    )}
                  </div>

                  {open && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        onClick={() => setAssigning({ task, name: task.assignedTo ?? '' })}
                        className="flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50"
                      >
                        <User className="h-4 w-4" /> Assign
                      </button>
                      {task.status !== 'IN_PROGRESS' && (
                        <button
                          onClick={() => run(task.id, `Task ${task.taskNumber} started`, () => warehouseTaskService.start(task.id))}
                          disabled={busy === task.id}
                          className="flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50"
                        >
                          <Play className="h-4 w-4" /> Start
                        </button>
                      )}
                      <button
                        onClick={() => openConfirm(task)}
                        disabled={busy === task.id}
                        className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-1.5 text-sm text-white hover:bg-green-700"
                      >
                        <CheckCircle className="h-4 w-4" /> Confirm
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Cancel task ${task.taskNumber}?`)) {
                            run(task.id, `Task ${task.taskNumber} cancelled`, () => warehouseTaskService.cancel(task.id));
                          }
                        }}
                        disabled={busy === task.id}
                        className="flex items-center gap-1 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
                      >
                        <X className="h-4 w-4" /> Cancel
                      </button>
                    </div>
                  )}

                  {assigning?.task.id === task.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        value={assigning.name}
                        onChange={(e) => setAssigning({ task, name: e.target.value })}
                        placeholder="Assign to (user name)"
                        className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                      />
                      <button onClick={handleAssign} className="rounded-lg bg-purple-600 px-3 py-1.5 text-sm text-white hover:bg-purple-700">
                        Save
                      </button>
                      <button onClick={() => setAssigning(null)} className="text-sm text-gray-600 hover:underline">
                        Close
                      </button>
                    </div>
                  )}

                  {confirming?.task.id === task.id && (
                    <div className="mt-3 rounded-lg border border-green-200 bg-white p-2">
                      <p className="mb-2 text-sm text-gray-700">
                        {task.taskType === 'PICK'
                          ? `Pick ${num(task.quantity)} from:`
                          : `Put ${num(task.quantity)} away in (suggested bin preselected; choose another to override):`}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={confirming.locationId}
                          onChange={(e) => setConfirming({ task, locationId: e.target.value })}
                          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                          aria-label="Location"
                        >
                          <option value="">Choose location</option>
                          {confirmChoices.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={handleConfirm}
                          disabled={!confirming.locationId || busy === task.id}
                          className="rounded-lg bg-green-600 px-3 py-1.5 text-sm text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          Move stock
                        </button>
                        <button onClick={() => setConfirming(null)} className="text-sm text-gray-600 hover:underline">
                          Close
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
