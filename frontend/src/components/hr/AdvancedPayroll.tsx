'use client';

/**
 * Advanced payroll workspace over the live payroll APIs: payroll runs and their
 * salary slips (/hr/payrolls), the statutory returns prepared from approved
 * payroll (/hr/statutory-filings) and the run's approval trail. Calculation,
 * posting and payment logic all live in the backend; this screen only drives
 * the existing workflow steps and reads their results.
 */

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle,
  Clock,
  DollarSign,
  Download,
  Eye,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Users,
} from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import { exportToCsv } from '@/lib/export';
import {
  PayrollRun,
  PayrollRunsService,
  RUN_STATUS_LABEL,
  SalarySlip,
  apiError,
} from '@/services/payroll-runs.service';
import { HrStatutoryService, ReturnKind, StatutoryReturn } from '@/services/hr-statutory.service';

type Tab = 'runs' | 'calculation' | 'tax' | 'compliance' | 'audit' | 'reports';

const TABS: { id: Tab; label: string }[] = [
  { id: 'runs', label: 'Payroll Runs' },
  { id: 'calculation', label: 'Salary Calculation' },
  { id: 'tax', label: 'Tax (TDS)' },
  { id: 'compliance', label: 'Statutory Compliance' },
  { id: 'audit', label: 'Audit Trail' },
  { id: 'reports', label: 'Reports' },
];

const KIND_LABEL: Record<ReturnKind, string> = {
  pf: 'Provident Fund',
  esi: 'ESI',
  pt: 'Professional Tax',
  tds: 'TDS challan',
};

const STATUS_STYLE: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  Processing: 'bg-yellow-100 text-yellow-700',
  Processed: 'bg-blue-100 text-blue-700',
  Verified: 'bg-indigo-100 text-indigo-700',
  Approved: 'bg-green-100 text-green-700',
  Posted: 'bg-teal-100 text-teal-700',
  Paid: 'bg-emerald-100 text-emerald-700',
  Cancelled: 'bg-red-100 text-red-700',
};

/** Statuses in which the run has computed salary slips. */
const HAS_SLIPS = new Set(['Processed', 'Verified', 'Approved', 'Posted', 'Paid']);

const num = (v: number | string | null | undefined) => {
  const n = typeof v === 'string' ? parseFloat(v) : v ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
};
const inr = (v: number | string | null | undefined) =>
  `₹${num(v).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const fmtDate = (v?: string | null) => (v ? dateTimeText(v, 'en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString('en-IN', { month: 'long' });

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function lastDayOf(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

const AdvancedPayroll: React.FC = () => {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<Tab>('runs');

  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [selectedRunId, setSelectedRunId] = useState<string>('');
  const [slips, setSlips] = useState<SalarySlip[]>([]);
  const [slipsLoading, setSlipsLoading] = useState(false);
  const [slipsError, setSlipsError] = useState<string | null>(null);
  const [selectedSlipId, setSelectedSlipId] = useState<string>('');

  const [slipsModalRun, setSlipsModalRun] = useState<PayrollRun | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await PayrollRunsService.list();
      list.sort((a, b) => b.year - a.year || b.month - a.month);
      setRuns(list);
      setSelectedRunId((cur) => {
        if (cur && list.some((r) => r.id === cur)) return cur;
        return list.find((r) => HAS_SLIPS.has(r.status))?.id ?? list[0]?.id ?? '';
      });
    } catch (e) {
      setError(apiError(e, 'Could not load payroll runs'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  const selectedRun = runs.find((r) => r.id === selectedRunId) ?? null;

  useEffect(() => {
    if (!selectedRun || !HAS_SLIPS.has(selectedRun.status)) {
      setSlips([]);
      setSelectedSlipId('');
      return;
    }
    let cancelled = false;
    setSlipsLoading(true);
    setSlipsError(null);
    PayrollRunsService.slips(selectedRun.id)
      .then((list) => {
        if (cancelled) return;
        setSlips(list);
        setSelectedSlipId((cur) => (list.some((s) => s.id === cur) ? cur : list[0]?.id ?? ''));
      })
      .catch((e) => !cancelled && setSlipsError(apiError(e, 'Could not load salary slips')))
      .finally(() => !cancelled && setSlipsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [selectedRun]);

  const settleRecoveries = async (run: PayrollRun) => {
    setBusy(`${run.id}:settle`);
    try {
      const updated = await PayrollRunsService.settleRecoveries(run.id);
      const left = updated.metadata?.recoveryErrors ?? [];
      toast({
        title: left.length ? `${left.length} recoveries not settled` : `${run.payrollNumber} recoveries settled`,
        description: left.length ? left.join('; ') : 'Loan EMIs, advance instalments and bonuses on these slips are marked recovered.',
        variant: left.length ? 'destructive' : undefined,
      });
      await loadRuns();
    } catch (e) {
      toast({ title: 'Action failed', description: apiError(e, 'Could not settle the recoveries'), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const runAction = async (run: PayrollRun, step: 'process' | 'verify' | 'approve') => {
    setBusy(`${run.id}:${step}`);
    try {
      const updated =
        step === 'process'
          ? await PayrollRunsService.process(run.id)
          : step === 'verify'
            ? await PayrollRunsService.verify(run.id)
            : await PayrollRunsService.approve(run.id);
      toast({
        title: `${run.payrollNumber} ${RUN_STATUS_LABEL[updated.status]?.toLowerCase() ?? updated.status}`,
        description:
          step === 'process'
            ? `${updated.processedEmployees ?? updated.totalEmployees} salary slips computed`
            : undefined,
      });
      await loadRuns();
    } catch (e) {
      toast({ title: 'Action failed', description: apiError(e, 'The payroll step failed'), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const downloadRegister = async (run: PayrollRun) => {
    setBusy(`${run.id}:export`);
    try {
      const list = run.id === selectedRunId && slips.length ? slips : await PayrollRunsService.slips(run.id);
      if (!list.length) {
        toast({ title: 'No salary slips', description: 'Process the run to compute slips first.' });
        return;
      }
      exportToCsv(`${run.payrollNumber}-salary-register`, registerRows(list));
    } catch (e) {
      toast({ title: 'Export failed', description: apiError(e, 'Could not load salary slips'), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  // ---- summary --------------------------------------------------------------
  const summary = useMemo(() => {
    const year = new Date().getFullYear();
    const thisYear = runs.filter((r) => r.year === year && r.status !== 'Cancelled');
    const latest = runs.find((r) => r.status !== 'Cancelled');
    return {
      runsThisYear: thisYear.length,
      grossYtd: thisYear.filter((r) => HAS_SLIPS.has(r.status)).reduce((s, r) => s + num(r.totalGrossSalary), 0),
      netYtd: thisYear.filter((r) => HAS_SLIPS.has(r.status)).reduce((s, r) => s + num(r.totalNetSalary), 0),
      employees: latest?.totalEmployees ?? 0,
      pending: runs.filter((r) => ['Draft', 'Processed', 'Verified'].includes(r.status)).length,
    };
  }, [runs]);

  const runPicker = (
    <div className="flex items-center gap-2">
      <label className="text-sm text-gray-600" htmlFor="ap-run">
        Payroll run
      </label>
      <select
        id="ap-run"
        value={selectedRunId}
        onChange={(e) => setSelectedRunId(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
      >
        {runs.map((r) => (
          <option key={r.id} value={r.id}>
            {r.payrollNumber} · {monthName(r.month)} {r.year} · {r.status}
          </option>
        ))}
      </select>
    </div>
  );

  const slipsState = (needSlip = true) => {
    if (!selectedRun) return <Empty text="No payroll runs yet. Create one from the Payroll Runs tab." />;
    if (!HAS_SLIPS.has(selectedRun.status))
      return <Empty text={`${selectedRun.payrollNumber} is ${selectedRun.status}. Process it to compute salary slips.`} />;
    if (slipsLoading) return <Loading text="Loading salary slips" />;
    if (slipsError) return <ErrorBox text={slipsError} />;
    if (needSlip && !slips.length) return <Empty text="This run has no salary slips." />;
    return null;
  };

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Advanced Payroll</h2>
            <p className="text-gray-600 mt-1">Payroll runs, statutory deductions and returns from live payroll data</p>
          </div>
          <button
            onClick={loadRuns}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-3">
          <Stat icon={<FileText className="h-5 w-5 text-blue-600" />} label="Runs this year" value={String(summary.runsThisYear)} />
          <Stat icon={<Users className="h-5 w-5 text-purple-600" />} label="Employees (latest run)" value={String(summary.employees)} />
          <Stat icon={<DollarSign className="h-5 w-5 text-green-600" />} label="Gross YTD" value={inr(summary.grossYtd)} sub={`Net ${inr(summary.netYtd)}`} />
          <Stat icon={<Clock className="h-5 w-5 text-orange-600" />} label="Runs awaiting a step" value={String(summary.pending)} />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="border-b border-gray-200 flex overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-3">
          {loading && !runs.length ? (
            <Loading text="Loading payroll runs" />
          ) : error ? (
            <ErrorBox text={error} onRetry={loadRuns} />
          ) : (
            <>
              {activeTab === 'runs' && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-semibold text-gray-900">Payroll runs</h3>
                    <button
                      onClick={() => setCreateOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" /> New payroll run
                    </button>
                  </div>
                  {!runs.length ? (
                    <Empty text="No payroll runs yet." />
                  ) : (
                    runs.map((run) => (
                      <div key={run.id} className="border border-gray-200 rounded-lg p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="font-semibold text-gray-900">{run.title || `${monthName(run.month)} ${run.year}`}</h4>
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[run.status] ?? 'bg-gray-100'}`}>
                                {RUN_STATUS_LABEL[run.status] ?? run.status}
                              </span>
                            </div>
                            <p className="text-sm text-gray-600 mt-1">
                              {run.payrollNumber} · {run.startDate?.slice(0, 10)} to {run.endDate?.slice(0, 10)} · pay date{' '}
                              {run.paymentDate?.slice(0, 10)}
                            </p>
                          </div>
                          <div className="grid grid-cols-4 gap-4 text-right text-sm">
                            <Figure label="Employees" value={String(run.totalEmployees ?? 0)} />
                            <Figure label="Gross" value={inr(run.totalGrossSalary)} />
                            <Figure label="Deductions" value={inr(run.totalDeductions)} />
                            <Figure label="Net" value={inr(run.totalNetSalary)} />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 mt-3">
                          {HAS_SLIPS.has(run.status) && (
                            <ActionButton icon={<Eye className="h-4 w-4" />} label="View slips" onClick={() => setSlipsModalRun(run)} />
                          )}
                          {run.status === 'Draft' && (
                            <ActionButton
                              icon={<Calculator className="h-4 w-4" />}
                              label="Calculate"
                              busy={busy === `${run.id}:process`}
                              onClick={() => runAction(run, 'process')}
                            />
                          )}
                          {run.status === 'Processed' && (
                            <ActionButton
                              icon={<CheckCircle className="h-4 w-4" />}
                              label="Verify"
                              busy={busy === `${run.id}:verify`}
                              onClick={() => runAction(run, 'verify')}
                            />
                          )}
                          {run.status === 'Verified' && (
                            <ActionButton
                              icon={<Send className="h-4 w-4" />}
                              label="Approve"
                              busy={busy === `${run.id}:approve`}
                              onClick={() => runAction(run, 'approve')}
                            />
                          )}
                          {run.status === 'Paid' && (
                            <ActionButton
                              icon={<RefreshCw className="h-4 w-4" />}
                              label="Settle recoveries"
                              busy={busy === `${run.id}:settle`}
                              onClick={() => settleRecoveries(run)}
                            />
                          )}
                          {HAS_SLIPS.has(run.status) && (
                            <ActionButton
                              icon={<Download className="h-4 w-4" />}
                              label="Salary register (CSV)"
                              busy={busy === `${run.id}:export`}
                              onClick={() => downloadRegister(run)}
                            />
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'calculation' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {runPicker}
                    {slips.length > 0 && (
                      <select
                        aria-label="Employee"
                        value={selectedSlipId}
                        onChange={(e) => setSelectedSlipId(e.target.value)}
                        className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      >
                        {slips.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.employeeCode} · {s.employeeName}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {slipsState() ?? <SlipBreakdown slip={slips.find((s) => s.id === selectedSlipId) ?? slips[0]} />}
                </div>
              )}

              {activeTab === 'tax' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {runPicker}
                    {slips.length > 0 && selectedRun && (
                      <ActionButton
                        icon={<Download className="h-4 w-4" />}
                        label="Export TDS (CSV)"
                        onClick={() => exportToCsv(`${selectedRun.payrollNumber}-tds`, tdsRows(slips))}
                      />
                    )}
                  </div>
                  {slipsState() ?? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 text-gray-600">
                          <tr>
                            <th className="text-left p-2">Employee</th>
                            <th className="text-left p-2">PAN</th>
                            <th className="text-right p-2">Gross</th>
                            <th className="text-right p-2">PF (employee)</th>
                            <th className="text-right p-2">Professional tax</th>
                            <th className="text-right p-2">TDS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {slips.map((s) => (
                            <tr key={s.id} className="border-t border-gray-100">
                              <td className="p-2">
                                {s.employeeName} <span className="text-gray-500">({s.employeeCode})</span>
                              </td>
                              <td className="p-2">{s.panNumber || <span className="text-red-600">Missing</span>}</td>
                              <td className="p-2 text-right">{inr(s.grossSalary)}</td>
                              <td className="p-2 text-right">{inr(s.pfEmployeeContribution)}</td>
                              <td className="p-2 text-right">{inr(s.professionalTax)}</td>
                              <td className="p-2 text-right font-medium">{inr(s.tds)}</td>
                            </tr>
                          ))}
                          <tr className="border-t-2 border-gray-300 font-semibold">
                            <td className="p-2" colSpan={2}>
                              Total ({slips.filter((s) => num(s.tds) > 0).length} employees with TDS)
                            </td>
                            <td className="p-2 text-right">{inr(sum(slips, 'grossSalary'))}</td>
                            <td className="p-2 text-right">{inr(sum(slips, 'pfEmployeeContribution'))}</td>
                            <td className="p-2 text-right">{inr(sum(slips, 'professionalTax'))}</td>
                            <td className="p-2 text-right">{inr(sum(slips, 'tds'))}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'compliance' && <ComplianceTab />}

              {activeTab === 'audit' && (
                <div className="space-y-3">
                  {runPicker}
                  {!selectedRun ? <Empty text="No payroll runs yet." /> : <AuditTrail run={selectedRun} />}
                </div>
              )}

              {activeTab === 'reports' && <ReportsTab run={selectedRun} slips={slips} picker={runPicker} state={slipsState(false)} />}
            </>
          )}
        </div>
      </div>

      {slipsModalRun && <SlipsModal run={slipsModalRun} onClose={() => setSlipsModalRun(null)} />}
      {createOpen && (
        <CreateRunModal
          onClose={() => setCreateOpen(false)}
          onCreated={async (run) => {
            setCreateOpen(false);
            toast({ title: `Payroll run ${run.payrollNumber} created`, description: 'Calculate it to compute salary slips.' });
            await loadRuns();
          }}
        />
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Helpers and sub-components
// ---------------------------------------------------------------------------

function sum(slips: SalarySlip[], key: keyof SalarySlip) {
  return slips.reduce((s, x) => s + num(x[key] as number | string), 0);
}

function registerRows(list: SalarySlip[]) {
  return list.map((s) => ({
    slipNumber: s.slipNumber,
    employeeCode: s.employeeCode,
    employeeName: s.employeeName,
    department: s.department ?? '',
    designation: s.designation ?? '',
    workingDays: s.workingDays,
    paidDays: s.paidDays,
    lopDays: s.lopDays,
    ...Object.fromEntries((s.earnings ?? []).map((l) => [`earning: ${l.component}`, l.amount])),
    grossSalary: num(s.grossSalary),
    ...Object.fromEntries((s.deductions ?? []).map((l) => [`deduction: ${l.component}`, l.amount])),
    totalDeductions: num(s.totalDeductions),
    netSalary: num(s.netSalary),
    pfEmployer: num(s.pfEmployerContribution),
    esiEmployer: num(s.esiEmployerContribution),
    status: s.status,
  }));
}

function tdsRows(list: SalarySlip[]) {
  return list.map((s) => ({
    employeeCode: s.employeeCode,
    employeeName: s.employeeName,
    pan: s.panNumber ?? '',
    month: s.month,
    year: s.year,
    gross: num(s.grossSalary),
    pfEmployee: num(s.pfEmployeeContribution),
    professionalTax: num(s.professionalTax),
    tds: num(s.tds),
  }));
}

function statutoryRows(list: SalarySlip[]) {
  return list.map((s) => ({
    employeeCode: s.employeeCode,
    employeeName: s.employeeName,
    pfNumber: s.pfNumber ?? '',
    esiNumber: s.esiNumber ?? '',
    pfEmployee: num(s.pfEmployeeContribution),
    pfEmployer: num(s.pfEmployerContribution),
    esiEmployee: num(s.esiEmployeeContribution),
    esiEmployer: num(s.esiEmployerContribution),
    professionalTax: num(s.professionalTax),
    tds: num(s.tds),
  }));
}

function departmentRows(list: SalarySlip[]) {
  const by = new Map<string, { department: string; employees: number; gross: number; deductions: number; net: number }>();
  for (const s of list) {
    const key = s.department || 'Unassigned';
    const row = by.get(key) ?? { department: key, employees: 0, gross: 0, deductions: 0, net: 0 };
    row.employees += 1;
    row.gross += num(s.grossSalary);
    row.deductions += num(s.totalDeductions);
    row.net += num(s.netSalary);
    by.set(key, row);
  }
  return Array.from(by.values()).sort((a, b) => b.gross - a.gross);
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="border border-gray-200 rounded-lg p-3">
      <div className="flex items-center gap-2 text-sm text-gray-600">
        {icon}
        {label}
      </div>
      <p className="text-xl font-bold text-gray-900 mt-1">{value}</p>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-gray-500 text-xs">{label}</p>
      <p className="font-semibold text-gray-900">{value}</p>
    </div>
  );
}

function ActionButton({
  icon,
  label,
  onClick,
  busy,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  busy?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="flex items-center gap-2 px-3 py-1.5 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {label}
    </button>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-gray-500">
      <Loader2 className="h-5 w-5 animate-spin" /> {text}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="py-10 text-center text-gray-500">{text}</div>;
}

function ErrorBox({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-red-50 text-red-700 text-sm">
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" /> {text}
      </span>
      {onRetry && (
        <button onClick={onRetry} className="underline">
          Retry
        </button>
      )}
    </div>
  );
}

function SlipBreakdown({ slip }: { slip?: SalarySlip }) {
  if (!slip) return null;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <div className="border border-gray-200 rounded-lg p-3">
        <h4 className="font-semibold text-gray-900 mb-2">Earnings</h4>
        {(slip.earnings ?? []).map((l) => (
          <Line key={l.component} label={l.component} value={inr(l.amount)} />
        ))}
        <Line label="Gross salary" value={inr(slip.grossSalary)} strong />
      </div>
      <div className="border border-gray-200 rounded-lg p-3">
        <h4 className="font-semibold text-gray-900 mb-2">Deductions</h4>
        {(slip.deductions ?? []).map((l) => (
          <Line key={l.component} label={l.component} value={inr(l.amount)} />
        ))}
        <Line label="Total deductions" value={inr(slip.totalDeductions)} strong />
      </div>
      <div className="border border-gray-200 rounded-lg p-3">
        <h4 className="font-semibold text-gray-900 mb-2">Summary</h4>
        <Line label="Working days" value={String(slip.workingDays)} />
        <Line label="Paid days" value={String(slip.paidDays)} />
        <Line label="Loss of pay days" value={String(slip.lopDays)} />
        <Line label="Employer PF" value={inr(slip.pfEmployerContribution)} />
        <Line label="Employer ESI" value={inr(slip.esiEmployerContribution)} />
        <Line label="Net pay" value={inr(slip.netSalary)} strong />
        <p className="text-xs text-gray-500 mt-2">
          Slip {slip.slipNumber} · {slip.status}
        </p>
      </div>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between text-sm py-1 ${strong ? 'border-t border-gray-200 mt-1 pt-2 font-semibold' : ''}`}>
      <span className="text-gray-700">{label}</span>
      <span className="text-gray-900">{value}</span>
    </div>
  );
}

function SlipsModal({ run, onClose }: { run: PayrollRun; onClose: () => void }) {
  const [list, setList] = useState<SalarySlip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    PayrollRunsService.slips(run.id)
      .then(setList)
      .catch((e) => setError(apiError(e, 'Could not load salary slips')));
  }, [run.id]);
  return (
    <ModalWrapper isOpen onClose={onClose} title={`${run.payrollNumber} salary slips`} size="xl">
      {error ? (
        <ErrorBox text={error} />
      ) : !list ? (
        <Loading text="Loading salary slips" />
      ) : !list.length ? (
        <Empty text="This run has no salary slips." />
      ) : (
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 sticky top-0">
              <tr>
                <th className="text-left p-2">Employee</th>
                <th className="text-left p-2">Department</th>
                <th className="text-right p-2">Paid days</th>
                <th className="text-right p-2">Gross</th>
                <th className="text-right p-2">Deductions</th>
                <th className="text-right p-2">Net</th>
                <th className="text-left p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="border-t border-gray-100">
                  <td className="p-2">
                    {s.employeeName} <span className="text-gray-500">({s.employeeCode})</span>
                  </td>
                  <td className="p-2">{s.department ?? ''}</td>
                  <td className="p-2 text-right">
                    {s.paidDays}/{s.workingDays}
                  </td>
                  <td className="p-2 text-right">{inr(s.grossSalary)}</td>
                  <td className="p-2 text-right">{inr(s.totalDeductions)}</td>
                  <td className="p-2 text-right font-medium">{inr(s.netSalary)}</td>
                  <td className="p-2">{s.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ModalWrapper>
  );
}

function CreateRunModal({ onClose, onCreated }: { onClose: () => void; onCreated: (run: PayrollRun) => void }) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [title, setTitle] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = `${year}-${pad(month)}-01`;
  const end = `${year}-${pad(month)}-${pad(lastDayOf(year, month))}`;

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const run = await PayrollRunsService.create({
        title: title.trim() || `Payroll ${monthName(month)} ${year}`,
        month,
        year,
        startDate: start,
        endDate: end,
        paymentDate: paymentDate || end,
        remarks: remarks.trim() || undefined,
      });
      onCreated(run);
    } catch (e) {
      setError(apiError(e, 'Could not create the payroll run'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalWrapper
      isOpen
      onClose={onClose}
      title="New payroll run"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Creating…' : 'Create run'}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBox text={error} />}
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Month
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="mt-1 w-full px-3 py-2 border rounded-lg">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {monthName(m)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Year
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="mt-1 w-full px-3 py-2 border rounded-lg"
            />
          </label>
        </div>
        <label className="block text-sm">
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`Payroll ${monthName(month)} ${year}`}
            className="mt-1 w-full px-3 py-2 border rounded-lg"
          />
        </label>
        <p className="text-xs text-gray-500">
          Pay period {start} to {end}
        </p>
        <label className="block text-sm">
          Payment date
          <input
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            className="mt-1 w-full px-3 py-2 border rounded-lg"
          />
        </label>
        <label className="block text-sm">
          Remarks
          <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} className="mt-1 w-full px-3 py-2 border rounded-lg" />
        </label>
      </div>
    </ModalWrapper>
  );
}

function AuditTrail({ run }: { run: PayrollRun }) {
  const steps: { label: string; by?: string | null; at?: string | null }[] = [
    { label: 'Processed (slips computed)', by: run.processedBy, at: run.processedAt },
    { label: 'Verified', by: run.verifiedBy, at: run.verifiedAt },
    { label: 'Approved', by: run.approvedBy, at: run.approvedAt },
    { label: 'Posted to ledger', by: run.postedBy, at: run.postedAt },
    { label: 'Marked as paid', by: run.paidBy, at: run.paidAt },
  ];
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg">
        <FileText className="h-5 w-5 text-blue-600 mt-0.5" />
        <div>
          <p className="font-medium text-gray-900">Created</p>
          <p className="text-sm text-gray-600">{run.createdBy ? `by ${run.createdBy}` : 'Creator not recorded'}</p>
        </div>
      </div>
      {steps.map((s) => (
        <div key={s.label} className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg">
          {s.at ? <CheckCircle className="h-5 w-5 text-green-600 mt-0.5" /> : <Clock className="h-5 w-5 text-gray-400 mt-0.5" />}
          <div>
            <p className={`font-medium ${s.at ? 'text-gray-900' : 'text-gray-500'}`}>{s.label}</p>
            <p className="text-sm text-gray-600">{s.at ? `${fmtDate(s.at)}${s.by ? ` by ${s.by}` : ''}` : 'Not yet'}</p>
          </div>
        </div>
      ))}
      {run.status === 'Cancelled' && (
        <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">Cancelled{run.remarks ? `: ${run.remarks}` : ''}</div>
      )}
      {run.journalEntryId && <p className="text-xs text-gray-500">Salary journal {run.journalEntryId}</p>}
      {run.paymentReferenceNumber && <p className="text-xs text-gray-500">Payment reference {run.paymentReferenceNumber}</p>}
    </div>
  );
}

function ComplianceTab() {
  const { toast } = useToast();
  const now = new Date();
  const [kind, setKind] = useState<ReturnKind>('pf');
  const [returns, setReturns] = useState<StatutoryReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [genMonth, setGenMonth] = useState(now.getMonth() === 0 ? 12 : now.getMonth());
  const [genYear, setGenYear] = useState(now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
  const [generating, setGenerating] = useState(false);
  const [filing, setFiling] = useState<StatutoryReturn | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await HrStatutoryService.list(kind);
      list.sort((a, b) => ((b.details?.year ?? 0) - (a.details?.year ?? 0)) || ((b.details?.month ?? 0) - (a.details?.month ?? 0)));
      setReturns(list);
    } catch (e) {
      setError(apiError(e, 'Could not load statutory returns'));
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    load();
  }, [load]);

  const generate = async () => {
    setGenerating(true);
    try {
      const r = await HrStatutoryService.generate(kind, genMonth, genYear);
      toast({ title: `${KIND_LABEL[kind]} return prepared`, description: `${r.period}: ${inr(r.amount)}` });
      await load();
    } catch (e) {
      toast({ title: 'Could not prepare the return', description: apiError(e, 'Generation failed'), variant: 'destructive' });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Return
          <select value={kind} onChange={(e) => setKind(e.target.value as ReturnKind)} className="mt-1 block px-3 py-2 border rounded-lg">
            {(Object.keys(KIND_LABEL) as ReturnKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Month
          <select value={genMonth} onChange={(e) => setGenMonth(Number(e.target.value))} className="mt-1 block px-3 py-2 border rounded-lg">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Year
          <input
            type="number"
            value={genYear}
            onChange={(e) => setGenYear(Number(e.target.value))}
            className="mt-1 block w-28 px-3 py-2 border rounded-lg"
          />
        </label>
        <button
          onClick={generate}
          disabled={generating}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
          Prepare return
        </button>
      </div>
      <p className="text-xs text-gray-500">Returns are prepared from the month&apos;s approved payroll runs.</p>

      {loading ? (
        <Loading text="Loading returns" />
      ) : error ? (
        <ErrorBox text={error} onRetry={load} />
      ) : !returns.length ? (
        <Empty text={`No ${KIND_LABEL[kind]} returns prepared yet.`} />
      ) : (
        returns.map((r) => {
          const d = r.details ?? {};
          const overdue = r.status !== 'filed' && d.dueDate && new Date(d.dueDate) < new Date();
          return (
            <div key={r.id} className="border border-gray-200 rounded-lg p-3 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-gray-900">
                    {KIND_LABEL[kind]} · {r.period}
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      r.status === 'filed' ? 'bg-green-100 text-green-700' : overdue ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    {r.status === 'filed' ? (d.late ? 'Filed late' : 'Filed') : overdue ? 'Overdue' : 'Prepared, not filed'}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mt-1">
                  {d.employees ?? 0} employees · wages {inr(d.wages)} · employee {inr(d.employeeShare)} · employer {inr(d.employerShare)}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {d.dueDate && `Due ${d.dueDate.slice(0, 10)}`}
                  {d.challanNumber && ` · challan ${d.challanNumber} paid ${d.paidOn?.slice(0, 10) ?? ''}`}
                  {d.acknowledgementNumber && ` · ack ${d.acknowledgementNumber}`}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <p className="text-lg font-bold text-gray-900">{inr(r.amount)}</p>
                <div className="flex gap-2">
                  {d.lines && (d.lines ?? []).length > 0 && (
                    <ActionButton
                      icon={<Download className="h-4 w-4" />}
                      label="Lines (CSV)"
                      onClick={() => exportToCsv(`${kind}-return-${r.period}`, d.lines ?? [])}
                    />
                  )}
                  {r.status === 'generated' && (
                    <ActionButton icon={<Send className="h-4 w-4" />} label="File return" onClick={() => setFiling(r)} />
                  )}
                </div>
              </div>
            </div>
          );
        })
      )}

      {filing && (
        <FileReturnModal
          ret={filing}
          onClose={() => setFiling(null)}
          onFiled={async () => {
            setFiling(null);
            toast({ title: 'Return filed' });
            await load();
          }}
        />
      )}
    </div>
  );
}

function FileReturnModal({ ret, onClose, onFiled }: { ret: StatutoryReturn; onClose: () => void; onFiled: () => void }) {
  const [challanNumber, setChallanNumber] = useState('');
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [ack, setAck] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!challanNumber.trim()) {
      setError('Enter the challan number');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await HrStatutoryService.file(ret.id, {
        challanNumber: challanNumber.trim(),
        paidOn,
        acknowledgementNumber: ack.trim() || undefined,
      });
      onFiled();
    } catch (e) {
      setError(apiError(e, 'Could not file the return'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalWrapper
      isOpen
      onClose={onClose}
      title={`File return · ${ret.period}`}
      description={`Amount ${inr(ret.amount)}`}
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Filing…' : 'Record filing'}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBox text={error} />}
        <label className="block text-sm">
          Challan number
          <input value={challanNumber} onChange={(e) => setChallanNumber(e.target.value)} className="mt-1 w-full px-3 py-2 border rounded-lg" />
        </label>
        <label className="block text-sm">
          Paid on
          <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="mt-1 w-full px-3 py-2 border rounded-lg" />
        </label>
        <label className="block text-sm">
          Acknowledgement number (optional)
          <input value={ack} onChange={(e) => setAck(e.target.value)} className="mt-1 w-full px-3 py-2 border rounded-lg" />
        </label>
      </div>
    </ModalWrapper>
  );
}

function ReportsTab({
  run,
  slips,
  picker,
  state,
}: {
  run: PayrollRun | null;
  slips: SalarySlip[];
  picker: React.ReactNode;
  state: React.ReactNode;
}) {
  const { toast } = useToast();
  const [ytdBusy, setYtdBusy] = useState(false);
  const year = run?.year ?? new Date().getFullYear();

  const exportYtd = async () => {
    setYtdBusy(true);
    try {
      const all = (await PayrollRunsService.allSlips({ year })).filter((s) => s.status !== 'Cancelled');
      if (!all.length) {
        toast({ title: 'No salary slips', description: `No slips found for ${year}.` });
        return;
      }
      const by = new Map<string, Record<string, string | number>>();
      for (const s of all) {
        const row =
          by.get(s.employeeId) ??
          ({ employeeCode: s.employeeCode, employeeName: s.employeeName, months: 0, gross: 0, deductions: 0, net: 0, pf: 0, esi: 0, pt: 0, tds: 0 } as Record<
            string,
            string | number
          >);
        row.months = (row.months as number) + 1;
        row.gross = (row.gross as number) + num(s.grossSalary);
        row.deductions = (row.deductions as number) + num(s.totalDeductions);
        row.net = (row.net as number) + num(s.netSalary);
        row.pf = (row.pf as number) + num(s.pfEmployeeContribution);
        row.esi = (row.esi as number) + num(s.esiEmployeeContribution);
        row.pt = (row.pt as number) + num(s.professionalTax);
        row.tds = (row.tds as number) + num(s.tds);
        by.set(s.employeeId, row);
      }
      exportToCsv(`payroll-ytd-${year}`, Array.from(by.values()));
    } catch (e) {
      toast({ title: 'Export failed', description: apiError(e, 'Could not load salary slips'), variant: 'destructive' });
    } finally {
      setYtdBusy(false);
    }
  };

  const runReports: { title: string; description: string; rows: () => object[]; file: string }[] = run
    ? [
        { title: 'Salary register', description: 'Every slip with each earning and deduction', rows: () => registerRows(slips), file: 'salary-register' },
        { title: 'Department summary', description: 'Headcount, gross, deductions and net by department', rows: () => departmentRows(slips), file: 'department-summary' },
        { title: 'Statutory deductions', description: 'PF, ESI, professional tax and TDS per employee', rows: () => statutoryRows(slips), file: 'statutory-deductions' },
        { title: 'TDS working', description: 'Gross, PF, professional tax and TDS with PAN', rows: () => tdsRows(slips), file: 'tds' },
      ]
    : [];

  return (
    <div className="space-y-3">
      {picker}
      {state ?? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {runReports.map((r) => (
            <div key={r.title} className="border border-gray-200 rounded-lg p-3 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-semibold text-gray-900">{r.title}</h4>
                <p className="text-sm text-gray-600">{r.description}</p>
              </div>
              <ActionButton
                icon={<Download className="h-4 w-4" />}
                label="CSV"
                onClick={() =>
                  slips.length
                    ? exportToCsv(`${run!.payrollNumber}-${r.file}`, r.rows())
                    : toast({ title: 'No salary slips', description: 'This run has no slips to export.' })
                }
              />
            </div>
          ))}
        </div>
      )}
      <div className="border border-gray-200 rounded-lg p-3 flex items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold text-gray-900">Year to date ({year})</h4>
          <p className="text-sm text-gray-600">Per-employee totals across every salary slip of the year</p>
        </div>
        <ActionButton icon={<Download className="h-4 w-4" />} label="CSV" busy={ytdBusy} onClick={exportYtd} />
      </div>
    </div>
  );
}

export default AdvancedPayroll;
