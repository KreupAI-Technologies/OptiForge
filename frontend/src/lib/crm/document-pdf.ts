import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CrmQuote } from '@/services/crm.service';
import { companyCurrency } from '@/lib/currency';

const money = (n: unknown, currency = companyCurrency()) => {
  const v = Number(n ?? 0);
  return `${currency} ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(v) ? v : 0)}`;
};
const date = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

/** Line rows of a quote's items JSON, tolerant of the shapes the screens have saved. */
export function quoteLines(items: unknown): Array<[string, string, string, string, string]> {
  if (!Array.isArray(items)) return [];
  return items.map((it: any) => {
    const qty = Number(it?.quantity ?? 0);
    const price = Number(it?.unitPrice ?? it?.price ?? 0);
    const total = Number(it?.total ?? it?.amount ?? qty * price);
    return [
      String(it?.name ?? it?.productName ?? it?.description ?? 'Item'),
      String(qty),
      price.toFixed(2),
      it?.discount ? `${it.discount}` : '',
      total.toFixed(2),
    ];
  });
}

/** Builds and downloads a PDF of a saved CRM quote. */
export function downloadQuotePdf(q: CrmQuote) {
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text('Quotation', 14, 18);
  doc.setFontSize(10);
  doc.text(`${q.quoteNumber}`, 196, 18, { align: 'right' });
  const meta = [
    ['Title', q.title ?? ''],
    ['Customer', q.customerName ?? '—'],
    ['Contact', [q.contactName, q.contactEmail].filter(Boolean).join(' · ') || '—'],
    ['Date', date(q.createdAt)],
    ['Valid until', date(q.validUntil)],
    ['Status', q.status],
    ['Payment terms', q.paymentTerms ?? (q.paymentTermDays ? `${q.paymentTermDays} days` : '—')],
  ];
  autoTable(doc, { startY: 26, body: meta, theme: 'plain', styles: { fontSize: 9 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 35 } } });
  const lines = quoteLines(q.items);
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 6,
    head: [['Item', 'Qty', 'Unit price', 'Discount', 'Total']],
    body: lines.length ? lines : [['No line items', '', '', '', '']],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [37, 99, 235] },
  });
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 4,
    body: [
      ['Subtotal', money(q.subtotal, q.currency)],
      ['Discount', money(q.discountAmount, q.currency)],
      ['Tax', money(q.taxAmount, q.currency)],
      ['Total', money(q.totalAmount, q.currency)],
    ],
    theme: 'plain',
    margin: { left: 120 },
    styles: { fontSize: 10 },
    columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right' } },
  });
  const notes = [q.termsConditions && `Terms: ${q.termsConditions}`, q.notes && `Notes: ${q.notes}`].filter(Boolean) as string[];
  if (notes.length) {
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(notes.join('\n\n'), 180), 14, (doc as any).lastAutoTable.finalY + 10);
  }
  doc.save(`${q.quoteNumber || 'quote'}.pdf`);
}

export interface ProposalPdfInput {
  proposalNumber: string;
  title: string;
  customer?: string | null;
  customerCompany?: string | null;
  contactPerson?: string | null;
  status: string;
  totalValue?: number | string | null;
  validUntil?: string | null;
  submittedDate?: string | null;
  createdDate?: string | null;
  assignedTo?: string | null;
  notes?: string | null;
}

/** Builds and downloads a PDF cover summary of a saved CRM proposal. */
export function downloadProposalPdf(p: ProposalPdfInput) {
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text('Proposal', 14, 18);
  doc.setFontSize(10);
  doc.text(p.proposalNumber || '', 196, 18, { align: 'right' });
  autoTable(doc, {
    startY: 26,
    body: [
      ['Title', p.title],
      ['Customer', [p.customerCompany, p.customer].filter(Boolean).join(' · ') || '—'],
      ['Contact', p.contactPerson || '—'],
      ['Value', money(p.totalValue)],
      ['Prepared', date(p.createdDate)],
      ['Submitted', date(p.submittedDate)],
      ['Valid until', date(p.validUntil)],
      ['Owner', p.assignedTo || '—'],
      ['Status', p.status],
    ],
    theme: 'plain',
    styles: { fontSize: 10 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 35 } },
  });
  if (p.notes) {
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(p.notes, 180), 14, (doc as any).lastAutoTable.finalY + 10);
  }
  doc.save(`${p.proposalNumber || 'proposal'}.pdf`);
}

export interface CaseStudyInput {
  name: string;
  accountName: string;
  contactName?: string;
  value: number;
  closeDate: string;
  daysToClose: number | null;
  owner?: string;
  products: string[];
  source?: string;
  initialValue?: number;
  discountPercent?: number;
  winReason?: string;
  competitorName?: string;
  testimonial?: string;
}

/** A case-study draft from a won deal's recorded facts, for marketing to edit. */
export function downloadCaseStudyPdf(o: CaseStudyInput) {
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text(`Case study draft: ${o.accountName}`, 14, 18);
  doc.setFontSize(10);
  doc.text(o.name, 14, 25);
  autoTable(doc, {
    startY: 32,
    body: [
      ['Customer', o.accountName],
      ['Contact', o.contactName || '—'],
      ['Deal value', money(o.value)],
      ['Closed', date(o.closeDate)],
      ['Sales cycle', o.daysToClose === null ? '—' : `${o.daysToClose} days`],
      ['Products', o.products.length ? o.products.join(', ') : '—'],
      ['Lead source', o.source || '—'],
      ['Discount given', o.discountPercent ? `${o.discountPercent}%` : '—'],
      ['Won against', o.competitorName || '—'],
      ['Why we won', o.winReason || '—'],
      ['Owner', o.owner || '—'],
    ],
    theme: 'plain',
    styles: { fontSize: 10 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 } },
  });
  const y = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(10);
  doc.text(
    doc.splitTextToSize(
      o.testimonial ? `Customer quote: "${o.testimonial}"` : 'No customer quote recorded yet. Ask the customer before publishing.',
      180,
    ),
    14,
    y,
  );
  doc.save(`case-study-${o.accountName.replace(/[^\w-]+/g, '-').toLowerCase()}.pdf`);
}
