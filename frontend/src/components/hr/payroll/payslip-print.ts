import type { SalarySlip } from '@/services/payroll-runs.service';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m: number) => MONTHS[(m || 1) - 1] ?? String(m);
export const inr = (n: number | string | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(n) || 0);

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function slipHtml(s: SalarySlip): string {
  const rows = (lines: { component: string; amount: number }[]) =>
    lines.map((l) => `<tr><td>${esc(l.component)}</td><td class="r">${esc(inr(l.amount))}</td></tr>`).join('');
  return `<section class="slip">
    <h2>Payslip for ${esc(monthName(s.month))} ${esc(s.year)}</h2>
    <table class="meta">
      <tr><td>Employee</td><td>${esc(s.employeeName)} (${esc(s.employeeCode)})</td><td>Slip</td><td>${esc(s.slipNumber)}</td></tr>
      <tr><td>Department</td><td>${esc(s.department || '—')}</td><td>Designation</td><td>${esc(s.designation || '—')}</td></tr>
      <tr><td>PAN</td><td>${esc(s.panNumber || '—')}</td><td>UAN / PF</td><td>${esc(s.pfNumber || '—')}</td></tr>
      <tr><td>Paid days</td><td>${esc(s.paidDays)} of ${esc(s.workingDays)}</td><td>Bank account</td><td>${esc(s.bankAccount || '—')}</td></tr>
    </table>
    <div class="cols">
      <table><thead><tr><th>Earnings</th><th class="r">Amount</th></tr></thead><tbody>${rows(s.earnings ?? [])}
        <tr class="t"><td>Gross</td><td class="r">${esc(inr(s.grossSalary))}</td></tr></tbody></table>
      <table><thead><tr><th>Deductions</th><th class="r">Amount</th></tr></thead><tbody>${rows(s.deductions ?? [])}
        <tr class="t"><td>Total deductions</td><td class="r">${esc(inr(s.totalDeductions))}</td></tr></tbody></table>
    </div>
    <p class="net">Net pay: ${esc(inr(s.netSalary))}</p>
    <p class="small">Employer contributions: PF ${esc(inr(s.pfEmployerContribution))}, ESI ${esc(inr(s.esiEmployerContribution))}. Status: ${esc(s.status)}${s.paymentReferenceNumber ? `, paid by ${esc(s.paymentReferenceNumber)}` : ''}.</p>
  </section>`;
}

/** Open the slips in a print window (one per page); the user prints or saves as PDF. */
export function printPayslips(slips: SalarySlip[]): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>Payslips</title><style>
    body{font-family:system-ui,sans-serif;font-size:12px;color:#111;margin:24px}
    .slip{page-break-after:always;max-width:760px;margin:0 auto 32px}
    h2{font-size:16px;margin:0 0 8px}
    table{width:100%;border-collapse:collapse;margin-bottom:8px}
    td,th{border:1px solid #ddd;padding:4px 6px;text-align:left}
    .meta td:nth-child(odd){color:#555;width:18%}
    .cols{display:flex;gap:12px}.cols table{flex:1}
    .r{text-align:right}.t td{font-weight:600}
    .net{font-size:14px;font-weight:700}.small{color:#555}
  </style></head><body>${slips.map(slipHtml).join('')}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
  return true;
}
