'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useLoader } from '@/components/ui/LiveTabShell';
import { FinancialReportsService } from '@/services/financial-reports.service';
import { Figure, PeriodControls, StatementFrame } from '@/components/finance/statements/StatementParts';
import { formatAmount, resolvePeriod, type PeriodKey } from '@/components/finance/statements/statement-periods';

/** GST and TDS ledger accounts for the period, and the GST payable after input credit. */
export default function TaxSummaryReport() {
  const [period, setPeriod] = useState<PeriodKey>('this-month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = useMemo(() => resolvePeriod(period, new Date(), custom), [period, custom]);
  const { data: t, loading, error, retry } = useLoader(
    () => FinancialReportsService.getTaxSummary({ startDate: range.from, endDate: range.to }),
    [range.from, range.to],
  );
  return (
    <StatementFrame
      title="Tax Summary"
      subtitle={t ? `${t.periodStart} to ${t.periodEnd}, from the tax ledger accounts` : 'GST and TDS ledger accounts'}
      loading={loading}
      error={error}
      onRetry={retry}
      controls={
        <>
          <PeriodControls period={period} onPeriod={setPeriod} custom={custom} onCustom={setCustom} />
          <Link href="/finance/tax" className="ml-auto text-sm text-blue-700 hover:underline">
            GST and TDS returns
          </Link>
        </>
      }
    >
      {t && (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Figure label="GST on sales (output)" value={formatAmount(t.summary.gstOutput)} />
            <Figure label="GST on purchases (input credit)" value={formatAmount(t.summary.gstInput)} />
            <Figure
              label={t.summary.netGstPayable >= 0 ? 'Net GST payable' : 'Input credit carried forward'}
              value={formatAmount(Math.abs(t.summary.netGstPayable))}
              tone={t.summary.netGstPayable > 0 ? 'text-red-600' : 'text-green-700'}
            />
            <Figure label="TDS deducted (to deposit)" value={formatAmount(t.summary.tdsDeducted)} note={`TDS suffered: ${formatAmount(t.summary.tdsSuffered)}`} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left">Account</th>
                  <th className="px-3 py-2 text-left">Kind</th>
                  <th className="px-3 py-2 text-right">Opening</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                  <th className="px-3 py-2 text-right">Closing</th>
                </tr>
              </thead>
              <tbody>
                {(t.accounts ?? []).map((a) => (
                  <tr key={a.accountId} className="border-t border-gray-100">
                    <td className="px-3 py-1.5">
                      <Link href={`/reports/finance/tax-summary/details?code=${encodeURIComponent(a.accountCode)}`} className="text-blue-700 hover:underline">
                        <span className="mr-1 font-mono text-xs text-gray-400">{a.accountCode}</span>
                        {a.accountName}
                      </Link>
                    </td>
                    <td className="px-3 py-1.5 text-gray-600">
                      {a.group} <span className="text-xs text-gray-400">({a.side})</span>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatAmount(a.opening)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{a.debit ? formatAmount(a.debit) : ''}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{a.credit ? formatAmount(a.credit) : ''}</td>
                    <td className="px-3 py-1.5 text-right font-medium tabular-nums">{formatAmount(a.closing)}</td>
                  </tr>
                ))}
                {!t.accounts.length && (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-gray-500">No tax account was found in the chart of accounts.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500">Closing balances read in each account&apos;s own direction: payable for liabilities, recoverable for assets.</p>
        </>
      )}
    </StatementFrame>
  );
}
