'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { HrTrainingService, num, type TrainingBudget } from '@/services/hr-training.service';
import { BudgetPanel } from './TrainingPanels';

/** Training budgets (allocated, used, remaining) on /hr/training-budgets. */
export function TrainingBudgetsPage({ title, subtitle }: { title: string; subtitle: string }) {
  const [budgets, setBudgets] = useState<TrainingBudget[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setError(null);
    try {
      setBudgets(await HrTrainingService.budgets());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load budgets');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const allocated = budgets.reduce((s, b) => s + num(b.allocatedAmount), 0);
  const used = budgets.reduce((s, b) => s + num(b.utilizedAmount), 0);

  return (
    <div className="min-h-screen bg-gray-900 p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-white">{title}</h1>
          <p className="text-gray-400">{subtitle}</p>
        </div>
        <button
          onClick={() =>
            exportToCsv('training-budgets', budgets.map((b) => ({
              code: b.budgetCode,
              fiscalYear: b.fiscalYear,
              scope: b.departmentName || b.budgetType,
              allocated: num(b.allocatedAmount),
              used: num(b.utilizedAmount),
              remaining: num(b.remainingAmount),
              status: b.status,
            })))
          }
          disabled={!budgets.length}
          className="inline-flex items-center gap-2 px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-200 hover:bg-gray-700 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Export
        </button>
      </div>
      {error && <div className="rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{error}</div>}
      <div className="grid grid-cols-3 gap-4">
        {[
          ['Allocated', allocated, 'text-blue-400'],
          ['Used', used, 'text-yellow-400'],
          ['Remaining', allocated - used, 'text-green-400'],
        ].map(([k, v, tone]) => (
          <div key={k as string} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <p className="text-sm text-gray-400">{k}</p>
            <p className={`text-2xl font-bold ${tone}`}>₹{(v as number).toLocaleString('en-IN')}</p>
          </div>
        ))}
      </div>
      {loading ? <p className="text-sm text-gray-400">Loading…</p> : <BudgetPanel budgets={budgets} onChanged={load} />}
    </div>
  );
}
