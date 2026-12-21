/**
 * Employment / experience / salary certificates are produced from the
 * employee master when HR has generated the request: the letter is opened in
 * a print window, where it can be printed on letterhead or saved as PDF.
 */
import apiClient from '@/lib/api-client';

export type CertificateKind = 'employment' | 'experience' | 'salary';

export interface CertificateLetterRequest {
  id: string;
  requestedBy?: string;
  addressedTo?: string;
  purpose?: string;
  period?: string;
  includeBreakup?: boolean;
  includeDetails?: Partial<Record<'designation' | 'department' | 'joiningDate' | 'salary' | 'reportingManager', boolean>>;
  generatedOn?: string;
}

type Emp = Record<string, any>;

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const date = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const money = (v: unknown) => (v === null || v === undefined || v === '' ? '' : `Rs. ${Number(v).toLocaleString('en-IN')}`);
const lc = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** The employee a request is for: matched on code, e-mail or name. */
export async function findRequester(requestedBy?: string): Promise<Emp> {
  const who = lc(requestedBy);
  if (!who) throw new Error('The request does not say who it is for');
  const res = await apiClient.get('/hr/employees', { params: { search: requestedBy } });
  const rows: Emp[] = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.data) ? res.data.data : [];
  const hit = rows.find((e) =>
    [e.employeeCode, e.companyEmail, e.personalEmail, e.fullName, `${e.firstName ?? ''} ${e.lastName ?? ''}`].some((x) => lc(x) === who),
  );
  if (!hit) throw new Error(`No employee record matches "${requestedBy}"`);
  // The list rows carry no department / designation; the detail record does.
  if (!hit.id) return hit;
  const detail = await apiClient.get(`/hr/employees/${hit.id}`);
  const full: Emp = detail.data?.data ?? detail.data;
  return full && typeof full === 'object' ? { ...hit, ...full } : hit;
}

export function certificateHtml(kind: CertificateKind, req: CertificateLetterRequest, e: Emp): string {
  const name = e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim();
  const designation = e.designation?.title ?? e.designation?.name ?? e.designationName ?? '';
  const department = e.department?.name ?? e.departmentName ?? '';
  const inc = req.includeDetails ?? { designation: true, department: true, joiningDate: true };
  const issued = date(req.generatedOn || new Date().toISOString());
  const lines: string[] = [];
  if (kind === 'employment') {
    lines.push(`This is to certify that <b>${esc(name)}</b> (Employee code ${esc(e.employeeCode)}) is employed with us${inc.joiningDate && e.joiningDate ? ` since ${esc(date(e.joiningDate))}` : ''}.`);
    if (inc.designation && designation) lines.push(`Designation: ${esc(designation)}.`);
    if (inc.department && department) lines.push(`Department: ${esc(department)}.`);
    if (inc.reportingManager && e.reportingManagerName) lines.push(`Reporting manager: ${esc(e.reportingManagerName)}.`);
    if (inc.salary && e.ctc) lines.push(`Annual cost to company: ${esc(money(e.ctc))}.`);
  } else if (kind === 'experience') {
    const until = e.lastWorkingDay ? date(e.lastWorkingDay) : 'date';
    lines.push(`This is to certify that <b>${esc(name)}</b> (Employee code ${esc(e.employeeCode)}) worked with us from ${esc(date(e.joiningDate))} to ${esc(until)}${designation ? ` as ${esc(designation)}` : ''}${department ? ` in the ${esc(department)} department` : ''}.`);
    lines.push('During this period we found the employee sincere and hardworking. We wish them success in their future endeavours.');
  } else {
    lines.push(`This is to certify that <b>${esc(name)}</b> (Employee code ${esc(e.employeeCode)})${designation ? `, ${esc(designation)},` : ''} is employed with us${e.joiningDate ? ` since ${esc(date(e.joiningDate))}` : ''}.`);
    if (req.period) lines.push(`Period: ${esc(req.period)}.`);
    const rows = [
      ['Annual cost to company', money(e.ctc)],
      ...(req.includeBreakup ? [['Monthly basic', money(e.basicSalary)], ['Monthly gross', money(e.grossSalary)]] : []),
    ].filter(([, v]) => v);
    if (!rows.length) throw new Error(`No salary is recorded for ${name}`);
    lines.push(`<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`);
  }
  const title = { employment: 'Employment Certificate', experience: 'Experience Certificate', salary: 'Salary Certificate' }[kind];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title} - ${esc(name)}</title>
<style>body{font-family:Georgia,serif;max-width:720px;margin:48px auto;line-height:1.6;color:#111}h1{text-align:center;font-size:22px;letter-spacing:1px}
.meta{display:flex;justify-content:space-between;font-size:14px;margin-bottom:24px}table{border-collapse:collapse;margin:8px 0}td{border:1px solid #999;padding:4px 12px}
.sign{margin-top:64px}</style></head><body>
<div class="meta"><span>Ref: ${esc(req.id.slice(0, 8).toUpperCase())}</span><span>${esc(issued)}</span></div>
<p>${req.addressedTo ? esc(req.addressedTo) : 'To whomsoever it may concern'}</p>
<h1>${title}</h1>
${lines.map((l) => (l.startsWith('<table') ? l : `<p>${l}</p>`)).join('\n')}
${req.purpose ? `<p>This certificate is issued on request for the purpose of ${esc(req.purpose)}.</p>` : ''}
<div class="sign"><p>For the company</p><p>Authorised signatory, Human Resources</p></div>
<script>window.onload=function(){window.print()}</script></body></html>`;
}

/** Open the certificate in a print window. */
export async function openCertificateLetter(kind: CertificateKind, req: CertificateLetterRequest): Promise<void> {
  const win = window.open('', '_blank');
  if (!win) throw new Error('Allow pop-ups to download the certificate');
  try {
    const emp = await findRequester(req.requestedBy);
    win.document.write(certificateHtml(kind, req, emp));
    win.document.close();
  } catch (err) {
    win.close();
    throw err;
  }
}
