'use client';

import { DataGrid } from '@/components/data-grid';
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
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Stock value" value={money(data?.totalValue ?? 0)} />
        {(['A', 'B', 'C'] as const).map((c) => {
          const s = data?.[`${c.toLowerCase()}Class` as 'aClass']
          return <StatCard key={c} label={`Class ${c}: ${s?.count ?? 0} items`} value={`${s?.percentage ?? 0}%`} tone={TONE[c]} />
        })}
      </div>
      <div className="overflow-x-auto rounded-lg bg-white">
        <DataGrid>
          <thead className="text-gray-500">
            <tr>
              <th>Class</th>
              <th>Item</th>
              <th className="text-right">Quantity</th>
              <th className="text-right">Value</th>
              <th className="text-right">Cumulative</th>
            </tr>
          </thead>
          <tbody>
            {items.slice(0, 200).map((i) => (
              <tr key={i.itemId}>
                <td className={`px-3 py-2 font-semibold ${TONE[i.class]}`}>{i.class}</td>
                <td>
                  <span className="font-mono text-xs text-gray-500">{i.itemCode}</span> {i.itemName}
                </td>
                <td className="text-right">{i.quantity}</td>
                <td className="text-right">{money(i.value)}</td>
                <td className="text-right">{i.cumulativePercentage}%</td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>
    </LiveTabShell>
  );
}
