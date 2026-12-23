'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Download,
  Eye,
  Package,
  PackagePlus,
  Pause,
  Play,
  Plus,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { exportToCsv } from '@/lib/export';
import {
  Kit,
  KittingAction,
  KittingOrder,
  KittingOrderType,
  kittingService,
} from '@/services/kitting.service';
import { apiErrorMessage } from '@/services/warehouse-task.service';
import { stockLocationService, WarehouseOption } from '@/services/stock-location.service';

const statusColor: Record<string, string> = {
  completed: 'text-green-600 bg-green-50 border-green-200',
  'in-progress': 'text-blue-600 bg-blue-50 border-blue-200',
  pending: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  'on-hold': 'text-red-600 bg-red-50 border-red-200',
  cancelled: 'text-gray-600 bg-gray-50 border-gray-200',
};
const priorityColor: Record<string, string> = {
  urgent: 'text-red-600 bg-red-50 border-red-200',
  high: 'text-orange-600 bg-orange-50 border-orange-200',
  normal: 'text-gray-600 bg-gray-50 border-gray-200',
};
const day = (d: string | null) => (d ? String(d).slice(0, 10) : '-');

type NewOrder = {
  kitId: string;
  quantityOrdered: string;
  priority: string;
  warehouse: string;
  handledBy: string;
  expectedDate: string;
  reason: string;
};

/** Assembly or disassembly orders: list, create, view and move through their lifecycle. */
export default function KittingOrders({ type }: { type: KittingOrderType }) {
  const { toast } = useToast();
  const isAssembly = type === 'assembly';
  const [orders, setOrders] = useState<KittingOrder[]>([]);
  const [kits, setKits] = useState<Kit[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');
  const [viewing, setViewing] = useState<KittingOrder | null>(null);
  const [creating, setCreating] = useState<NewOrder | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, k, w] = await Promise.all([
        kittingService.orders(type),
        kittingService.kits(),
        stockLocationService.warehouses().catch(() => [] as WarehouseOption[]),
      ]);
      setOrders(o);
      setKits(k);
      setWarehouses(w);
    } catch (err) {
      setError(apiErrorMessage(err, `Failed to load ${type} orders`));
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      orders.filter((o) => {
        const q = searchQuery.toLowerCase();
        return (
          (!q || (o.orderNumber ?? '').toLowerCase().includes(q) || (o.kitName ?? '').toLowerCase().includes(q)) &&
          (selectedStatus === 'all' || o.status === selectedStatus) &&
          (selectedPriority === 'all' || o.priority === selectedPriority)
        );
      }),
    [orders, searchQuery, selectedStatus, selectedPriority],
  );

  const today = new Date().toISOString().slice(0, 10);
  const stats = [
    { label: `Total ${isAssembly ? 'Assemblies' : 'Disassemblies'}`, value: orders.length, icon: Package, c: 'blue' },
    { label: 'Pending', value: orders.filter((o) => o.status === 'pending').length, icon: Clock, c: 'yellow' },
    { label: 'Completed Today', value: orders.filter((o) => o.status === 'completed' && day(o.completionDate) === today).length, icon: CheckCircle, c: 'green' },
    { label: 'Urgent Open', value: orders.filter((o) => o.priority === 'urgent' && !['completed', 'cancelled'].includes(o.status)).length, icon: AlertCircle, c: 'red' },
  ];

  const handleTransition = async (o: KittingOrder, action: KittingAction, label: string) => {
    let quantityDone: number | undefined;
    if (action === 'complete') {
      const answer = window.prompt(`Quantity ${isAssembly ? 'assembled' : 'disassembled'} (of ${o.quantityOrdered})`, String(o.quantityOrdered));
      if (answer === null) return;
      quantityDone = Number(answer);
    }
    if (action === 'cancel' && !window.confirm(`Cancel ${o.orderNumber}?`)) return;
    setBusy(o.id);
    try {
      const updated = await kittingService.transition(o.id, action, quantityDone);
      toast({ title: `${o.orderNumber} ${label}`, variant: 'success' });
      if (viewing?.id === o.id) setViewing(updated);
      await load();
    } catch (err) {
      toast({ title: `Could not update ${o.orderNumber}`, description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creating) return;
    const kit = kits.find((k) => k.id === creating.kitId);
    const qty = Number(creating.quantityOrdered);
    if (!kit || !(qty > 0)) {
      toast({ title: 'Choose a kit and a quantity', variant: 'destructive' });
      return;
    }
    setBusy('create');
    try {
      const o = await kittingService.createOrder(type, {
        kitNumber: kit.kitNumber,
        kitName: kit.kitName,
        quantityOrdered: qty,
        priority: creating.priority,
        warehouse: creating.warehouse || undefined,
        handledBy: creating.handledBy || undefined,
        expectedDate: creating.expectedDate || undefined,
        reason: creating.reason || undefined,
      });
      toast({ title: `${o.orderNumber} created`, variant: 'success' });
      setCreating(null);
      await load();
    } catch (err) {
      toast({ title: 'Could not create the order', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const handleExport = () =>
    exportToCsv(
      `${type}-orders`,
      filtered.map((o) => ({
        order: o.orderNumber,
        date: day(o.orderDate),
        kit: o.kitNumber,
        kitName: o.kitName,
        ordered: o.quantityOrdered,
        done: o.quantityDone,
        handledBy: o.handledBy,
        warehouse: o.warehouse,
        priority: o.priority,
        status: o.status,
        expected: day(o.expectedDate),
      })),
    );

  const actionButtons = (o: KittingOrder) => (
    <>
      {(o.status === 'pending' || o.status === 'on-hold') && (
        <Button
          variant="outline"
          onClick={() => handleTransition(o, 'start', isAssembly ? 'approved' : 'started')}
          disabled={busy === o.id}
        >
          {isAssembly ? <CheckCircle className="w-4 h-4" /> : <Undo2 className="w-4 h-4" />}
          {o.status === 'on-hold' ? 'Resume' : isAssembly ? 'Approve' : 'Revert'}
        </Button>
      )}
      {o.status === 'in-progress' && (
        <Button
          variant="outline"
          onClick={() => handleTransition(o, 'complete', 'completed')}
          disabled={busy === o.id}
        >
          <Play /> Complete
        </Button>
      )}
      {(o.status === 'pending' || o.status === 'in-progress') && (
        <Button
          variant="ghost"
          onClick={() => handleTransition(o, 'hold', 'put on hold')}
          disabled={busy === o.id}
          title="Put on hold"
        >
          <Pause />
        </Button>
      )}
    </>
  );

  const Icon = isAssembly ? PackagePlus : Undo2;

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Kit {isAssembly ? 'Assembly' : 'Disassembly'} Orders</span>
          </h1>
          <p className="text-gray-600 mt-1">
            {isAssembly ? 'Assemble kits from their components and track progress' : 'Break kits back into their components'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download /> Export
          </Button>
          <button
            onClick={() => setCreating({ kitId: '', quantityOrdered: '1', priority: 'normal', warehouse: '', handledBy: '', expectedDate: '', reason: '' })}
            className={`px-4 py-2 text-white rounded-lg flex items-center gap-2 ${isAssembly ? 'bg-green-600 hover:bg-green-700' : 'bg-orange-600 hover:bg-orange-700'}`}
          >
            <Plus className="w-4 h-4" /> Create {isAssembly ? 'Assembly' : 'Disassembly'} Order
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        {stats.map((s) => (
          <div key={s.label} className={`bg-${s.c}-50 rounded-lg p-3 border border-${s.c}-200`}>
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-sm text-${s.c}-600 font-medium`}>{s.label}</p>
                <p className={`text-2xl font-bold text-${s.c}-900`}>{s.value}</p>
              </div>
              <s.icon className={`w-6 h-6 text-${s.c}-600`} />
            </div>
          </div>
        ))}
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="bg-white rounded-lg border border-gray-200 p-3 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search order or kit..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All Status</option>
          {['pending', 'in-progress', 'on-hold', 'completed', 'cancelled'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All Priority</option>
          {['normal', 'high', 'urgent'].map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        <DataGrid search={false} emptyText={null}>
          <thead>
            <tr>
              {['Order', 'Kit', 'Progress', 'Handled By', 'Expected', 'Priority', 'Status', 'Actions'].map((h) => (
                <th key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((o) => (
              <tr key={o.id}>
                <td>
                  <div className="font-medium text-gray-900">{o.orderNumber}</div>
                  <div className="text-xs text-gray-500">{day(o.orderDate)}</div>
                </td>
                <td>
                  <div className="font-medium">{o.kitName}</div>
                  <div className="text-xs text-gray-500">{o.kitNumber}</div>
                </td>
                <td>
                  {o.quantityDone} / {o.quantityOrdered}
                </td>
                <td>{o.handledBy ?? '-'}</td>
                <td>{day(o.expectedDate)}</td>
                <td>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${priorityColor[o.priority] ?? priorityColor.normal}`}>{(o.priority ?? '').toUpperCase()}</span>
                </td>
                <td>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${statusColor[o.status] ?? statusColor.cancelled}`}>
                    {(o.status ?? '').replace('-', ' ').toUpperCase()}
                  </span>
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setViewing(o)}>
                      <Eye /> View
                    </Button>
                    {actionButtons(o)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
        {!loading && filtered.length === 0 && (
          <div className="text-center py-6 text-gray-500">No {type} orders found matching your filters</div>
        )}
        {loading && <div className="text-center py-3 text-gray-500">Loading…</div>}
      </div>

      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setViewing(null)}>
          <div className="w-full max-w-lg rounded-lg bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-semibold">{viewing.orderNumber}</h2>
              <button onClick={() => setViewing(null)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {[
                ['Kit', `${viewing.kitName ?? ''} (${viewing.kitNumber ?? ''})`],
                ['Status', viewing.status],
                ['Priority', viewing.priority],
                ['Ordered', viewing.quantityOrdered],
                ['Done', viewing.quantityDone],
                ['Warehouse', viewing.warehouse ?? '-'],
                ['Handled by', viewing.handledBy ?? '-'],
                ['Order date', day(viewing.orderDate)],
                ['Started', day(viewing.startDate)],
                ['Expected', day(viewing.expectedDate)],
                ['Completed', day(viewing.completionDate)],
                ['Stock entry', viewing.stockEntryId ?? '-'],
                ['Reason', viewing.reason ?? '-'],
              ].map(([k, v]) => (
                <div key={String(k)}>
                  <dt className="text-gray-500">{k}</dt>
                  <dd className="font-medium">{String(v)}</dd>
                </div>
              ))}
            </dl>
            {(() => {
              const kit = kits.find((k) => k.kitNumber === viewing.kitNumber);
              return kit?.components?.length ? (
                <div className="mt-3">
                  <h3 className="text-sm font-semibold mb-1">Components for this order</h3>
                  <table className="of-table">
                    <tbody>
                      {(kit.components ?? []).map((c, i) => (
                        <tr key={i} className="border-t">
                          <td>{c.itemCode}</td>
                          <td>{c.itemName}</td>
                          <td className="text-right">
                            {(Number(c.quantity) * viewing.quantityOrdered) / (kit.outputQuantity || 1)} {c.uom ?? ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null;
            })()}
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              {actionButtons(viewing)}
              {!['completed', 'cancelled'].includes(viewing.status) && (
                <Button variant="outline" onClick={() => handleTransition(viewing, 'cancel', 'cancelled')} className="text-red-700">
                  Cancel order
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <form onSubmit={handleCreate} className="w-full max-w-lg rounded-lg bg-white p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">New {type} order</h2>
              <button type="button" onClick={() => setCreating(null)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block text-sm">
              Kit
              <select value={creating.kitId} onChange={(e) => setCreating({ ...creating, kitId: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="">Choose kit</option>
                {kits
                  .filter((k) => k.status === 'active')
                  .map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.kitNumber} - {k.kitName}
                    </option>
                  ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm">
                Quantity
                <input type="number" min="1" value={creating.quantityOrdered} onChange={(e) => setCreating({ ...creating, quantityOrdered: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm">
                Priority
                <select value={creating.priority} onChange={(e) => setCreating({ ...creating, priority: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label className="block text-sm">
                Warehouse (stock moves here on completion)
                <select value={creating.warehouse} onChange={(e) => setCreating({ ...creating, warehouse: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="">Select a warehouse</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.warehouseCode}>
                      {w.warehouseCode} - {w.warehouseName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Handled by
                <input value={creating.handledBy} onChange={(e) => setCreating({ ...creating, handledBy: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm">
                Expected date
                <input type="date" value={creating.expectedDate} onChange={(e) => setCreating({ ...creating, expectedDate: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
            </div>
            {!isAssembly && (
              <label className="block text-sm">
                Reason
                <input value={creating.reason} onChange={(e) => setCreating({ ...creating, reason: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setCreating(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy === 'create'}>
                Create
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
