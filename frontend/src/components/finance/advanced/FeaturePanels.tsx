'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { DataGrid } from '@/components/data-grid';
import { FinanceService } from '@/services/finance.service';
import { FinanceBankingService } from '@/services/finance-banking.service';
import { FinancialReportsService, type CashForecast, type TrialBalance } from '@/services/financial-reports.service';
import { compactMoney, currencySign, companyCurrency } from '@/lib/currency';
import { dateText, dateTimeText } from '@/lib/date-text';
import { localDay } from '@/lib/local-day';

const amount = (value: unknown, currency?: unknown) =>
  `${currencySign(currency)}${(Number(value) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const sum = <T,>(rows: T[], of: (row: T) => unknown) => rows.reduce((total, row) => total + (Number(of(row)) || 0), 0);

type Loaded<T> = { data: T | null; error: string | null };

/** Loads once when the tab opens. */
function useLoad<T>(load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ data: null, error: null });
  useEffect(() => {
    let open = true;
    load()
      .then((data) => open && setState({ data, error: null }))
      .catch((e) => open && setState({ data: null, error: e instanceof Error ? e.message : 'Could not load the records' }));
    return () => {
      open = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}

function Loading({ error }: { error: string | null }) {
  return error ? (
    <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</p>
  ) : (
    <p className="flex items-center gap-2 text-sm text-gray-500">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
    </p>
  );
}

const GOOD = /^(posted|settled|approved|filed|active|completed|surplus)$/i;
const BAD = /^(overdue|rejected|critical|high|deficit|frozen)$/i;

function Status({ value }: { value?: string }) {
  const text = String(value ?? '').replace(/_/g, ' ');
  const tone = GOOD.test(text) ? 'bg-green-100 text-green-700' : BAD.test(text) ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700';
  return <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium first-letter:uppercase ${tone}`}>{text}</span>;
}

function Panel({ tiles, href, link, children }: {
  tiles: { label: string; value: ReactNode }[];
  href: string;
  link: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Link href={href} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
          {link} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-lg border border-gray-200 bg-white p-3">
            <p className="text-xs text-gray-500">{t.label}</p>
            <p className="text-lg font-semibold text-gray-900">{t.value}</p>
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="pt-1 text-sm font-semibold text-gray-900">{children}</h3>
);

export function GeneralLedgerPanel() {
  const { data, error } = useLoad<[TrialBalance, any[]]>(() =>
    Promise.all([
      FinancialReportsService.getTrialBalance({ endDate: new Date() }),
      FinanceService.getJournalEntries(),
    ]),
  );
  if (!data) return <Loading error={error} />;
  const [trial, journals] = data;
  return (
    <Panel
      href="/finance/accounting"
      link="Open accounting"
      tiles={[
        { label: 'Total debit', value: compactMoney(trial.totals.closingDebit, trial.currency) },
        { label: 'Total credit', value: compactMoney(trial.totals.closingCredit, trial.currency) },
        { label: 'Trial balance', value: trial.isBalanced ? 'Balanced' : `Out by ${amount(trial.difference, trial.currency)}` },
        { label: 'Journals waiting to post', value: journals.filter((j) => j.status !== 'Posted' && j.status !== 'Reversed').length },
      ]}
    >
      <Heading>Trial balance at {dateText(trial.asOfDate)}</Heading>
      <DataGrid title="Trial balance" pageSize={10}>
        <thead>
          <tr><th>Code</th><th>Account</th><th>Type</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr>
        </thead>
        <tbody>
          {trial.data.map((r) => (
            <tr key={r.accountId}>
              <td>{r.accountCode}</td>
              <td>{r.accountName}</td>
              <td>{r.accountType}</td>
              <td className="text-right">{amount(r.closingDebit, trial.currency)}</td>
              <td className="text-right">{amount(r.closingCredit, trial.currency)}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
      <Heading>Journal entries</Heading>
      <DataGrid title="Journal entries" pageSize={10}>
        <thead>
          <tr><th>Journal</th><th>Date</th><th>Type</th><th>Description</th><th className="text-right">Amount</th><th>Status</th></tr>
        </thead>
        <tbody>
          {journals.map((j) => (
            <tr key={j.id}>
              <td>{j.journalNumber}</td>
              <td>{dateText(j.journalDate)}</td>
              <td>{j.journalType}</td>
              <td>{j.description}</td>
              <td className="text-right">{amount(j.totalDebit, j.currency)}</td>
              <td><Status value={j.status} /></td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </Panel>
  );
}

export function ConsolidationPanel() {
  const { data, error } = useLoad(() =>
    Promise.all([FinanceService.getIntercompanyTransactions(), FinanceService.getConsolidation()]),
  );
  if (!data) return <Loading error={error} />;
  const [transactions, consolidation] = data;
  const currencyOf = (t: { currency?: string }) => t.currency || companyCurrency();
  const currencies = [...new Set(transactions.map(currencyOf))].sort();
  // Amounts are not converted, so each currency keeps its own total.
  const totals = (rows: typeof transactions) =>
    currencies
      .map((c) => ({ c, total: sum(rows.filter((t) => currencyOf(t) === c), (t) => t.amount) }))
      .filter((x) => x.total !== 0)
      .map((x) => compactMoney(x.total, x.c))
      .join(' + ') || compactMoney(0);
  const entities = [...new Set(transactions.flatMap((t) => [t.entityFrom, t.entityTo]))].sort();
  const open = transactions.filter((t) => t.status !== 'settled');
  const balances: { type: string; balance: number }[] = consolidation?.balancesByType ?? [];
  return (
    <Panel
      href="/finance/consolidation"
      link="Open consolidation"
      tiles={[
        { label: 'Entities', value: entities.length },
        { label: 'Between entities', value: totals(transactions) },
        { label: 'Still to settle', value: totals(open) },
        { label: 'Accounts consolidated', value: consolidation?.accountCount ?? 0 },
      ]}
    >
      <Heading>What each entity has sent and received</Heading>
      <DataGrid title="Intercompany positions">
        <thead>
          <tr><th>Entity</th><th className="text-right">Sent</th><th className="text-right">Received</th><th className="text-right">Net</th><th className="text-right">Not settled</th></tr>
        </thead>
        <tbody>
          {entities.flatMap((entity) =>
            currencies.map((currency) => {
              const own = transactions.filter((t) => currencyOf(t) === currency && (t.entityFrom === entity || t.entityTo === entity));
              if (!own.length) return null;
              const sent = sum(own.filter((t) => t.entityFrom === entity), (t) => t.amount);
              const received = sum(own.filter((t) => t.entityTo === entity), (t) => t.amount);
              const waiting = sum(own.filter((t) => t.status !== 'settled'), (t) => t.amount);
              return (
                <tr key={`${entity}-${currency}`}>
                  <td>{entity}</td>
                  <td className="text-right">{amount(sent, currency)}</td>
                  <td className="text-right">{amount(received, currency)}</td>
                  <td className="text-right">{amount(sent - received, currency)}</td>
                  <td className="text-right">{amount(waiting, currency)}</td>
                </tr>
              );
            }),
          )}
        </tbody>
      </DataGrid>
      <Heading>Transactions to eliminate</Heading>
      <DataGrid title="Intercompany transactions" pageSize={10}>
        <thead>
          <tr><th>Reference</th><th>Date</th><th>From</th><th>To</th><th>Type</th><th className="text-right">Amount</th><th>Status</th></tr>
        </thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id}>
              <td>{t.reference}</td>
              <td>{dateText(t.date)}</td>
              <td>{t.entityFrom}</td>
              <td>{t.entityTo}</td>
              <td>{t.transactionType}</td>
              <td className="text-right">{amount(t.amount, t.currency)}</td>
              <td><Status value={t.status} /></td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
      <Heading>Ledger balance by account type</Heading>
      <DataGrid title="Balances by account type">
        <thead><tr><th>Account type</th><th className="text-right">Balance</th></tr></thead>
        <tbody>
          {balances.map((b) => (
            <tr key={b.type}><td className="capitalize">{b.type}</td><td className="text-right">{amount(b.balance)}</td></tr>
          ))}
        </tbody>
      </DataGrid>
    </Panel>
  );
}

const changeText = (changes: unknown): string => {
  if (!changes || typeof changes !== 'object') return String(changes ?? '');
  return Object.entries(changes as Record<string, any>)
    .map(([field, c]) =>
      c && typeof c === 'object' && ('from' in c || 'to' in c)
        ? `${field}: ${c.from ?? 'empty'} to ${c.to ?? 'empty'}`
        : `${field}: ${typeof c === 'object' ? JSON.stringify(c) : c}`,
    )
    .join('; ');
};

export function AuditTrailPanel() {
  const { data, error } = useLoad(() => FinanceService.getAuditTrail());
  if (!data) return <Loading error={error} />;
  return (
    <Panel
      href="/finance/controls/audit-trail"
      link="Open audit trail"
      tiles={[
        { label: 'Records', value: data.length },
        { label: 'People', value: new Set(data.map((r: any) => r.performedBy)).size },
        { label: 'Kinds of document', value: new Set(data.map((r: any) => r.entityType)).size },
        { label: 'Latest', value: data[0] ? dateText(data[0].createdAt) : 'None' },
      ]}
    >
      <DataGrid title="Finance audit trail" pageSize={25}>
        <thead>
          <tr><th>Time</th><th>User</th><th>Action</th><th>Document</th><th>What happened</th><th>Changes</th></tr>
        </thead>
        <tbody>
          {data.map((r: any) => (
            <tr key={r.id}>
              <td>{dateTimeText(r.createdAt)}</td>
              <td>{r.performedBy}</td>
              <td className="capitalize">{r.action}</td>
              <td>{r.entityType} {r.entityId}</td>
              <td>{r.description}</td>
              <td>{changeText(r.changes)}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </Panel>
  );
}

interface Filing { id: string; form: string; period: string; dueDate: string; status: string; filedDate?: string; reference?: string; tax: number }

export function CompliancePanel() {
  const { data, error } = useLoad<Filing[]>(async () => {
    const [gst, tds] = await Promise.all([FinanceService.getGstReturns(), FinanceService.getTdsReturns()]);
    return [
      ...gst.map((r) => ({ id: r.id, form: r.returnType, period: r.period, dueDate: r.dueDate, status: r.status, filedDate: r.filedDate, reference: r.ackNo, tax: Number(r.netTax) || 0 })),
      ...tds.map((r) => ({ id: r.id, form: `TDS ${r.formType}`, period: r.quarter, dueDate: r.dueDate, status: r.status, filedDate: r.filedDate, reference: r.acknowledgementNumber, tax: Number(r.totalDeductions) || 0 })),
    ].sort((a, b) => String(b.dueDate).localeCompare(String(a.dueDate)));
  });
  if (!data) return <Loading error={error} />;
  const today = localDay(new Date());
  const filed = data.filter((r) => r.filedDate);
  const late = data.filter((r) => !r.filedDate && r.dueDate < today);
  return (
    <Panel
      href="/finance/tax"
      link="Open tax"
      tiles={[
        { label: 'Returns', value: data.length },
        { label: 'Filed', value: filed.length },
        { label: 'Past the due date', value: late.length },
        { label: 'Filed on time', value: filed.length ? `${Math.round((filed.filter((r) => localDay(r.filedDate!) <= r.dueDate).length / filed.length) * 100)}%` : 'None filed' },
      ]}
    >
      <DataGrid title="Statutory returns" pageSize={25}>
        <thead>
          <tr><th>Return</th><th>Period</th><th>Due</th><th>Filed</th><th>Acknowledgement</th><th className="text-right">Tax</th><th>Status</th></tr>
        </thead>
        <tbody>
          {data.map((r) => (
            <tr key={r.id}>
              <td>{r.form}</td>
              <td>{r.period}</td>
              <td>{dateText(r.dueDate)}</td>
              <td>{r.filedDate ? dateText(r.filedDate) : 'Not filed'}</td>
              <td>{r.reference}</td>
              <td className="text-right">{amount(r.tax, 'INR')}</td>
              <td><Status value={r.status} /></td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </Panel>
  );
}

export function TreasuryPanel() {
  const { data, error } = useLoad(() =>
    Promise.all([FinanceBankingService.listBankAccounts(), FinanceService.getInvestments()]),
  );
  if (!data) return <Loading error={error} />;
  const [accounts, investments] = data;
  const byCurrency = [...new Set(accounts.map((a) => a.currency))].map((currency) => ({
    currency,
    total: sum(accounts.filter((a) => a.currency === currency), (a) => a.currentBalance),
  }));
  return (
    <Panel
      href="/finance/cash"
      link="Open cash and bank"
      tiles={[
        ...byCurrency.slice(0, 2).map((c) => ({ label: `Bank balance, ${c.currency}`, value: compactMoney(c.total, c.currency) })),
        { label: 'Invested', value: compactMoney(sum(investments, (i: any) => i.currentValue)) },
        { label: 'Gain on investments', value: compactMoney(sum(investments, (i: any) => Number(i.currentValue) - Number(i.principalAmount))) },
      ]}
    >
      <Heading>Bank accounts</Heading>
      <DataGrid title="Bank accounts">
        <thead>
          <tr><th>Account</th><th>Bank</th><th>Type</th><th>Currency</th><th className="text-right">Balance</th><th>Balance on</th><th>Status</th></tr>
        </thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.id}>
              <td>{a.accountName}</td>
              <td>{a.bankName}</td>
              <td>{a.accountType}</td>
              <td>{a.currency}</td>
              <td className="text-right">{amount(a.currentBalance, a.currency)}</td>
              <td>{dateText(a.balanceAsOfDate)}</td>
              <td><Status value={a.status} /></td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
      <Heading>Investments</Heading>
      <DataGrid title="Investments">
        <thead>
          <tr><th>Investment</th><th>Institution</th><th className="text-right">Principal</th><th className="text-right">Value now</th><th className="text-right">Rate %</th><th>Matures</th><th>Status</th></tr>
        </thead>
        <tbody>
          {investments.map((i: any) => (
            <tr key={i.id}>
              <td>{i.name}</td>
              <td>{i.institution}</td>
              <td className="text-right">{amount(i.principalAmount)}</td>
              <td className="text-right">{amount(i.currentValue)}</td>
              <td className="text-right">{Number(i.interestRate) || 0}</td>
              <td>{i.maturityDate ? dateText(i.maturityDate) : 'No maturity date'}</td>
              <td><Status value={i.status} /></td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </Panel>
  );
}

export function CashForecastPanel() {
  const { data, error } = useLoad<[CashForecast, any[]]>(() =>
    Promise.all([
      FinancialReportsService.getCashForecast({
        horizonDays: 90,
        bucket: 'week',
        collectionEfficiency: 100,
        collectionDelayDays: 0,
        paymentDelayDays: 0,
        includeRunRate: true,
      }),
      FinanceService.getForecastScenarios(),
    ]),
  );
  if (!data) return <Loading error={error} />;
  const [forecast, scenarios] = data;
  return (
    <Panel
      href="/finance/cash/cash-flow-forecast"
      link="Open cash forecast"
      tiles={[
        { label: 'Cash today', value: compactMoney(forecast.totals.openingBalance) },
        { label: 'Expected in, 90 days', value: compactMoney(forecast.totals.receipts) },
        { label: 'Expected out, 90 days', value: compactMoney(forecast.totals.payments) },
        { label: 'Cash after 90 days', value: compactMoney(forecast.totals.closingBalance) },
      ]}
    >
      <Heading>Week by week, from open invoices and recent payments</Heading>
      <DataGrid title="Cash forecast" pageSize={25}>
        <thead>
          <tr><th>Week</th><th className="text-right">Opening</th><th className="text-right">In</th><th className="text-right">Out</th><th className="text-right">Closing</th><th>Position</th></tr>
        </thead>
        <tbody>
          {forecast.periods.map((p) => (
            <tr key={p.start}>
              <td>{p.label}</td>
              <td className="text-right">{amount(p.openingBalance)}</td>
              <td className="text-right">{amount(p.receipts)}</td>
              <td className="text-right">{amount(p.payments)}</td>
              <td className="text-right">{amount(p.closingBalance)}</td>
              <td><Status value={p.status} /></td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
      <Heading>Saved scenarios</Heading>
      <DataGrid title="Forecast scenarios">
        <thead><tr><th>Scenario</th><th className="text-right">Months</th><th className="text-right">Growth %</th><th>Note</th></tr></thead>
        <tbody>
          {scenarios.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td className="text-right">{s.horizonMonths}</td>
              <td className="text-right">{Number(((Number(s.growthRate) || 0) * 100).toFixed(1))}</td>
              <td>{s.assumptions?.note}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </Panel>
  );
}

export function ControlsPanel() {
  const { data, error } = useLoad(() =>
    Promise.all([FinanceService.getAlerts(), FinanceService.getApprovalWorkflows()]),
  );
  if (!data) return <Loading error={error} />;
  const [alerts, workflows] = data;
  return (
    <Panel
      href="/finance/controls"
      link="Open financial controls"
      tiles={[
        { label: 'Alert rules', value: alerts.length },
        { label: 'Alert rules switched on', value: alerts.filter((a: any) => a.isEnabled).length },
        { label: 'Times triggered', value: sum(alerts, (a: any) => a.triggerCount) },
        { label: 'Approval workflows', value: workflows.length },
      ]}
    >
      <Heading>Alert rules</Heading>
      <DataGrid title="Finance alert rules">
        <thead><tr><th>Rule</th><th>Category</th><th>Severity</th><th className="text-right">Limit</th><th>Last triggered</th><th>Status</th></tr></thead>
        <tbody>
          {alerts.map((a: any) => (
            <tr key={a.id}>
              <td>{a.name}</td>
              <td className="capitalize">{a.category}</td>
              <td><Status value={a.severity} /></td>
              <td className="text-right">{Number(a.thresholdValue) || 0}</td>
              <td>{a.lastTriggeredAt ? dateText(a.lastTriggeredAt) : 'Never'}</td>
              <td><Status value={a.isEnabled ? 'active' : 'inactive'} /></td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </Panel>
  );
}
