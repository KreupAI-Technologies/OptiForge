'use client';

import React from 'react';
import { AlertTriangle, ArrowRight, Factory, Package, Truck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { InboundSupplier, OutboundShipment, SupplyFlowView } from './supply-chain-insights';
import { companyCurrency } from '@/lib/currency';

/**
 * Supply chain flow from recorded documents: open purchase orders by
 * supplier (inbound) and open logistics shipments (outbound). Recorded
 * documents carry no map coordinates, so this is a flow board, not a map.
 */

export interface SupplyChainMapProps {
  flow: SupplyFlowView;
  loading?: boolean;
  currency?: string;
  onSupplierClick?: (supplier: InboundSupplier) => void;
  onShipmentClick?: (shipment: OutboundShipment) => void;
}

export function SupplyChainMap({ flow, loading = false, currency = companyCurrency(), onSupplierClick, onShipmentClick }: SupplyChainMapProps) {
  const money = (v: number) => v.toLocaleString(undefined, { style: 'currency', currency, maximumFractionDigits: 0 });
  const { totals } = flow;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="w-4 h-4 text-blue-600" />
          Supply Chain Flow
        </CardTitle>
        <p className="text-xs text-gray-500">
          {totals.openPOs} open purchase order{totals.openPOs === 1 ? '' : 's'} ({money(totals.openValue)}), {totals.latePOs} past delivery date ·{' '}
          {totals.inTransit} shipment{totals.inTransit === 1 ? '' : 's'} on the road, {totals.lateShipments} late
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-2 items-start">
          <div>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-1.5">
              <Package className="w-4 h-4" /> Inbound from suppliers
            </p>
            {(flow.inbound ?? []).length === 0 && (
              <p className="text-sm text-gray-500">{loading ? 'Loading purchase orders…' : 'No open purchase orders.'}</p>
            )}
            <div className="space-y-1.5">
              {(flow.inbound ?? []).map((s) => (
                <button
                  key={s.vendor}
                  type="button"
                  onClick={() => onSupplierClick?.(s)}
                  className={`w-full text-left rounded-lg border p-2 text-sm ${s.late ? 'border-red-200 bg-red-50 dark:bg-red-900/20' : 'border-gray-200 dark:border-gray-700'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-gray-900 dark:text-white">{s.vendor}</span>
                    <span className="text-xs text-gray-500">{money(s.openValue)}</span>
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 flex flex-wrap gap-x-3">
                    <span>{s.openOrders} open PO{s.openOrders === 1 ? '' : 's'}</span>
                    {s.late > 0 && (
                      <span className="text-red-600 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> {s.late} late
                      </span>
                    )}
                    {s.nextDue && <span>next due {s.nextDue}</span>}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="hidden lg:flex flex-col items-center justify-center gap-2 pt-3 text-gray-500">
            <ArrowRight className="w-4 h-4" />
            <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-center">
              <Factory className="w-4 h-4 mx-auto text-indigo-600" />
              <p className="text-xs mt-1">Plant</p>
            </div>
            <ArrowRight className="w-4 h-4" />
          </div>

          <div>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2 flex items-center gap-1.5">
              <Truck className="w-4 h-4" /> Outbound to customers
            </p>
            {(flow.outboundByStatus ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(flow.outboundByStatus ?? []).map((s) => (
                  <span key={s.status} className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-xs">
                    {s.status}: {s.count}
                  </span>
                ))}
              </div>
            )}
            {(flow.outbound ?? []).length === 0 && (
              <p className="text-sm text-gray-500">{loading ? 'Loading shipments…' : 'No open shipments.'}</p>
            )}
            <div className="space-y-1.5">
              {(flow.outbound ?? []).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onShipmentClick?.(s)}
                  className={`w-full text-left rounded-lg border p-2 text-sm ${s.late ? 'border-red-200 bg-red-50 dark:bg-red-900/20' : 'border-gray-200 dark:border-gray-700'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-gray-900 dark:text-white">{s.number}</span>
                    <span className="text-xs text-gray-500">{s.status}</span>
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 flex flex-wrap gap-x-3">
                    <span>{s.customer}</span>
                    <span>{s.destination}</span>
                    <span className={s.late ? 'text-red-600' : ''}>due {s.expected || '—'}</span>
                    <span>{s.carrier}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default SupplyChainMap;
