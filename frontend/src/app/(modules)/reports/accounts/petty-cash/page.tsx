'use client';

import { DataGrid } from '@/components/data-grid';
import { dateText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { ClickableKPICard } from '@/components/reports/ClickableKPICard';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';
import { currencySign } from '@/lib/currency';

interface PettyCashData {
    openingBalance: number;
    totalDisbursed: number;
    totalReplenished: number;
    closingBalance: number;
    transactionCount: number;
    byCategory: { id: string; category: string; amount: number; count: number }[];
    recentTransactions: { id: string; date: string; description: string; amount: number; custodian: string }[];
}

const DEFAULT_DATA: PettyCashData = {
    openingBalance: 0,
    totalDisbursed: 0,
    totalReplenished: 0,
    closingBalance: 0,
    transactionCount: 0,
    byCategory: [],
    recentTransactions: [],
};

export default function PettyCashReport() {
    const router = useRouter();
    const [period, setPeriod] = useState('all');

    const [data, setData] = useState<PettyCashData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<PettyCashData>>('accounts.petty-cash', undefined, period);
                if (cancelled) return;
                if (payload) {
                    setData({
                        openingBalance: Number(payload.openingBalance ?? DEFAULT_DATA.openingBalance),
                        totalDisbursed: Number(payload.totalDisbursed ?? DEFAULT_DATA.totalDisbursed),
                        totalReplenished: Number(payload.totalReplenished ?? DEFAULT_DATA.totalReplenished),
                        closingBalance: Number(payload.closingBalance ?? DEFAULT_DATA.closingBalance),
                        transactionCount: Number(payload.transactionCount ?? DEFAULT_DATA.transactionCount),
                        byCategory: Array.isArray(payload.byCategory) ? payload.byCategory : DEFAULT_DATA.byCategory,
                        recentTransactions: Array.isArray(payload.recentTransactions) ? payload.recentTransactions : DEFAULT_DATA.recentTransactions,
                    });
                }
            } catch (e) {
                if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load report');
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [period]);

    return (
        <div className="p-3">
            <div className="flex justify-between items-center mb-3">
                <div>
                    <h1 className="text-xl font-semibold mb-2">Petty Cash Report</h1>
                    <p className="text-gray-600">Petty cash tracking and reconciliation</p>
                </div>
                <div className="flex gap-2">
                    <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
                        <option value="all">All time</option>
                        <option value="this-month">This Month</option>
                        <option value="last-month">Last Month</option>
                        <option value="this-quarter">This Quarter</option>
                        <option value="this-year">This Year</option>
                    </select>
                    <Button variant="outline" onClick={() => exportReport('Petty Cash Report', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
                </div>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <ClickableKPICard
                    title="Opening Balance"
                    value={`${currencySign()}${(data.openingBalance ?? 0).toLocaleString()}`}
                    color="blue"
                    onClick={() => router.push('/reports/accounts/petty-cash/transactions')}
                />
                <ClickableKPICard
                    title="Total Disbursed"
                    value={`${currencySign()}${(data.totalDisbursed ?? 0).toLocaleString()}`}
                    color="red"
                    onClick={() => router.push('/reports/accounts/petty-cash/transactions?type=Disbursement')}
                />
                <ClickableKPICard
                    title="Replenished"
                    value={`${currencySign()}${(data.totalReplenished ?? 0).toLocaleString()}`}
                    color="green"
                    onClick={() => router.push('/reports/accounts/petty-cash/transactions?type=Replenishment')}
                />
                <ClickableKPICard
                    title="Closing Balance"
                    value={`${currencySign()}${(data.closingBalance ?? 0).toLocaleString()}`}
                    color="purple"
                    onClick={() => router.push('/reports/accounts/petty-cash/transactions')}
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
                <Card>
                    <CardHeader><CardTitle>Expenses by Category</CardTitle></CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {(data.byCategory ?? []).map((item) => (
                                <div key={item.id} className="cursor-pointer hover:bg-gray-50 p-1 rounded" onClick={() => router.push(`/reports/accounts/petty-cash/transactions?category=${item.category}`)}>
                                    <div className="flex justify-between mb-2">
                                        <span className="font-medium">{item.category}</span>
                                        <span className="text-sm"><span className="font-semibold">{currencySign()}{item.amount}</span><span className="text-gray-500 ml-2">({item.count} txns)</span></span>
                                    </div>
                                    <div className="w-full bg-gray-200 rounded-full h-2">
                                        <div className="bg-orange-600 h-2 rounded-full" style={{ width: `${(item.amount / (data.totalDisbursed || 1)) * 100}%` }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader><CardTitle>Cash Flow Summary</CardTitle></CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            <div className="flex justify-between pb-2 border-b"><span className="text-gray-600">Opening Balance:</span><span className="font-semibold">{currencySign()}{(data.openingBalance ?? 0).toLocaleString()}</span></div>
                            <div className="flex justify-between pb-2 border-b"><span className="text-gray-600">Total Disbursed:</span><span className="font-semibold text-red-600">-{currencySign()}{(data.totalDisbursed ?? 0).toLocaleString()}</span></div>
                            <div className="flex justify-between pb-2 border-b"><span className="text-gray-600">Replenished:</span><span className="font-semibold text-green-600">+{currencySign()}{(data.totalReplenished ?? 0).toLocaleString()}</span></div>
                            <div className="flex justify-between pt-2 font-semibold text-base"><span>Closing Balance:</span><span className="text-purple-600">{currencySign()}{(data.closingBalance ?? 0).toLocaleString()}</span></div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader><CardTitle>Recent Transactions</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Description</th>
                                <th>Custodian</th>
                                <th className="text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.recentTransactions ?? []).map((txn) => (
                                <ClickableTableRow
                                    key={txn.id}
                                    onClick={() => router.push(`/finance/petty-cash`)}
                                >
                                    <td>{dateText(txn.date)}</td>
                                    <td>{txn.description}</td>
                                    <td>{txn.custodian}</td>
                                    <td className="text-right font-semibold text-red-600">-{currencySign()}{txn.amount}</td>
                                </ClickableTableRow>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </div>
    );
}
