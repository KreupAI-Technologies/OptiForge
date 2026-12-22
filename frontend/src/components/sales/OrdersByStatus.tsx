'use client';

import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import OrderActions from './OrderActions';
import {
  FulfilmentOrder,
  OrderStatus,
  SalesFulfilmentService,
  STAGES,
  STATUS_LABEL,
  stageIndex,
} from '@/services/sales-fulfilment.service';

const money = (n: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);
const day = (s?: string) => (s ? s.slice(0, 10) : '—');

/** Promised (or requested) delivery date that has passed on an undelivered order. */
export function isLate(o: FulfilmentOrder): boolean {
  const due = o.promisedDeliveryDate || o.requestedDeliveryDate;
  if (!due || ['delivered', 'completed', 'cancelled'].includes(o.status)) return false;
  return due.slice(0, 10) < new Date().toISOString().slice(0, 10);
}

const STATUS_TONE: Partial<Record<OrderStatus, string>> = {
  confirmed: 'bg-sky-100 text-sky-800',
  approved: 'bg-blue-100 text-blue-800',
  handover_pending: 'bg-amber-100 text-amber-800',
  handover_accepted: 'bg-blue-100 text-blue-800',
  in_production: 'bg-indigo-100 text-indigo-800',
  ready_for_dispatch: 'bg-purple-100 text-purple-800',
  shipped: 'bg-violet-100 text-violet-800',
  delivered: 'bg-green-100 text-green-800',
  completed: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-red-100 text-red-800',
};

export function StatusPill({ status }: { status: OrderStatus }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_TONE[status] ?? 'bg-gray-100 text-gray-700'}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function StageBar({ status }: { status: OrderStatus }) {
  const i = stageIndex(status);
  const pct = status === 'cancelled' ? 0 : percentOf(i + 1, STAGES.length);
  return (
    <div className="w-full bg-gray-100 rounded-full h-1.5" title={`${STATUS_LABEL[status]} (${pct}%)`}>
      <div
        className={`h-1.5 rounded-full ${status === 'cancelled' ? 'bg-red-400' : 'bg-blue-600'}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/**
 * One Sales > Orders status page: the real orders in the given statuses with
 * the fulfilment steps they can take next.
 */
export default function OrdersByStatus({
  title,
  subtitle,
  statuses,
  emptyText,
  showShipping = false,
  renderDetail,
}: {
  title: string;
  subtitle: string;
  statuses: OrderStatus[];
  emptyText: string;
  showShipping?: boolean;
  renderDetail?: (o: FulfilmentOrder) => React.ReactNode;
}) {
  const [orders, setOrders] = useState<FulfilmentOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | OrderStatus>('all');
  const key = statuses.join(',');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOrders(await SalesFulfilmentService.list(key.split(',') as OrderStatus[]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load orders');
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(
      (o) =>
        (status === 'all' || o.status === status) &&
        (!q ||
          [o.orderNumber, o.customerName, o.poNumber, o.trackingNumber, o.carrier]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [orders, search, status]);

  // An order that moved out of this page's statuses leaves the list.
  const changed = (o: FulfilmentOrder) =>
    setOrders((list) =>
      statuses.includes(o.status) ? list.map((x) => (x.id === o.id ? o : x)) : list.filter((x) => x.id !== o.id),
    );

  const total = orders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
  const late = orders.filter(isLate).length;

  const exportRows = () =>
    exportToCsv(
      `${title.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}`,
      visible.map((o) => ({
        order: o.orderNumber,
        date: day(o.orderDate),
        customer: o.customerName,
        customerPo: o.poNumber ?? '',
        status: STATUS_LABEL[o.status],
        promised: day(o.promisedDeliveryDate || o.requestedDeliveryDate),
        delivered: day(o.actualDeliveryDate),
        carrier: o.carrier ?? '',
        tracking: o.trackingNumber ?? '',
        amount: o.totalAmount,
        currency: o.currency,
      })),
    );

  return (
    <div className="w-full px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.history.back()}
            aria-label="Back"
            className="p-2 rounded-lg hover:bg-gray-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
            <p className="text-sm text-gray-600">{subtitle}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={load}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button
            type="button"
            onClick={exportRows}
            disabled={!visible.length}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Orders</p>
          <p className="text-2xl font-bold">{orders.length}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Order value</p>
          <p className="text-2xl font-bold">{money(total)}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Past promised date</p>
          <p className={`text-2xl font-bold ${late ? 'text-red-600' : ''}`}>{late}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order, customer, PO, tracking…"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
        {statuses.length > 1 && (
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'all' | OrderStatus)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="all">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
      {loading ? (
        <div className="p-6 text-gray-500 text-sm">Loading orders…</div>
      ) : !visible.length ? (
        <div className="p-6 text-gray-500 text-sm bg-white border rounded-lg">{emptyText}</div>
      ) : (
        <div className="space-y-3">
          {visible.map((o) => (
            <div key={o.id} className="bg-white border rounded-lg p-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div className="space-y-1 min-w-[240px] flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-900">{o.orderNumber}</span>
                    <StatusPill status={o.status} />
                    {isLate(o) && <span className="px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700">Late</span>}
                  </div>
                  <p className="text-sm text-gray-700">
                    {o.customerName}
                    {o.poNumber ? ` · PO ${o.poNumber}` : ''}
                  </p>
                  <p className="text-xs text-gray-500">
                    Ordered {day(o.orderDate)} · Promised {day(o.promisedDeliveryDate || o.requestedDeliveryDate)}
                    {o.actualDeliveryDate ? ` · Delivered ${day(o.actualDeliveryDate)}` : ''} · {(o.items ?? []).length} line
                    {(o.items ?? []).length === 1 ? '' : 's'}
                  </p>
                  {showShipping && (o.carrier || o.trackingNumber) && (
                    <p className="text-xs text-gray-600">
                      {o.carrier ?? 'Carrier not given'}
                      {o.trackingNumber ? ` · Tracking ${o.trackingNumber}` : ''}
                      {o.shippedAt ? ` · Shipped ${day(o.shippedAt)}` : ''}
                    </p>
                  )}
                  {o.cancellationReason && <p className="text-xs text-red-600">Cancelled: {o.cancellationReason}</p>}
                  <div className="pt-1 max-w-sm">
                    <StageBar status={o.status} />
                  </div>
                  {renderDetail?.(o)}
                </div>
                <div className="text-right space-y-2">
                  <p className="text-lg font-bold text-gray-900">{money(o.totalAmount, o.currency)}</p>
                  <OrderActions order={o} onChanged={changed} compact />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
