'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { inventoryService } from '@/services/InventoryService';
import { ArrowLeft, Calculator, Banknote, Package, RotateCcw, BarChart2, Info } from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface EOQItem {
    id: string;
    itemCode: string;
    itemName: string;
    category?: string;
    annualDemand: number;
    orderingCost: number; // Cost per order
    unitCost: number;
    holdingCostPercentage: number; // e.g. 0.20 for 20%
    eoq?: number; // Backend-computed EOQ, when available
    orderFrequency?: number; currency?: string; // annualDemand / eoq
}

const EOQPage = () => {
    const router = useRouter();

    // Calculator State
    const [demand, setDemand] = useState<number>(10000);
    const [orderCost, setOrderCost] = useState<number>(50);
    const [holdingCost, setHoldingCost] = useState<number>(2); // Annual holding cost per unit

    // Derived Values
    const [eoq, setEoq] = useState<number>(0);
    const [annualOrders, setAnnualOrders] = useState<number>(0);
    const [cycleTime, setCycleTime] = useState<number>(0); // Days
    const [totalCost, setTotalCost] = useState<number>(0);

    // Items for Simulation (loaded from backend)
    const [simulationItems, setSimulationItems] = useState<EOQItem[]>([]);

    const loadItems = async () => {
        try {
            const res = await inventoryService.getOptimization();
            const list = Array.isArray(res?.items) ? res.items : [];
            const mapped: EOQItem[] = list.map((row: any, idx: number) => {
                const annualDemand = Number(row?.annualDemand) || 0;
                const unitCost = Number(row?.unitCost) || 0;
                const eoq = Number(row?.eoq) || 0;
                const orderFrequency = eoq > 0 ? annualDemand / eoq : 0;
                return {
                    id: String(row?.id ?? idx),
                    itemCode: row?.itemCode ?? '',
                    itemName: row?.itemName ?? '',
                    category: row?.category ?? '',
                    annualDemand,
                    // Backend does not return ordering cost / holding % directly;
                    // use conventional defaults so per-item math stays sensible.
                    orderingCost: Number(row?.orderingCost) || 50,
                    unitCost,
                    holdingCostPercentage: Number(row?.holdingCostPercentage) || 0.20,
                    eoq,
                    orderFrequency, currency: row?.currency,
                };
            });
            setSimulationItems(mapped);
        } catch (err) {
            console.error('Failed to load EOQ optimization data', err);
            setSimulationItems([]);
        }
    };

    useEffect(() => {
        loadItems();
    }, []);

    useEffect(() => {
        // EOQ Formula: sqrt((2 * D * S) / H)
        // D = Annual Demand
        // S = Ordering Cost (Setup cost per order)
        // H = Annual Holding Cost per unit
        if (demand > 0 && orderCost > 0 && holdingCost > 0) {
            const q = Math.sqrt((2 * demand * orderCost) / holdingCost);
            const orders = demand / q;
            const cycle = 365 / orders;

            // Total Cost = (D/Q * S) + (Q/2 * H)
            const orderingTotal = orders * orderCost;
            const holdingTotal = (q / 2) * holdingCost;
            const total = orderingTotal + holdingTotal;

            setEoq(Math.round(q));
            setAnnualOrders(Math.round(orders * 10) / 10);
            setCycleTime(Math.round(cycle));
            setTotalCost(Math.round(total));
        }
    }, [demand, orderCost, holdingCost]);

    const costCurve = eoq > 0
        ? Array.from({ length: 20 }, (_, i) => {
            const quantity = eoq * (0.25 + (i / 19) * 2.75);
            const ordering = (demand / quantity) * orderCost;
            const holding = (quantity / 2) * holdingCost;
            return { quantity, ordering, holding, total: ordering + holding };
        })
        : [];
    const costCurveMax = Math.max(1, ...costCurve.map((p) => p.total));

    const calculateItemEOQ = (item: EOQItem) => {
        // Prefer backend-computed EOQ when available.
        if (item.eoq && item.eoq > 0) return Math.round(item.eoq);
        const h = item.unitCost * item.holdingCostPercentage;
        if (!(h > 0)) return 0;
        const q = Math.sqrt((2 * item.annualDemand * item.orderingCost) / h);
        return Math.round(q) || 0;
    };

    const calculateItemTotalCost = (item: EOQItem) => {
        const q = calculateItemEOQ(item);
        if (!(q > 0)) return 0;
        const h = item.unitCost * item.holdingCostPercentage;
        const orderingTotal = (item.annualDemand / q) * item.orderingCost;
        const holdingTotal = (q / 2) * h;
        return Math.round(orderingTotal + holdingTotal);
    };

    return (
        <div className="w-full h-full p-3 space-y-2 bg-gray-50 min-h-screen">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                <div>
                    <button
                        onClick={() => router.back()}
                        className="flex items-center text-gray-600 hover:text-gray-900 mb-2 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4 mr-1" />
                        Back to Optimization
                    </button>
                    <div className="flex items-center gap-2">
                        <h1 className="text-xl font-semibold text-gray-900">Economic Order Quantity (EOQ)</h1>
                        <Calculator className="w-4 h-4 text-blue-600" />
                    </div>
                    <p className="text-gray-600">Determine the optimal order quantity to minimize total inventory costs</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                {/* Calculator Inputs */}
                <div className="bg-white p-3 rounded-lg border border-gray-200 lg:col-span-1 space-y-3">
                    <h2 className="text-base font-semibold text-gray-900 border-b pb-2">EOQ Calculator</h2>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Annual Demand (Units)
                        </label>
                        <input
                            type="number"
                            value={demand}
                            onChange={(e) => setDemand(parseInt(e.target.value) || 0)}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Ordering Cost (Per Order)
                        </label>
                        <div className="relative">
                            <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                            <input
                                type="number"
                                value={orderCost}
                                onChange={(e) => setOrderCost(parseFloat(e.target.value) || 0)}
                                className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">Includes setup, shipping, processing</p>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Annual Holding Cost (Per Unit)
                        </label>
                        <div className="relative">
                            <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                            <input
                                type="number"
                                value={holdingCost}
                                onChange={(e) => setHoldingCost(parseFloat(e.target.value) || 0)}
                                className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <p className="text-xs text-gray-500 mt-1">Storage, insurance, obsolescence (Annual {currencySign()}/unit)</p>
                    </div>

                    <div className="bg-blue-50 p-3 rounded-lg flex gap-3 text-sm text-blue-800">
                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        <p>
                            EOQ = √[(2 × D × S) / H] <br />
                            Where D = Demand, S = Ordering Cost, H = Holding Cost
                        </p>
                    </div>
                </div>

                {/* Results Dashboard */}
                <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-2 auto-rows-min">

                    {/* Main EOQ Card */}
                    <div className="rounded-lg p-3 md:col-span-2 border border-gray-200 bg-white">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-600 font-medium">Optimal Order Quantity (EOQ)</p>
                                <div className="text-xl font-semibold mt-2">{eoq.toLocaleString()} <span className="text-xl font-medium">units</span></div>
                            </div>
                            <Package className="w-5 h-5 text-gray-400" />
                        </div>
                        <div className="mt-3 pt-3 border-t border-blue-500/50 flex flex-wrap gap-3">
                            <div>
                                <p className="text-gray-600 text-sm">Total Annual Cost</p>
                                <p className="text-xl font-semibold">{currencySign()}{totalCost.toLocaleString()}</p>
                            </div>
                            <div>
                                <p className="text-gray-600 text-sm">Holding Cost</p>
                                <p className="text-xl font-semibold">{currencySign()}{(Math.round((eoq / 2) * holdingCost)).toLocaleString()}</p>
                            </div>
                            <div>
                                <p className="text-gray-600 text-sm">Ordering Cost</p>
                                <p className="text-xl font-semibold">{currencySign()}{(Math.round(annualOrders * orderCost)).toLocaleString()}</p>
                            </div>
                        </div>
                    </div>

                    {/* Operational Metrics */}
                    <div className="bg-white p-3 rounded-lg border border-gray-200 flex items-center justify-between">
                        <div>
                            <p className="text-gray-500 font-medium text-sm">Orders Per Year</p>
                            <p className="text-xl font-semibold text-gray-900 mt-1">{annualOrders}</p>
                            <p className="text-xs text-gray-400 mt-1">Based on annual demand</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <RotateCcw className="h-4 w-4" />
                        </div>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-gray-200 flex items-center justify-between">
                        <div>
                            <p className="text-gray-500 font-medium text-sm">Order Cycle Time</p>
                            <p className="text-xl font-semibold text-gray-900 mt-1">{cycleTime} Days</p>
                            <p className="text-xs text-gray-400 mt-1">Time between orders</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <RotateCcw className="h-4 w-4" />
                        </div>
                    </div>

                    {/* Cost at order quantities from a quarter of the EOQ to three times the EOQ */}
                    <div className="bg-white p-3 rounded-lg border border-gray-200 md:col-span-2">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="font-semibold text-gray-900">Cost Trade-off Analysis</h3>
                            <BarChart2 className="w-4 h-4 text-gray-400" />
                        </div>
                        <div className="h-40 flex items-end justify-between gap-2 px-3 pb-3 border-b border-l border-gray-300 relative">
                            {costCurve.map((point) => {
                                const y = (point.total / costCurveMax) * 100;
                                const holding = (point.holding / costCurveMax) * 100;
                                const ordering = (point.ordering / costCurveMax) * 100;

                                return (
                                    <div key={point.quantity} title={`${Math.round(point.quantity).toLocaleString()} units: ${currencySign()}${Math.round(point.total).toLocaleString()} a year`} className="flex flex-col justify-end h-full w-full gap-0.5 items-center group relative">
                                        <div className="w-1.5 bg-blue-500 rounded-t-sm opacity-20" style={{ height: `${y}%` }} />
                                        <div className="w-1.5 bg-green-500 rounded-t-sm opacity-20 absolute bottom-0" style={{ height: `${holding}%` }} />
                                        <div className="w-1.5 bg-purple-500 rounded-t-sm opacity-20 absolute bottom-0" style={{ height: `${ordering}%` }} />
                                    </div>
                                )
                            })}
                            <div className="absolute top-2 right-4 text-xs text-gray-500">
                                <span className="inline-block w-2 h-2 bg-blue-300 mr-1 rounded-full"></span> Total Cost <br />
                                <span className="inline-block w-2 h-2 bg-green-300 mr-1 rounded-full"></span> Holding <br />
                                <span className="inline-block w-2 h-2 bg-purple-300 mr-1 rounded-full"></span> Ordering
                            </div>
                        </div>
                        <p className="text-center text-xs text-gray-500 mt-2">Order quantity, from a quarter of the EOQ to three times the EOQ</p>
                    </div>
                </div>
            </div>

            {/* Simulation Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-3 border-b border-gray-200">
                    <h3 className="text-sm font-semibold text-gray-900">Item Simulation</h3>
                    <p className="text-sm text-gray-500">Calculate EOQ for specific inventory items</p>
                </div>
                <div className="overflow-x-auto">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Item</th>
                                <th className="text-right">Annual Demand</th>
                                <th className="text-right">Ordering Cost</th>
                                <th className="text-right">Holding Cost</th>
                                <th className="text-right text-blue-600 bg-blue-50">Optimal Qty (EOQ)</th>
                                <th className="text-right">Min Annual Cost</th>
                            </tr>
                        </thead>
                        <tbody>
                            {simulationItems.map((item) => (
                                <tr key={item.id}>
                                    <td>
                                        <p className="font-medium text-gray-900">{item.itemName}</p>
                                        <p className="text-xs text-gray-500">{item.itemCode}</p>
                                    </td>
                                    <td className="text-right text-gray-700">
                                        {(item.annualDemand ?? 0).toLocaleString()}
                                    </td>
                                    <td className="text-right text-gray-700">
                                        {currencySign(item.currency)}{item.orderingCost}
                                    </td>
                                    <td className="text-right text-gray-700">
                                        {currencySign(item.currency)}{(item.unitCost * item.holdingCostPercentage).toFixed(2)} <span className="text-xs text-gray-400">/unit</span>
                                    </td>
                                    <td className="text-right bg-blue-50/50">
                                        <span className="text-base font-semibold text-blue-700">{calculateItemEOQ(item).toLocaleString()}</span>
                                    </td>
                                    <td className="text-right font-medium text-green-700">
                                        {currencySign()}{calculateItemTotalCost(item).toLocaleString()}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </div>
            </div>
        </div>
    );
};

export default EOQPage;
