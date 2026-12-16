import type { DocumentData } from '@/services/hr-exits.service';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const fmt = (d?: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

/** Opens a printable exit letter built from the issued document's data. */
export function printExitDocument(d: DocumentData) {
  const e = d.employee;
  const role = [e.designation, e.department && `in the ${e.department} department`].filter(Boolean).join(' ');
  const body: Record<string, string> = {
    relieving_letter: `<p>This is to confirm that ${esc(e.name)} (employee code ${esc(e.code)}) resigned on ${fmt(d.resignationDate)}. The resignation was accepted and ${esc(e.name)} has been relieved of all duties at the close of business on ${fmt(d.lastWorkingDay)}, after completing the exit clearance and the full and final settlement.</p>`,
    experience_certificate: `<p>This is to certify that ${esc(e.name)} (employee code ${esc(e.code)}) worked with us from ${fmt(e.joiningDate)} to ${fmt(d.lastWorkingDay)}${role ? ` as ${esc(role)}` : ''}.</p><p>We wish them well in their future endeavours.</p>`,
    service_certificate: `<p>This is to certify that ${esc(e.name)} (employee code ${esc(e.code)}) was in our service from ${fmt(e.joiningDate)} to ${fmt(d.lastWorkingDay)}${role ? `, last serving as ${esc(role)}` : ''}.</p>`,
  };
  const w = window.open('', '_blank', 'width=800,height=900');
  if (!w) return;
  w.document.write(`<!doctype html><html><head><title>${esc(d.document.documentName)} ${esc(d.document.documentNumber)}</title>
<style>body{font-family:Georgia,serif;max-width:680px;margin:48px auto;line-height:1.6;color:#111}h1{font-size:20px;text-align:center;text-transform:uppercase;letter-spacing:1px}.meta{display:flex;justify-content:space-between;font-size:13px;color:#444}.sign{margin-top:72px}</style>
</head><body><div class="meta"><span>Ref: ${esc(d.document.documentNumber)}</span><span>Date: ${fmt(d.document.generatedAt)}</span></div>
<h1>${esc(d.document.documentName)}</h1><p>To whom it may concern,</p>${body[d.document.documentType] ?? ''}
<div class="sign"><p>For the company,</p><p><br/>Authorised signatory<br/>Human Resources</p></div></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}
