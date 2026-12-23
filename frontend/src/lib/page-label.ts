/** Turns a URL segment into the words shown in breadcrumbs and page titles. */

const ACRONYMS = new Set([
  'crm', 'hr', 'rfq', 'rfp', 'cpq', 'boq', 'bom', 'grn', 'po', 'pr', 'it', 'mrp', 'mes', 'oee', 'gst',
  'tds', 'ncr', 'capa', 'wbs', 'mep', 'ta', 'kpi', 'sla', 'sso', 'api', 'ap', 'ar', 'gl', 'uom', 'hsn', 'amc',
  'esi', 'pf', 'ctc', 'ot', 'spc', 'iot', 'evm', 'qc', 'rma', 'abc', 'ppe', 'eway', 'pt', 'lwf', 'fnf', 'ocr', 'id', 'qr', 'plc', 'nc', 'fai', 'ppap', 'esg', 'okr', 'pip', 'vat', 'tcs', 'pan', 'cnc', 'fmea', 'npd', 'coa', 'rfid',
]);

const RECORD_ID = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27,}|c[a-z0-9]{20,})$/i;

export function segmentLabel(segment: string): string {
  let text = segment;
  try {
    text = decodeURIComponent(segment);
  } catch {
    // keep the raw text
  }
  if (RECORD_ID.test(text)) return 'Details';
  const words = text.split('-').filter(Boolean);
  // Document numbers such as PO-2026-0012 are shown as they are.
  if (/\d/.test(text) && /[A-Z]/.test(text)) return text;
  return words
    .map((w, i) => {
      if (ACRONYMS.has(w.toLowerCase())) return w.toUpperCase();
      return i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w.toLowerCase();
    })
    .join(' ');
}

/** The current page's name, from its address. */
export function pageLabel(pathname: string | null | undefined): string {
  const last = (pathname ?? '').split('/').filter(Boolean).pop();
  return last ? segmentLabel(last) : 'OptiForge';
}
