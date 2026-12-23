import { toCsv } from '@/lib/csv';
import { escapeHtml } from '@/lib/html';
import { utils, writeFile } from '@/lib/xlsx-export';
import { inferKind, isPlainAmount, parseNumber } from './values';

/** What a table holds at the moment of export: the columns on show, all matching rows. */
export interface GridDocument {
  title: string;
  company?: string | null;
  /** Active filters in words, one per line. */
  filters: string[];
  columns: { label: string; numeric: boolean }[];
  rows: string[][];
  /** Total lines, already fitted to the columns. */
  footer: string[][];
}

export type Orientation = 'portrait' | 'landscape';

export function makeDocument(
  title: string,
  labels: string[],
  rows: string[][],
  footer: string[][] = [],
  filters: string[] = [],
): GridDocument {
  return {
    title,
    filters,
    columns: labels.map((label, i) => ({ label, numeric: inferKind(rows.map((r) => r[i] ?? '')) === 'number' })),
    rows,
    footer,
  };
}

export function fileName(title: string, extension: string, now = new Date()): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'table';
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return `${slug}-${day}.${extension}`;
}

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function documentCsv(doc: GridDocument): string {
  return toCsv([doc.columns.map((c) => c.label), ...doc.rows, ...doc.footer]);
}

export function exportCsv(doc: GridDocument): void {
  // The byte order mark makes Excel read the file as UTF-8 (₹, accents).
  save(new Blob(['\uFEFF', documentCsv(doc)], { type: 'text/csv;charset=utf-8' }), fileName(doc.title, 'csv'));
}

export async function exportExcel(doc: GridDocument): Promise<void> {
  const cell = (text: string) => (isPlainAmount(text) ? parseNumber(text) : text);
  const sheet = utils.aoa_to_sheet([
    doc.columns.map((c) => c.label),
    ...[...doc.rows, ...doc.footer].map((r) => r.map(cell)),
  ]);
  sheet['!cols'] = doc.columns.map((c, i) => ({
    wch: Math.min(48, Math.max(8, c.label.length, ...doc.rows.slice(0, 200).map((r) => (r[i] ?? '').length)) + 2),
  }));
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, doc.title.replace(/[\\/?*[\]:]/g, ' '));
  await writeFile(book, fileName(doc.title, 'xlsx'));
}

async function fontData(file: string): Promise<string> {
  const res = await fetch(`/fonts/${file}`);
  if (!res.ok) throw new Error(`Font ${file} could not be loaded`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function printedAt(): string {
  return new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

export async function buildPdf(doc: GridDocument, orientation: Orientation) {
  const [{ jsPDF }, { default: autoTable }, regular, bold] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    fontData('IBMPlexSans-Regular.ttf'),
    fontData('IBMPlexSans-SemiBold.ttf'),
  ]);
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  // jsPDF's built-in fonts have no ₹ and no accents beyond Western Europe.
  pdf.addFileToVFS('Plex.ttf', regular);
  pdf.addFont('Plex.ttf', 'Plex', 'normal');
  pdf.addFileToVFS('PlexBold.ttf', bold);
  pdf.addFont('PlexBold.ttf', 'Plex', 'bold');

  const margin = 10;
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  pdf.setFont('Plex', 'bold').setFontSize(13).setTextColor(26, 32, 43).text(doc.title, margin, 14);
  pdf.setFont('Plex', 'normal').setFontSize(8).setTextColor(76, 86, 104);
  if (doc.company) pdf.text(doc.company, width - margin, 14, { align: 'right' });
  const meta = [`${doc.rows.length} rows, ${printedAt()}`, ...doc.filters];
  const lines: string[] = meta.flatMap((l) => pdf.splitTextToSize(l, width - 2 * margin) as string[]);
  pdf.text(lines, margin, 19);

  const columnStyles = Object.fromEntries(
    doc.columns.map((c, i) => [i, { halign: c.numeric ? ('right' as const) : ('left' as const) }]),
  );
  autoTable(pdf, {
    startY: 19 + lines.length * 3.5,
    margin: { left: margin, right: margin, bottom: 14 },
    head: [doc.columns.map((c, i) => ({ content: c.label, styles: columnStyles[i] }))],
    body: doc.rows,
    foot: doc.footer.length ? doc.footer : undefined,
    showFoot: 'lastPage',
    theme: 'plain',
    styles: { font: 'Plex', fontSize: doc.columns.length > 9 ? 6.5 : 7.5, cellPadding: 1.4, textColor: [26, 32, 43], lineColor: [223, 227, 233], lineWidth: { bottom: 0.1 } },
    headStyles: { fontStyle: 'bold', fillColor: [238, 240, 243] },
    footStyles: { fontStyle: 'bold' },
    columnStyles,
  });
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFont('Plex', 'normal').setFontSize(7).setTextColor(102, 112, 133);
    pdf.text(`Page ${p} of ${pages}`, width - margin, height - 7, { align: 'right' });
  }
  return pdf;
}

export async function exportPdf(doc: GridDocument, orientation?: Orientation): Promise<void> {
  const pdf = await buildPdf(doc, orientation ?? (doc.columns.length > 6 ? 'landscape' : 'portrait'));
  pdf.save(fileName(doc.title, 'pdf'));
}

/** The page the preview shows and the printer gets: the same markup for both. */
export function documentHtml(doc: GridDocument, orientation: Orientation): string {
  const td = (tag: string) => (text: string, i: number) =>
    `<${tag}${doc.columns[i]?.numeric ? ' class="n"' : ''}>${escapeHtml(text)}</${tag}>`;
  const row = (cells: string[]) => `<tr>${cells.map(td('td')).join('')}</tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title><style>
@page { size: A4 ${orientation}; margin: 10mm }
@font-face { font-family: Plex; src: url(/fonts/IBMPlexSans-Regular.ttf) }
@font-face { font-family: Plex; font-weight: 600; src: url(/fonts/IBMPlexSans-SemiBold.ttf) }
body { margin: 0; font: 11px/1.4 Plex, Arial, sans-serif; color: #1a202b }
header { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 8px }
h1 { font-size: 17px; font-weight: 600; margin: 0 }
p { margin: 2px 0 0; color: #4c5668 }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums }
th, td { text-align: left; vertical-align: top; padding: 4px 6px; border-bottom: 1px solid #dfe3e9; overflow-wrap: break-word }
th { font-weight: 600; background: #eef0f3; -webkit-print-color-adjust: exact; print-color-adjust: exact }
.n { text-align: right; white-space: nowrap }
tfoot td { font-weight: 600 }
thead { display: table-header-group } tfoot { display: table-row-group } tr { break-inside: avoid }
</style></head><body>
<header><div><h1>${escapeHtml(doc.title)}</h1><p>${doc.rows.length} rows, ${escapeHtml(printedAt())}</p>${doc.filters
    .map((f) => `<p>${escapeHtml(f)}</p>`)
    .join('')}</div><div>${escapeHtml(doc.company ?? '')}</div></header>
<table><thead><tr>${doc.columns.map((c, i) => td('th')(c.label, i)).join('')}</tr></thead>
<tbody>${doc.rows.map(row).join('')}</tbody>${doc.footer.length ? `<tfoot>${doc.footer.map(row).join('')}</tfoot>` : ''}</table>
</body></html>`;
}
