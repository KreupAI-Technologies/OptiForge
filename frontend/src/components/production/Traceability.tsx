'use client';

import { Button } from '@/components/ui/button';
import React, { useMemo, useState } from 'react';
import { GitBranch, Download, RefreshCw, Search, Printer } from 'lucide-react';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { LoadState, StatusBadge, fmtDate, fmtNum, useApiList } from './advanced/shared';

/**
 * Traceability built from real records: a work order, the shop-floor
 * operations booked against it (genealogy), the inventory batches of its
 * item, and the inspections of that item. GAP-23.
 */
export default function Traceability() {
  const orders = useApiList(() => api.getWorkOrders());
  const entries = useApiList(() => api.getShopFloorEntries());
  const batches = useApiList(() => api.getBatches());
  const inspections = useApiList(() => api.getInspections());
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = orders.items as any[];
    if (!q) return list.slice(0, 25);
    const batchItems = new Set(
      (batches.items as any[]).filter((b) => String(b.batchNumber ?? '').toLowerCase().includes(q) || String(b.lotNumber ?? '').toLowerCase().includes(q)).map((b) => b.itemId),
    );
    return list.filter(
      (w) =>
        [w.workOrderNumber, w.itemCode, w.itemName, w.salesOrderNumber, w.jobNumber].some((v) => String(v ?? '').toLowerCase().includes(q)) ||
        batchItems.has(w.itemId),
    );
  }, [orders.items, batches.items, query]);

  const selected = (orders.items as any[]).find((w) => w.id === selectedId) ?? null;
  const genealogy = useMemo(
    () =>
      selected
        ? (entries.items as any[])
            .filter((e) => e.workOrderId === selected.id || e.workOrderNumber === selected.workOrderNumber)
            .sort((a, b) => Number(a.operationSequence ?? 0) - Number(b.operationSequence ?? 0))
        : [],
    [entries.items, selected],
  );
  const itemBatches = selected ? (batches.items as any[]).filter((b) => b.itemId === selected.itemId || b.itemCode === selected.itemCode) : [];
  const itemInspections = selected ? (inspections.items as any[]).filter((i) => i.itemCode === selected.itemCode) : [];

  const handleRefresh = () => {
    orders.reload();
    entries.reload();
    batches.reload();
    inspections.reload();
  };

  const handleExport = () => {
    if (!selected) return;
    exportToCsv(`traceability-${selected.workOrderNumber}`, genealogy, [
      { key: 'operationSequence', label: 'Seq' },
      { key: 'operationName', label: 'Operation' },
      { key: 'workCenterName', label: 'Work centre' },
      { key: 'operatorName', label: 'Operator' },
      { key: 'startTime', label: 'Start' },
      { key: 'endTime', label: 'End' },
      { key: 'completedQuantity', label: 'Completed' },
      { key: 'rejectedQuantity', label: 'Rejected' },
      { key: 'status', label: 'Status' },
    ]);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 border border-gray-200 bg-white">
        <div className="flex items-center gap-3">
          <GitBranch className="h-5 w-5" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Traceability</h1>
            <p className="text-gray-600">Work order genealogy, batches and inspections</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={handleRefresh} aria-label="Refresh">
            <RefreshCw />
          </Button>
          <Button variant="ghost" onClick={handleExport} disabled={!selected}>
            <Download /> Export
          </Button>
          <Button variant="ghost" onClick={printCurrentView} disabled={!selected}>
            <Printer /> Print
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search work order, item, sales order, batch or lot number"
          className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-white p-2">
          <LoadState loading={orders.loading} error={orders.error} empty={!matches.length} emptyText="No matching work orders." />
          <ul className="max-h-[480px] space-y-1 overflow-y-auto">
            {matches.map((w: any) => (
              <li key={w.id}>
                <button
                  onClick={() => setSelectedId(w.id)}
                  className={`w-full rounded p-2 text-left text-sm ${selectedId === w.id ? 'bg-slate-100' : 'hover:bg-gray-50'}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{w.workOrderNumber}</span>
                    <StatusBadge status={w.status} />
                  </div>
                  <p className="text-xs text-gray-500">{w.itemName}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 lg:col-span-2">
          {!selected ? (
            <div className="rounded-lg border border-dashed border-gray-300 p-3 text-center text-sm text-gray-500">Pick a work order to trace it.</div>
          ) : (
            <>
              <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
                <p className="text-base font-semibold">{selected.workOrderNumber} · {selected.itemName}</p>
                <p className="text-gray-600">
                  Item {selected.itemCode} · Qty {fmtNum(selected.producedQuantity)} / {fmtNum(selected.plannedQuantity)} {selected.uom} · Sales order {selected.salesOrderNumber ?? '—'} · Customer {selected.customerName ?? '—'}
                </p>
              </div>
              <div className="rounded-lg border border-gray-200 bg-white p-3">
                <h3 className="mb-2 font-semibold">Manufacturing steps</h3>
                {genealogy.length === 0 ? (
                  <p className="text-sm text-gray-500">No shop-floor operations booked against this work order.</p>
                ) : (
                  <ol className="space-y-2 text-sm">
                    {genealogy.map((e: any) => (
                      <li key={e.id} className="flex items-center justify-between border-l-2 border-slate-400 pl-3">
                        <span>
                          {e.operationSequence ?? '•'}. {e.operationName ?? e.activityType} — {e.workCenterName ?? '—'} · {e.operatorName ?? '—'} · {fmtDate(e.startTime)}
                        </span>
                        <StatusBadge status={e.status} />
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
                  <h3 className="mb-2 font-semibold">Batches of this item</h3>
                  {itemBatches.length === 0 ? <p className="text-gray-500">None recorded.</p> : itemBatches.map((b: any) => (
                    <p key={b.id}>{b.batchNumber} {b.lotNumber ? `(lot ${b.lotNumber})` : ''} · mfd {fmtDate(b.manufacturingDate)} · <StatusBadge status={b.status} /></p>
                  ))}
                </div>
                <div className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
                  <h3 className="mb-2 font-semibold">Inspections of this item</h3>
                  {itemInspections.length === 0 ? <p className="text-gray-500">None recorded.</p> : itemInspections.map((i: any) => (
                    <p key={i.id}>{i.inspectionNumber} · {i.inspectionType} · <StatusBadge status={i.result ?? i.status} /></p>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
