import { DocLine, documentTotals, lineAmounts } from './lines';

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const money = (v: number, currency: string) =>
  `${currency} ${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Opens the document (draft or saved) as a printable page and starts the
 * browser's print dialog, from which it can be saved as PDF.
 */
export function printSalesDocument(doc: {
  title: string;
  number?: string;
  watermark?: string;
  party: string;
  partyLines?: string[];
  meta: [string, string][];
  currency: string;
  lines: DocLine[];
  notes?: string;
  terms?: string;
}): void {
  const w = window.open('', '_blank', 'width=900,height=1100');
  if (!w) throw new Error('The browser blocked the print window; allow pop-ups for this site');
  const t = documentTotals(doc.lines);
  const rows = doc.lines
    .filter((l) => l.productName.trim() || l.productCode.trim())
    .map((l, i) => {
      const a = lineAmounts(l);
      return `<tr><td>${i + 1}</td><td><b>${esc(l.productName)}</b>${l.productCode ? ` <small>(${esc(l.productCode)})</small>` : ''}${
        l.description ? `<br><small>${esc(l.description)}</small>` : ''
      }</td><td class="r">${esc(l.quantity)} ${esc(l.unit)}</td><td class="r">${money(Number(l.unitPrice) || 0, doc.currency)}</td><td class="r">${
        Number(l.discountPercent) || 0
      }%</td><td class="r">${Number(l.taxRate) || 0}%</td><td class="r">${money(a.total, doc.currency)}</td></tr>`;
    })
    .join('');
  w.document.write(`<!doctype html><html><head><title>${esc(doc.title)} ${esc(doc.number ?? '')}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111;margin:32px}
h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:16px}
th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left;vertical-align:top}th{background:#f3f4f6}
.r{text-align:right}.meta td{border:none;padding:2px 8px 2px 0}.tot td{border:none}.wm{color:#b91c1c;font-weight:bold}
pre{white-space:pre-wrap;font-family:inherit}
</style></head><body>
<h1>${esc(doc.title)} ${esc(doc.number ?? '')}</h1>${doc.watermark ? `<div class="wm">${esc(doc.watermark)}</div>` : ''}
<p><b>${esc(doc.party)}</b><br>${(doc.partyLines ?? []).filter(Boolean).map(esc).join('<br>')}</p>
<table class="meta">${doc.meta.filter(([, v]) => v).map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>
<table><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Disc.</th><th class="r">Tax</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<table class="tot">
<tr><td class="r">Subtotal</td><td class="r" style="width:160px">${money(t.gross, doc.currency)}</td></tr>
<tr><td class="r">Discount</td><td class="r">-${money(t.discount, doc.currency)}</td></tr>
<tr><td class="r">Tax</td><td class="r">${money(t.tax, doc.currency)}</td></tr>
<tr><td class="r"><b>Total</b></td><td class="r"><b>${money(t.total, doc.currency)}</b></td></tr>
</table>
${doc.notes ? `<h3>Notes</h3><pre>${esc(doc.notes)}</pre>` : ''}
${doc.terms ? `<h3>Terms and conditions</h3><pre>${esc(doc.terms)}</pre>` : ''}
</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}
