'use client';

import { useMemo, useState } from 'react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, PeriodControls, SectionRows, StatementFrame, StatementTable, TotalRow } from '@/components/finance/statements/StatementParts';
import { formatAmount, formatPercent, resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';
import { companyCurrency } from '@/lib/currency';

/** Profit and loss by account from the posted ledger, against the same number of days just before. */
export default function ProfitLossPage() {
  const [period, setPeriod] = useState<PeriodKey>('fy-to-date');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [compare, setCompare] = useState(true);
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data: pl, loading, error, retry } = useLoader(
    () => FinancialReportsService.getProfitLoss({ startDate: range.from, endDate: range.to }),
    [range.from, range.to],
  );
  const cur = pl?.currency ?? companyCurrency();

  return (
    <StatementFrame
      title="Profit & Loss Statement"
      subtitle={pl ? `${pl.periodStart} to ${pl.periodEnd}${compare ? `, compared with ${pl.comparePeriod.start} to ${pl.comparePeriod.end}` : ''}` : 'From the posted general ledger'}
      statement="profit-loss"
      exportRange={{ startDate: pl?.periodStart ?? range.from, endDate: pl?.periodEnd ?? range.to }}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Compare with the previous period
          </label>
        </>
      }
    >
      {pl && (
        <>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <Figure label="Revenue" value={formatAmount(pl.sections.revenue.total, cur)} note={`Previous ${formatAmount(pl.sections.revenue.previousTotal, cur)}`} />
            <Figure label="Gross profit" value={formatAmount(pl.grossProfit.current, cur)} note={`Margin ${formatPercent(pl.margins.gross.current)}`} />
            <Figure label="Operating profit" value={formatAmount(pl.operatingProfit.current, cur)} note={`Margin ${formatPercent(pl.margins.operating.current)}`} />
            <Figure
              label="Net profit"
              value={formatAmount(pl.netProfit.current, cur)}
              note={`Margin ${formatPercent(pl.margins.net.current)}`}
              tone={pl.netProfit.current < 0 ? 'text-red-600' : 'text-green-700'}
            />
          </div>
          <StatementTable heads={['This period', 'Previous period']} compare={compare}>
            <SectionRows section={pl.sections.revenue} currency={cur} compare={compare} />
            <SectionRows section={pl.sections.costOfGoodsSold} currency={cur} compare={compare} />
            <TotalRow label="Gross Profit" current={pl.grossProfit.current} previous={pl.grossProfit.previous} currency={cur} compare={compare} strong />
            <SectionRows section={pl.sections.operatingExpenses} currency={cur} compare={compare} />
            <TotalRow label="Operating Profit" current={pl.operatingProfit.current} previous={pl.operatingProfit.previous} currency={cur} compare={compare} strong />
            <SectionRows section={pl.sections.otherIncome} currency={cur} compare={compare} defaultOpen={false} />
            <SectionRows section={pl.sections.financialExpenses} currency={cur} compare={compare} defaultOpen={false} />
            <SectionRows section={pl.sections.otherExpenses} currency={cur} compare={compare} defaultOpen={false} />
            <TotalRow label="Net Profit / (Loss)" current={pl.netProfit.current} previous={pl.netProfit.previous} currency={cur} compare={compare} strong />
          </StatementTable>
          <p className="text-xs text-gray-500">
            Accounts are grouped by their type in the chart of accounts. Only posted journals are counted.
          </p>
        </>
      )}
    </StatementFrame>
  );
}
