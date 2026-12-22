'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle,
  Download,
  Link2,
  Play,
  Printer,
  RefreshCw,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { exportToCsv } from '@/lib/export';
import {
  BankAccount,
  BankReconciliation,
  FinanceBankingService,
  isoDay,
  LedgerAccount,
  money,
  ReconciliationWorkspace,
  StatementLine,
  StatementLineInput,
} from '@/services/finance-banking.service';

const INPUT = 'w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm';
const amountOf = (s: StatementLine) => Number(s.creditAmount) - Number(s.debitAmount);

/** Splits one CSV line, honouring quoted fields. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

/** Turns dd/mm/yyyy, dd-mm-yyyy or yyyy-mm-dd into yyyy-mm-dd. */
function toIsoDate(v: string): string {
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  const d = new Date(s);
  return isNaN(+d) ? '' : d.toISOString().slice(0, 10);
}

/**
 * Bank statement CSV with a header row: date, description/narration,
 * reference/cheque, debit/withdrawal, credit/deposit, balance. Only what the
 * file contains is imported.
 */
function parseStatement(text: string): { lines: StatementLineInput[]; errors: string[] } {
  const rows = text.split(/\r?\n/).filter((l) => l.trim());
  if (rows.length < 2) return { lines: [], errors: ['The file has no data rows'] };
  const head = splitCsv(rows[0]).map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iDate = col('date', 'transactiondate', 'txndate', 'valuedate');
  const iDesc = col('description', 'narration', 'particulars', 'details');
  const iRef = col('reference', 'referencenumber', 'refno', 'ref', 'utr');
  const iChq = col('cheque', 'chequenumber', 'chequeno', 'chqno');
  const iDr = col('debit', 'debitamount', 'withdrawal', 'withdrawals', 'withdrawalamt');
  const iCr = col('credit', 'creditamount', 'deposit', 'deposits', 'depositamt');
  const iBal = col('balance', 'closingbalance', 'runningbalance');
  const errors: string[] = [];
  if (iDate < 0 || iDesc < 0 || (iDr < 0 && iCr < 0)) {
    return { lines: [], errors: ['The header needs date, description and debit/credit columns'] };
  }
  const num = (v?: string) => Number((v ?? '').replace(/[^0-9.-]/g, '')) || 0;
  const lines: StatementLineInput[] = [];
  rows.slice(1).forEach((row, i) => {
    const c = splitCsv(row);
    const date = toIsoDate(c[iDate] ?? '');
    const debitAmount = iDr >= 0 ? Math.abs(num(c[iDr])) : 0;
    const creditAmount = iCr >= 0 ? Math.abs(num(c[iCr])) : 0;
    if (!date) return errors.push(`Row ${i + 2}: no date`);
    if (!debitAmount && !creditAmount) return errors.push(`Row ${i + 2}: no amount`);
    lines.push({
      transactionDate: date,
      description: (c[iDesc] || '-').slice(0, 1000),
      referenceNumber: iRef >= 0 ? c[iRef] || undefined : undefined,
      chequeNumber: iChq >= 0 ? c[iChq] || undefined : undefined,
      debitAmount,
      creditAmount,
      balance: iBal >= 0 ? num(c[iBal]) : undefined,
    });
  });
  return { lines, errors };
}

function BankReconciliationInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [accountId, setAccountId] = useState<string>(params.get('bankAccountId') ?? '');
  const [history, setHistory] = useState<BankReconciliation[]>([]);
  const [ws, setWs] = useState<ReconciliationWorkspace | null>(null);
  const [recId, setRecId] = useState<string | null>(params.get('reconciliationId'));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pickS, setPickS] = useState<Set<string>>(new Set());
  const [pickL, setPickL] = useState<Set<string>>(new Set());
  const [showMatched, setShowMatched] = useState(false);
  const [starting, setStarting] = useState<null | { start: string; end: string; opening: string; closing: string; notes: string }>(null);
  const [importing, setImporting] = useState<null | { lines: StatementLineInput[]; errors: string[]; fileName: string }>(null);
  const [adjusting, setAdjusting] = useState<null | { line: StatementLine; accountId: string; description: string }>(null);
  const [adjustAccounts, setAdjustAccounts] = useState<LedgerAccount[]>([]);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const account = accounts.find((a) => a.id === accountId) ?? null;
  const rec = ws?.reconciliation ?? null;
  const editable = rec?.status === 'In Progress';

  useEffect(() => {
    FinanceBankingService.listBankAccounts()
      .then((rows) => {
        setAccounts(rows);
        if (!accountId && rows.length) setAccountId((rows.find((r) => r.isDefault) ?? rows[0]).id);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadHistory = useCallback(async () => {
    if (!accountId) return;
    try {
      const rows = await FinanceBankingService.listReconciliations(accountId);
      setHistory(rows);
      setRecId((cur) => cur && rows.some((r) => r.id === cur) ? cur : rows.find((r) => r.status === 'In Progress')?.id ?? rows[0]?.id ?? null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [accountId]);

  useEffect(() => {
    setWs(null);
    loadHistory();
    if (accountId) router.replace(`/finance/cash/bank-reconciliation?bankAccountId=${accountId}`);
  }, [accountId, loadHistory, router]);

  const loadWorkspace = useCallback(async () => {
    if (!recId) {
      setWs(null);
      return;
    }
    try {
      setWs(await FinanceBankingService.workspace(recId));
      setPickS(new Set());
      setPickL(new Set());
    } catch (e: any) {
      setError(e.message);
    }
  }, [recId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  /** Runs an action, then refreshes the account, history and workspace. */
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (done) setNotice(done);
      await Promise.all([loadHistory(), loadWorkspace(), FinanceBankingService.listBankAccounts().then(setAccounts)]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const matchGroupOf = useMemo(() => {
    const byS = new Map<string, string>();
    const byL = new Map<string, string>();
    ws?.matches.forEach((m) => {
      if (m.bankStatementId && m.matchGroup) byS.set(m.bankStatementId, m.matchGroup);
      if (m.generalLedgerId && m.matchGroup) byL.set(m.generalLedgerId, m.matchGroup);
    });
    return { byS, byL };
  }, [ws]);

  const statementRows = (ws?.statementLines ?? []).filter((s) => showMatched || !s.isMatched);
  const ledgerRows = (ws?.ledgerLines ?? []).filter((l) => showMatched || !l.isReconciled);
  const pickedS = (ws?.statementLines ?? []).filter((s) => pickS.has(s.id));
  const pickedL = (ws?.ledgerLines ?? []).filter((l) => pickL.has(l.id));
  const pickedBank = pickedS.reduce((a, s) => a + amountOf(s), 0);
  const pickedBook = pickedL.reduce((a, l) => a + l.debitAmount - l.creditAmount, 0);
  const canMatch =
    editable && pickedS.length > 0 && pickedL.length > 0 && !(pickedS.length > 1 && pickedL.length > 1) &&
    Math.abs(pickedBank - pickedBook) < 0.005;

  const toggle = (set: Set<string>, id: string, update: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update(next);
  };

  const openStart = () => {
    const last = history.find((h) => h.status !== 'In Progress');
    const start = last ? new Date(new Date(isoDay(last.statementEndDate)).getTime() + 86_400_000).toISOString().slice(0, 10) : '';
    setDialogError(null);
    setStarting({
      start,
      end: '',
      opening: last ? String(Number(last.closingBalancePerBank)) : String(Number(account?.openingBalance ?? 0)),
      closing: '',
      notes: '',
    });
  };

  const submitStart = async () => {
    if (!starting || !accountId) return;
    if (!starting.start || !starting.end || starting.closing === '') {
      setDialogError('Statement dates and closing balance are required');
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      const w = await FinanceBankingService.startReconciliation({
        bankAccountId: accountId,
        statementStartDate: starting.start,
        statementEndDate: starting.end,
        openingBalancePerBank: Number(starting.opening) || 0,
        closingBalancePerBank: Number(starting.closing) || 0,
        notes: starting.notes || undefined,
      });
      setStarting(null);
      setRecId(w.reconciliation.id);
      await loadHistory();
      setWs(w);
    } catch (e: any) {
      setDialogError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const parsed = parseStatement(await file.text());
    setDialogError(null);
    setImporting({ ...parsed, fileName: file.name });
  };

  const submitImport = async () => {
    if (!importing || !accountId) return;
    if ((importing.lines ?? []).length === 0) {
      setDialogError('Nothing to import');
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      const r = await FinanceBankingService.importStatement(accountId, importing.lines);
      setImporting(null);
      setNotice(`Imported ${r.imported} line(s)${r.skipped ? `, ${r.skipped} already imported` : ''}`);
      await Promise.all([loadWorkspace(), FinanceBankingService.listBankAccounts().then(setAccounts)]);
    } catch (e: any) {
      setDialogError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openAdjust = async (line: StatementLine) => {
    setDialogError(null);
    setAdjusting({ line, accountId: '', description: line.description });
    if (adjustAccounts.length === 0) {
      try {
        const [exp, inc] = await Promise.all([
          FinanceBankingService.ledgerAccounts('Expense'),
          FinanceBankingService.ledgerAccounts('Income'),
        ]);
        setAdjustAccounts([...exp, ...inc]);
      } catch (e: any) {
        setDialogError(e.message);
      }
    }
  };

  const submitAdjust = async () => {
    if (!adjusting || !rec) return;
    if (!adjusting.accountId) {
      setDialogError('Choose the account to post against');
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      setWs(await FinanceBankingService.postAdjustment(rec.id, adjusting.line.id, adjusting.accountId, adjusting.description));
      setAdjusting(null);
      setNotice('Adjusting entry posted and matched');
    } catch (e: any) {
      setDialogError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!ws) return;
    const s = ws.summary;
    exportToCsv(`${rec?.reconciliationNumber ?? 'reconciliation'}.csv`, [
      { section: 'Proof', item: 'Balance per bank statement', amount: s.bankBalance },
      { section: 'Proof', item: 'Add: deposits in transit', amount: s.depositsInTransit },
      { section: 'Proof', item: 'Less: outstanding payments', amount: -s.outstandingPayments },
      { section: 'Proof', item: 'Adjusted bank balance', amount: s.adjustedBankBalance },
      { section: 'Proof', item: 'Balance per books', amount: s.bookBalance },
      { section: 'Proof', item: 'Add: credits not in books', amount: s.unrecordedCredits },
      { section: 'Proof', item: 'Less: debits not in books', amount: -s.unrecordedDebits },
      { section: 'Proof', item: 'Adjusted book balance', amount: s.adjustedBookBalance },
      { section: 'Proof', item: 'Difference', amount: s.difference },
      ...ws.statementLines.map((l) => ({
        section: 'Statement',
        date: isoDay(l.transactionDate),
        item: l.description,
        reference: l.referenceNumber ?? l.chequeNumber ?? '',
        amount: amountOf(l),
        matched: l.isMatched ? 'yes' : 'no',
      })),
      ...ws.ledgerLines.map((l) => ({
        section: 'Books',
        date: isoDay(l.postingDate),
        item: l.description ?? '',
        reference: l.referenceNumber ?? '',
        amount: l.debitAmount - l.creditAmount,
        matched: l.isReconciled ? 'yes' : 'no',
      })),
    ]);
  };

  const s = ws?.summary;

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bank Reconciliation</h1>
          <p className="text-sm text-gray-600">Match the bank statement to the entries posted to the bank&apos;s ledger account</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={accountId} onChange={(e) => { setRecId(null); setAccountId(e.target.value); }} className="px-3 py-2 border rounded-lg text-sm">
            {accounts.length === 0 && <option value="">No bank accounts</option>}
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.accountName} ({a.accountNumber})</option>
            ))}
          </select>
          <label className={`flex items-center gap-2 px-3 py-2 border rounded-lg text-sm cursor-pointer hover:bg-gray-50 ${!accountId ? 'opacity-50 pointer-events-none' : ''}`}>
            <Upload className="h-4 w-4" /> Import Statement
            <input type="file" accept=".csv,text/csv" onChange={onFile} className="hidden" />
          </label>
          <button onClick={openStart} disabled={!accountId || !!account?.openReconciliationId || busy} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
            <Play className="h-4 w-4" /> New Reconciliation
          </button>
        </div>
      </div>

      {error && <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>}
      {notice && <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700"><CheckCircle className="h-4 w-4" />{notice}</div>}
      {account && !account.glAccountId && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
          {account.accountName} is not linked to a ledger account. Link it on the Bank Accounts page before reconciling.
        </div>
      )}
      {loading && <p className="text-sm text-gray-500">Loading…</p>}

      {history.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {history.map((h) => (
            <button key={h.id} onClick={() => setRecId(h.id)} className={`px-3 py-1.5 rounded-lg border text-xs ${h.id === recId ? 'bg-blue-50 border-blue-400 text-blue-800' : 'bg-white hover:bg-gray-50'}`}>
              {h.reconciliationNumber} · {isoDay(h.statementStartDate)} to {isoDay(h.statementEndDate)} · {h.status}
            </button>
          ))}
        </div>
      )}

      {!ws && !loading && accountId && (
        <div className="p-6 bg-white border rounded-lg text-sm text-gray-600">
          No reconciliation yet. Import the bank statement, then start a reconciliation for its period.
        </div>
      )}

      {ws && rec && s && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border rounded-lg p-3">
            <div className="text-sm">
              <span className="font-semibold">{rec.reconciliationNumber}</span> · {isoDay(rec.statementStartDate)} to {isoDay(rec.statementEndDate)} ·{' '}
              <span className={rec.status === 'Approved' ? 'text-green-700' : rec.status === 'Completed' ? 'text-blue-700' : 'text-amber-700'}>{rec.status}</span>
              {rec.reconciledBy && <span className="text-gray-500"> · completed by {rec.reconciledBy}</span>}
              {rec.approvedBy && <span className="text-gray-500"> · approved by {rec.approvedBy}</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {editable && (
                <>
                  <button disabled={busy} onClick={() => run(async () => { const r = await FinanceBankingService.autoMatch(rec.id); setNotice(`Auto-matched ${r.matched} line(s)`); })} className="flex items-center gap-1 px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"><Wand2 className="h-4 w-4" />Auto-match</button>
                  <button disabled={busy || s.difference !== 0 || s.unmatchedStatementLines > 0 || !s.statementAddsUp} title={s.difference !== 0 ? 'The reconciliation must balance first' : undefined} onClick={() => run(() => FinanceBankingService.complete(rec.id), 'Reconciliation completed; another user approves it')} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50"><CheckCircle className="h-4 w-4" />Complete</button>
                  <button disabled={busy} onClick={() => window.confirm('Discard this reconciliation and release its matches?') && run(async () => { await FinanceBankingService.cancelReconciliation(rec.id); setRecId(null); }, 'Reconciliation discarded')} className="flex items-center gap-1 px-3 py-1.5 border border-red-300 text-red-700 rounded-lg text-sm hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" />Discard</button>
                </>
              )}
              {rec.status === 'Completed' && (
                <>
                  <button disabled={busy} onClick={() => run(() => FinanceBankingService.approve(rec.id), 'Reconciliation approved')} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50"><CheckCircle className="h-4 w-4" />Approve</button>
                  <button disabled={busy} onClick={() => run(() => FinanceBankingService.reopen(rec.id), 'Reopened for correction')} className="flex items-center gap-1 px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"><Undo2 className="h-4 w-4" />Reopen</button>
                </>
              )}
              <button onClick={exportCsv} className="flex items-center gap-1 px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50"><Download className="h-4 w-4" />Export</button>
              <button onClick={() => window.print()} className="flex items-center gap-1 px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50"><Printer className="h-4 w-4" />Print</button>
              <button onClick={loadWorkspace} className="flex items-center gap-1 px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50"><RefreshCw className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            <div className="bg-white border rounded-lg p-3 text-sm space-y-1">
              <h3 className="font-semibold mb-1">Bank side</h3>
              <Row label="Balance per statement" value={money(s.bankBalance)} />
              <Row label="Add: deposits in transit" value={money(s.depositsInTransit)} />
              <Row label="Less: outstanding payments" value={money(-s.outstandingPayments)} />
              <Row label="Adjusted bank balance" value={money(s.adjustedBankBalance)} bold />
              {!s.statementAddsUp && (
                <p className="text-xs text-red-700">Opening {money(rec.openingBalancePerBank)} plus the lines gives {money(s.statementComputedClosing)}, not the statement closing balance. A statement line is missing or duplicated.</p>
              )}
            </div>
            <div className="bg-white border rounded-lg p-3 text-sm space-y-1">
              <h3 className="font-semibold mb-1">Book side</h3>
              <Row label="Balance per books" value={money(s.bookBalance)} />
              <Row label="Add: bank credits not in books" value={money(s.unrecordedCredits)} />
              <Row label="Less: bank debits not in books" value={money(-s.unrecordedDebits)} />
              <Row label="Adjusted book balance" value={money(s.adjustedBookBalance)} bold />
              <Row label="Difference" value={money(s.difference)} bold warn={s.difference !== 0} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={showMatched} onChange={(e) => setShowMatched(e.target.checked)} />Show matched lines</label>
            {editable && (
              <>
                <span className="text-gray-600">Selected: statement {money(pickedBank)} · books {money(pickedBook)}</span>
                <button disabled={!canMatch || busy} onClick={() => run(() => FinanceBankingService.match(rec.id, [...pickS], [...pickL]), 'Matched')} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg disabled:opacity-50"><Link2 className="h-4 w-4" />Match selected</button>
              </>
            )}
          </div>

          <div className="grid lg:grid-cols-2 gap-3">
            <div className="bg-white border rounded-lg overflow-x-auto">
              <h3 className="px-3 py-2 font-semibold text-sm border-b">Bank statement ({s.unmatchedStatementLines} unmatched)</h3>
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-gray-600"><tr><th className="p-2"></th><th className="p-2 text-left">Date</th><th className="p-2 text-left">Description</th><th className="p-2 text-right">Amount</th><th className="p-2"></th></tr></thead>
                <tbody>
                  {statementRows.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-gray-500">No statement lines</td></tr>}
                  {statementRows.map((l) => (
                    <tr key={l.id} className={`border-t ${l.isMatched ? 'bg-green-50' : ''}`}>
                      <td className="p-2">{editable && !l.isMatched && <input type="checkbox" checked={pickS.has(l.id)} onChange={() => toggle(pickS, l.id, setPickS)} />}</td>
                      <td className="p-2 whitespace-nowrap">{isoDay(l.transactionDate)}</td>
                      <td className="p-2">{l.description}<div className="text-gray-500">{[l.referenceNumber, l.chequeNumber].filter(Boolean).join(' · ')}</div></td>
                      <td className={`p-2 text-right whitespace-nowrap ${amountOf(l) < 0 ? 'text-red-700' : 'text-green-700'}`}>{money(amountOf(l))}</td>
                      <td className="p-2 whitespace-nowrap text-right">
                        {editable && l.isMatched && matchGroupOf.byS.get(l.id) && (
                          <button onClick={() => run(() => FinanceBankingService.unmatch(rec.id, matchGroupOf.byS.get(l.id)!), 'Unmatched')} className="text-blue-700 hover:underline">Unmatch</button>
                        )}
                        {editable && !l.isMatched && (
                          <button onClick={() => openAdjust(l)} className="text-blue-700 hover:underline">Post to books</button>
                        )}
                        {!l.isMatched && !l.reconciliationId && (
                          <button onClick={() => window.confirm('Delete this imported statement line?') && run(() => FinanceBankingService.deleteStatementLine(l.bankAccountId, l.id), 'Statement line deleted')} className="ml-2 text-red-600 hover:underline">Delete</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-white border rounded-lg overflow-x-auto">
              <h3 className="px-3 py-2 font-semibold text-sm border-b">Books: {ws.bankAccount.accountName} ledger ({s.unmatchedBookLines} open)</h3>
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-gray-600"><tr><th className="p-2"></th><th className="p-2 text-left">Date</th><th className="p-2 text-left">Entry</th><th className="p-2 text-right">Amount</th><th className="p-2"></th></tr></thead>
                <tbody>
                  {ledgerRows.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-gray-500">No open ledger lines</td></tr>}
                  {ledgerRows.map((l) => (
                    <tr key={l.id} className={`border-t ${l.isReconciled ? 'bg-green-50' : ''}`}>
                      <td className="p-2">{editable && !l.isReconciled && <input type="checkbox" checked={pickL.has(l.id)} onChange={() => toggle(pickL, l.id, setPickL)} />}</td>
                      <td className="p-2 whitespace-nowrap">{isoDay(l.postingDate)}</td>
                      <td className="p-2">{l.description}<div className="text-gray-500">{[l.referenceType, l.referenceNumber, l.partyName].filter(Boolean).join(' · ')}</div></td>
                      <td className={`p-2 text-right whitespace-nowrap ${l.debitAmount - l.creditAmount < 0 ? 'text-red-700' : 'text-green-700'}`}>{money(l.debitAmount - l.creditAmount)}</td>
                      <td className="p-2 text-right">
                        {editable && l.isReconciled && matchGroupOf.byL.get(l.id) && (
                          <button onClick={() => run(() => FinanceBankingService.unmatch(rec.id, matchGroupOf.byL.get(l.id)!), 'Unmatched')} className="text-blue-700 hover:underline">Unmatch</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {starting && (
        <Shell title="New reconciliation" subtitle={account?.accountName} onClose={() => setStarting(null)} onSubmit={submitStart} submitLabel="Start" busy={busy} error={dialogError}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label>Statement from<input type="date" value={starting.start} onChange={(e) => setStarting({ ...starting, start: e.target.value })} className={INPUT} /></label>
            <label>Statement to<input type="date" value={starting.end} onChange={(e) => setStarting({ ...starting, end: e.target.value })} className={INPUT} /></label>
            <label>Opening balance per statement<input type="number" step="0.01" value={starting.opening} onChange={(e) => setStarting({ ...starting, opening: e.target.value })} className={INPUT} /></label>
            <label>Closing balance per statement<input type="number" step="0.01" value={starting.closing} onChange={(e) => setStarting({ ...starting, closing: e.target.value })} className={INPUT} /></label>
            <label className="col-span-2">Notes<textarea value={starting.notes} onChange={(e) => setStarting({ ...starting, notes: e.target.value })} className={INPUT} rows={2} /></label>
          </div>
        </Shell>
      )}

      {importing && (
        <Shell title="Import bank statement" subtitle={importing.fileName} onClose={() => setImporting(null)} onSubmit={submitImport} submitLabel={`Import ${(importing.lines ?? []).length} line(s)`} busy={busy} error={dialogError} wide>
          {(importing.errors ?? []).length > 0 && (
            <ul className="text-xs text-amber-800 bg-amber-50 rounded p-2 list-disc pl-5">
              {importing.errors.slice(0, 10).map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}
          <table className="w-full text-xs">
            <thead className="text-gray-600"><tr><th className="text-left p-1">Date</th><th className="text-left p-1">Description</th><th className="text-right p-1">Debit</th><th className="text-right p-1">Credit</th></tr></thead>
            <tbody>
              {importing.lines.slice(0, 50).map((l, i) => (
                <tr key={i} className="border-t"><td className="p-1">{l.transactionDate}</td><td className="p-1">{l.description}</td><td className="p-1 text-right">{l.debitAmount ? money(l.debitAmount) : ''}</td><td className="p-1 text-right">{l.creditAmount ? money(l.creditAmount) : ''}</td></tr>
              ))}
            </tbody>
          </table>
          {(importing.lines ?? []).length > 50 && <p className="text-xs text-gray-500">and {(importing.lines ?? []).length - 50} more</p>}
          <p className="text-xs text-gray-500">Lines already imported are skipped.</p>
        </Shell>
      )}

      {adjusting && (
        <Shell title="Post statement line to the books" subtitle={`${isoDay(adjusting.line.transactionDate)} · ${money(amountOf(adjusting.line))}`} onClose={() => setAdjusting(null)} onSubmit={submitAdjust} submitLabel="Post and match" busy={busy} error={dialogError}>
          <p className="text-sm text-gray-600">For bank charges, interest or direct debits that are on the statement but not yet in the books. A journal is posted against the bank&apos;s ledger account and matched to this line.</p>
          <label className="block text-sm">Account
            <select value={adjusting.accountId} onChange={(e) => setAdjusting({ ...adjusting, accountId: e.target.value })} className={INPUT}>
              <option value="">Choose…</option>
              {adjustAccounts.map((a) => <option key={a.id} value={a.id}>{a.accountCode} {a.accountName} ({a.accountType})</option>)}
            </select>
          </label>
          <label className="block text-sm">Description<input value={adjusting.description} onChange={(e) => setAdjusting({ ...adjusting, description: e.target.value })} className={INPUT} maxLength={500} /></label>
        </Shell>
      )}
    </div>
  );
}

function Row({ label, value, bold, warn }: { label: string; value: string; bold?: boolean; warn?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? 'font-semibold border-t pt-1' : ''} ${warn ? 'text-red-700' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export default function BankReconciliationPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading…</div>}>
      <BankReconciliationInner />
    </Suspense>
  );
}
