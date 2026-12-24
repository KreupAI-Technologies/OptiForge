'use client';

import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { HrTrainingService, num, type TrainingBudget } from '@/services/hr-training.service';
import { BudgetPanel } from './TrainingPanels';
import { currencySign } from '@/lib/currency';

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
    <div className="min-h-screen  p-3 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
          <p className="text-gray-600">{subtitle}</p>
        </div>
        <Button
          variant="outline"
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
        >
          <Download />
          Export
        </Button>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="grid grid-cols-3 gap-2">
        {[
          ['Allocated', allocated, 'text-blue-700'],
          ['Used', used, 'text-yellow-700'],
          ['Remaining', allocated - used, 'text-green-700'],
        ].map(([k, v, tone]) => (
          <div key={k as string} className="bg-white rounded-lg p-3 border border-gray-200">
            <p className="text-sm text-gray-600">{k}</p>
            <p className={`text-xl font-semibold ${tone}`}>{currencySign()}{(v as number).toLocaleString('en-IN')}</p>
          </div>
        ))}
      </div>
      {loading ? <p className="text-sm text-gray-600">Loading…</p> : <BudgetPanel budgets={budgets} onChanged={load} />}
    </div>
  );
}
