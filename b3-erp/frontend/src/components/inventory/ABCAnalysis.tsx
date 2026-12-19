'use client';

import { inventoryService, type ABCAnalysis as ABCResult } from '@/services/InventoryService';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';

const TONE = { A: 'text-red-600', B: 'text-amber-600', C: 'text-green-600' } as const;

/** ABC classification of the company's stock by value (stock-balances/abc-analysis). */
export default function ABCAnalysis() {
  const { data, loading, error, retry } = useLoader<ABCResult>(() => inventoryService.getABCAnalysis());
  const items = data?.items ?? [];
  return (
    <LiveTabShell
      title="ABC Analysis"
      description="Items ranked by stock value: A = the first 80% of value, B the next 15%, C the rest."
      href="/inventory/stock/levels"
      hrefLabel="Open stock levels"
      loading={loading}
      error={error}
      empty={items.length === 0}
      emptyText="No stock with a value yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Stock value" value={money(data?.totalValue ?? 0)} />
        {(['A', 'B', 'C'] as const).map((c) => {
          const s = data?.[`${c.toLowerCase()}Class` as 'aClass']
          return <StatCard key={c} label={`Class ${c}: ${s?.count ?? 0} items`} value={`${s?.percentage ?? 0}%`} tone={TONE[c]} />
        })}
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Class</th>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2 text-right">Quantity</th>
              <th className="px-3 py-2 text-right">Value</th>
              <th className="px-3 py-2 text-right">Cumulative</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.slice(0, 200).map((i) => (
              <tr key={i.itemId}>
                <td className={`px-3 py-2 font-bold ${TONE[i.class]}`}>{i.class}</td>
                <td className="px-3 py-2">
                  <span className="font-mono text-xs text-gray-500">{i.itemCode}</span> {i.itemName}
                </td>
                <td className="px-3 py-2 text-right">{i.quantity}</td>
                <td className="px-3 py-2 text-right">{money(i.value)}</td>
                <td className="px-3 py-2 text-right">{i.cumulativePercentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </LiveTabShell>
  );
}
