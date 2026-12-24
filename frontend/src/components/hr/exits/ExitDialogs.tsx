'use client';

import React, { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';
import { Exit, RESIGNATION_REASONS, exitsService as api } from '@/services/hr-exits.service';
import { Field, Shell, errText, input, num } from '../recruitment/ui';
import { currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

function useSubmit(onDone: (e?: Exit) => void, onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (fn: () => Promise<Exit | unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      onDone(res as Exit);
      onClose();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, submit };
}

type EmployeeOption = { id: string; employeeCode: string; fullName?: string; firstName?: string; lastName?: string; status?: string };

export function ResignationDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (e?: Exit) => void }) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [f, setF] = useState({
    employeeId: '',
    resignationDate: new Date().toISOString().slice(0, 10),
    noticePeriodDays: '',
    requestedLastDay: '',
    resignationReason: 'better_opportunity',
    reasonDetails: '',
    resignationLetterUrl: '',
  });
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });
  useEffect(() => {
    apiClient
      .get('/hr/employees')
      .then((r) => setEmployees((Array.isArray(r.data) ? r.data : []).filter((e: EmployeeOption) => !['Resigned', 'Terminated', 'Retired'].includes(e.status ?? ''))))
      .catch(() => setEmployees([]));
  }, []);
  return (
    <Shell
      title="Record a resignation"
      subtitle="Notice defaults to 30 days (15 on probation); the last working day follows from it unless given."
      onClose={onClose}
      submitLabel="Submit resignation"
      busy={busy}
      error={error}
      wide
      onSubmit={() => {
        if (!f.employeeId) return setError('Choose the employee');
        return submit(() =>
          api.submit({
            employeeId: f.employeeId,
            resignationDate: f.resignationDate || undefined,
            noticePeriodDays: num(f.noticePeriodDays),
            requestedLastDay: f.requestedLastDay || undefined,
            resignationReason: f.resignationReason,
            reasonDetails: f.reasonDetails || undefined,
            resignationLetterUrl: f.resignationLetterUrl || undefined,
          }),
        );
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Employee" wide>
          <select className={input} value={f.employeeId} onChange={set('employeeId')}>
            <option value="">Choose…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.employeeCode} — {e.fullName ?? `${e.firstName} ${e.lastName}`}</option>
            ))}
          </select>
        </Field>
        <Field label="Resignation date"><input type="date" className={input} value={f.resignationDate} onChange={set('resignationDate')} /></Field>
        <Field label="Notice period (days)"><input type="number" min={0} className={input} value={f.noticePeriodDays} onChange={set('noticePeriodDays')} placeholder="30" /></Field>
        <Field label="Requested last day"><input type="date" className={input} value={f.requestedLastDay} onChange={set('requestedLastDay')} /></Field>
        <Field label="Reason">
          <select className={input} value={f.resignationReason} onChange={set('resignationReason')}>
            {Object.entries(RESIGNATION_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Details" wide><textarea rows={3} className={input} value={f.reasonDetails} onChange={set('reasonDetails')} /></Field>
        <Field label="Resignation letter link" wide><input className={input} value={f.resignationLetterUrl} onChange={set('resignationLetterUrl')} /></Field>
      </div>
    </Shell>
  );
}

export function AcceptDialog({ x, onClose, onSaved }: { x: Exit; onClose: () => void; onSaved: (e?: Exit) => void }) {
  const [lastDay, setLastDay] = useState(String(x.requestedLastDay).slice(0, 10));
  const [comments, setComments] = useState('');
  const { busy, error, submit } = useSubmit(onSaved, onClose);
  return (
    <Shell
      title={`Accept ${x.resignationNumber}`}
      subtitle={`${x.employeeName} · ${x.noticePeriodDays} days notice`}
      onClose={onClose}
      submitLabel="Accept and start clearance"
      busy={busy}
      error={error}
      onSubmit={() => submit(() => api.accept(x.id, { approvedLastDay: lastDay, comments: comments || undefined }))}
    >
      <Field label="Approved last working day"><input type="date" className={input} value={lastDay} onChange={(e) => setLastDay(e.target.value)} /></Field>
      <Field label="Comments"><textarea rows={2} className={input} value={comments} onChange={(e) => setComments(e.target.value)} /></Field>
    </Shell>
  );
}

export function EarlyReleaseDialog({ x, onClose, onSaved }: { x: Exit; onClose: () => void; onSaved: (e?: Exit) => void }) {
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  return (
    <Shell
      title={`Early release — ${x.employeeName}`}
      subtitle={`Current last day ${String(x.lastWorkingDay).slice(0, 10)}`}
      onClose={onClose}
      submitLabel="Request early release"
      busy={busy}
      error={error}
      onSubmit={() => {
        if (!date || !reason.trim()) return setError('Date and reason are required');
        return submit(() => api.requestEarlyRelease(x.id, { earlyReleaseDate: date, reason: reason.trim() }));
      }}
    >
      <Field label="Release on"><input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Reason"><textarea rows={2} className={input} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Shell>
  );
}

export function InterviewDialog({ x, onClose, onSaved }: { x: Exit; onClose: () => void; onSaved: (e?: Exit) => void }) {
  const i = x.exitInterview;
  const [f, setF] = useState<Record<string, string>>({
    reasonForLeaving: '', jobSatisfaction: '', managementRating: '', workEnvironment: '', careerGrowth: '', compensation: '',
    workLifeBalance: '', overallExperience: '', likedMost: '', likedLeast: '', suggestions: '', wouldRecommend: '', wouldRejoin: '',
    newEmployer: '', newRole: '', detailedFeedback: '',
  });
  const { busy, error, submit } = useSubmit(onSaved, onClose);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const ratings: Array<[string, string]> = [
    ['jobSatisfaction', 'Job satisfaction'], ['managementRating', 'Management'], ['workEnvironment', 'Work environment'],
    ['careerGrowth', 'Career growth'], ['compensation', 'Compensation'], ['workLifeBalance', 'Work-life balance'], ['overallExperience', 'Overall'],
  ];
  return (
    <Shell
      title={`Exit interview — ${x.employeeName}`}
      subtitle={i ? `Scheduled ${String(i.scheduledDate).slice(0, 10)} with ${i.interviewerName ?? '—'}` : undefined}
      onClose={onClose}
      submitLabel="Save responses"
      busy={busy}
      error={error}
      wide
      onSubmit={() => {
        const body: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(f)) {
          if (v === '') continue;
          if (ratings.some(([r]) => r === k)) body[k] = Number(v);
          else if (k === 'wouldRecommend' || k === 'wouldRejoin') body[k] = v === 'yes';
          else body[k] = v;
        }
        return submit(() => api.recordInterview(x.id, body));
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Main reason for leaving" wide><input className={input} value={f.reasonForLeaving} onChange={set('reasonForLeaving')} /></Field>
        {ratings.map(([k, l]) => (
          <Field key={k} label={`${l} (1-5)`}>
            <select className={input} value={f[k]} onChange={set(k)}>
              <option value="">—</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
            </select>
          </Field>
        ))}
        <Field label="Would recommend us">
          <select className={input} value={f.wouldRecommend} onChange={set('wouldRecommend')}><option value="">—</option><option value="yes">Yes</option><option value="no">No</option></select>
        </Field>
        <Field label="Would rejoin">
          <select className={input} value={f.wouldRejoin} onChange={set('wouldRejoin')}><option value="">—</option><option value="yes">Yes</option><option value="no">No</option></select>
        </Field>
        <Field label="New employer"><input className={input} value={f.newEmployer} onChange={set('newEmployer')} /></Field>
        <Field label="New role"><input className={input} value={f.newRole} onChange={set('newRole')} /></Field>
        <Field label="Liked most" wide><textarea rows={2} className={input} value={f.likedMost} onChange={set('likedMost')} /></Field>
        <Field label="Liked least" wide><textarea rows={2} className={input} value={f.likedLeast} onChange={set('likedLeast')} /></Field>
        <Field label="Suggestions" wide><textarea rows={2} className={input} value={f.suggestions} onChange={set('suggestions')} /></Field>
        <Field label="Interviewer notes" wide><textarea rows={3} className={input} value={f.detailedFeedback} onChange={set('detailedFeedback')} /></Field>
      </div>
    </Shell>
  );
}

export function SettlementDialog({ x, onClose, onSaved }: { x: Exit; onClose: () => void; onSaved: (e?: Exit) => void }) {
  const s = x.settlement;
  const str = (v: unknown) => (v === undefined || v === null || Number(v) === 0 ? '' : String(v));
  const [f, setF] = useState({
    salaryDays: str(s?.otherEarningsDetails?.salaryDays),
    leaveEncashDays: '',
    bonus: str(s?.bonus),
    otherEarnings: str(s?.otherEarnings),
    loanRecovery: str(s?.loanRecovery),
    advanceRecovery: str(s?.advanceRecovery),
    taxDeduction: str(s?.taxDeduction),
    otherDeductions: str(s?.otherDeductions),
    waive: x.earlyReleaseApproved ? 'yes' : s?.otherEarningsDetails?.noticeWaived ? 'yes' : 'no',
    remarks: s?.remarks ?? '',
  });
  const { busy, error, submit } = useSubmit(onSaved, onClose);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={`Full & final — ${x.employeeName}`}
      subtitle="Salary, encashable leave, gratuity, notice shortfall and asset recoveries are worked out from the records; enter what isn't on file."
      onClose={onClose}
      submitLabel={s ? 'Recalculate' : 'Calculate'}
      busy={busy}
      error={error}
      wide
      onSubmit={() =>
        submit(() =>
          api.calculate(x.id, {
            salaryDays: num(f.salaryDays),
            leaveEncashDays: num(f.leaveEncashDays),
            bonus: num(f.bonus),
            otherEarnings: num(f.otherEarnings),
            loanRecovery: num(f.loanRecovery),
            advanceRecovery: num(f.advanceRecovery),
            taxDeduction: num(f.taxDeduction),
            otherDeductions: num(f.otherDeductions),
            waiveNoticeRecovery: f.waive === 'yes',
            remarks: f.remarks || undefined,
          }),
        )
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Days to pay in the last month (blank = up to last day)"><input type="number" min={0} max={31} className={input} value={f.salaryDays} onChange={set('salaryDays')} /></Field>
        <Field label="Leave days to encash (blank = encashable balance)"><input type="number" min={0} className={input} value={f.leaveEncashDays} onChange={set('leaveEncashDays')} /></Field>
        <Field label={`Bonus (${currencySign()})`}><input type="number" min={0} className={input} value={f.bonus} onChange={set('bonus')} /></Field>
        <Field label={`Other earnings (${currencySign()})`}><input type="number" min={0} className={input} value={f.otherEarnings} onChange={set('otherEarnings')} /></Field>
        <Field label={`Loan recovery (${currencySign()})`}><input type="number" min={0} className={input} value={f.loanRecovery} onChange={set('loanRecovery')} /></Field>
        <Field label={`Advance recovery (${currencySign()})`}><input type="number" min={0} className={input} value={f.advanceRecovery} onChange={set('advanceRecovery')} /></Field>
        <Field label={`Tax deduction (${currencySign()})`}><input type="number" min={0} className={input} value={f.taxDeduction} onChange={set('taxDeduction')} /></Field>
        <Field label={`Other deductions (${currencySign()})`}><input type="number" min={0} className={input} value={f.otherDeductions} onChange={set('otherDeductions')} /></Field>
        <Field label={`Waive notice shortfall (${x.shortfallDays ?? 0} days)`}>
          <select className={input} value={f.waive} onChange={set('waive')}><option value="no">No, recover it</option><option value="yes">Yes, waive</option></select>
        </Field>
        <Field label="Remarks"><input className={input} value={f.remarks} onChange={set('remarks')} /></Field>
      </div>
    </Shell>
  );
}

export function PaymentDialog({ x, onClose, onSaved }: { x: Exit; onClose: () => void; onSaved: (e?: Exit) => void }) {
  const [f, setF] = useState({ paymentDate: new Date().toISOString().slice(0, 10), paymentMode: listStart('hr_exit_payment_mode'), paymentReference: '' });
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  return (
    <Shell
      title={`Pay settlement ${x.settlement?.settlementNumber ?? ''}`}
      subtitle={`${x.employeeName} · net ${x.settlement?.netPayable ?? 0}`}
      onClose={onClose}
      submitLabel="Record payment"
      busy={busy}
      error={error}
      onSubmit={() => {
        if (!f.paymentReference.trim()) return setError('Enter the payment reference (UTR / cheque number)');
        return submit(() => api.paySettlement(x.id, { ...f, paymentReference: (f.paymentReference ?? '').trim() }));
      }}
    >
      <Field label="Payment date"><input type="date" className={input} value={f.paymentDate} onChange={(e) => setF({ ...f, paymentDate: e.target.value })} /></Field>
      <Field label="Mode">
        <ListSelect list="hr_exit_payment_mode" className={input} value={f.paymentMode} onChange={(e) => setF({ ...f, paymentMode: e.target.value })} />
      </Field>
      <Field label="Reference"><input className={input} value={f.paymentReference} onChange={(e) => setF({ ...f, paymentReference: e.target.value })} /></Field>
    </Shell>
  );
}
