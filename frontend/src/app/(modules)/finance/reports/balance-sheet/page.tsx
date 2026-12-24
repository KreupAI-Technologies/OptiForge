'use client';

import { useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { localDay } from '@/lib/local-day';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, SectionRows, StatementFrame, StatementTable, TotalRow } from '@/components/finance/statements/StatementParts';
import { formatAmount } from '@/components/finance/statements/statement-periods';
import { companyCurrency } from '@/lib/currency';

/** Balance sheet from the posted ledger as at a date, against the same date a year earlier (or a chosen date). */
export default function BalanceSheetPage() {
  const [asOf, setAsOf] = useState(() => localDay());
  const [compareAsOf, setCompareAsOf] = useState('');
  const [compare, setCompare] = useState(true);
  const { data: bs, loading, error, retry } = useLoader(
    () => FinancialReportsService.getBalanceSheet({ asOfDate: asOf || localDay(), compareAsOfDate: compareAsOf || undefined }),
    [asOf, compareAsOf],
  );
  const cur = bs?.currency ?? companyCurrency();

  return (
    <StatementFrame
      title="Balance Sheet"
      subtitle={bs ? `As at ${bs.asOfDate}${compare ? `, compared with ${bs.compareAsOfDate}` : ''}` : 'From the posted general ledger'}
      statement="balance-sheet"
      exportRange={{ endDate: bs?.asOfDate ?? asOf }}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">As at</span>
            <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">Compare with (default: a year earlier)</span>
            <input type="date" value={compareAsOf} onChange={(e) => setCompareAsOf(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Show comparison
          </label>
        </>
      }
    >
      {bs && (
        <>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <Figure label="Total assets" value={formatAmount(bs.totalAssets.current, cur)} note={`${bs.compareAsOfDate}: ${formatAmount(bs.totalAssets.previous, cur)}`} />
            <Figure label="Total liabilities" value={formatAmount(bs.totalLiabilities.current, cur)} note={`${bs.compareAsOfDate}: ${formatAmount(bs.totalLiabilities.previous, cur)}`} />
            <Figure label="Equity" value={formatAmount(bs.totalEquity.current, cur)} note={`${bs.compareAsOfDate}: ${formatAmount(bs.totalEquity.previous, cur)}`} />
            <Figure
              label="Balance check"
              value={
                bs.isBalanced ? (
                  <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 className="h-4 w-4" /> Balanced</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-red-600"><AlertTriangle className="h-4 w-4" /> Off</span>
                )
              }
              note={bs.isBalanced ? 'Assets = liabilities + equity' : `Difference ${formatAmount(bs.difference, cur)}`}
            />
          </div>
          <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
            <StatementTable heads={[bs.asOfDate, bs.compareAsOfDate]} compare={compare}>
              <SectionRows section={bs.sections.currentAssets} currency={cur} compare={compare} />
              <SectionRows section={bs.sections.nonCurrentAssets} currency={cur} compare={compare} />
              <TotalRow label="Total Assets" current={bs.totalAssets.current} previous={bs.totalAssets.previous} currency={cur} compare={compare} strong />
            </StatementTable>
            <StatementTable heads={[bs.asOfDate, bs.compareAsOfDate]} compare={compare}>
              <SectionRows section={bs.sections.currentLiabilities} currency={cur} compare={compare} />
              <SectionRows section={bs.sections.nonCurrentLiabilities} currency={cur} compare={compare} />
              <SectionRows section={bs.sections.equity} currency={cur} compare={compare} />
              <TotalRow
                label="Total Liabilities and Equity"
                current={bs.totalLiabilitiesAndEquity.current}
                previous={bs.totalLiabilitiesAndEquity.previous}
                currency={cur}
                compare={compare}
                strong
              />
            </StatementTable>
          </div>
          <p className="text-xs text-gray-500">
            Profit and loss not yet closed to reserves is shown as one equity line, so the sheet balances whenever the ledger does.
          </p>
        </>
      )}
    </StatementFrame>
  );
}
