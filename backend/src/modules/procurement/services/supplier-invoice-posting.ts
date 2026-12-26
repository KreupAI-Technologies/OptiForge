import { BadRequestException } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { JournalEntry } from '../../finance/entities/journal-entry.entity';
import type { PostingLine } from '../../finance/posting/ledger-posting.service';
import { PostingKey } from '../../finance/posting/posting-keys';
import { InvoiceType, PurchaseInvoice } from '../entities/purchase-invoice.entity';

/** The ledger lines of a supplier invoice, in the company's currency. */
export async function supplierInvoicePostingLines(
  manager: EntityManager,
  invoice: PurchaseInvoice,
): Promise<PostingLine[]> {
  const n = (v: unknown) => Number(v ?? 0) || 0;
  const rate = n(invoice.exchangeRate) || 1;
  const taxable = n(invoice.taxableAmount) || n(invoice.subtotal) - n(invoice.discountAmount);
  const gst =
    n(invoice.cgstAmount) + n(invoice.sgstAmount) + n(invoice.igstAmount) + n(invoice.cessAmount);
  const tax = gst || n(invoice.totalTaxAmount);
  const charges = n(invoice.shippingCharges) + n(invoice.otherCharges) + n(invoice.roundOffAmount);
  const tcs = n(invoice.tcsAmount);
  const tds = n(invoice.tdsAmount);
  const total = n(invoice.totalAmount);
  if (Math.abs(taxable + tax + charges + tcs - total) > 0.05) {
    throw new BadRequestException(
      `Invoice ${invoice.internalInvoiceNumber}: taxable ${taxable} + tax ${tax} + charges ${charges} + TCS ${tcs} is not the total ${total}`,
    );
  }
  const party = { partyId: invoice.vendorId, partyName: invoice.vendorName, partyType: 'Vendor' };

  // Value the covered receipts put into GRNI (only receipts actually posted count).
  const grnIds = (invoice.goodsReceipts ?? []).map((g) => g.grnId).filter(Boolean);
  const receipts = grnIds.length
    ? await manager.find(JournalEntry, {
        where: { sourceType: 'Goods Receipt', sourceId: In(grnIds) },
      })
    : [];
  const received = receipts.reduce((sum, j) => sum + n(j.totalDebit), 0);

  const goods: PostingLine[] = invoice.purchaseReturnId
    ? // A debit note for returned goods: they leave at cost through
      // PURCHASE_RETURNS (the stock entry credits inventory against it).
      [
        {
          key: PostingKey.PURCHASE_RETURNS,
          debit: taxable,
          description: 'Goods returned to the supplier',
        },
      ]
    : receipts.length
      ? [
          {
            key: PostingKey.GRNI,
            debit: received / rate,
            description: 'Clear goods received not invoiced',
          },
          {
            key: PostingKey.PURCHASE_PRICE_VARIANCE,
            debit: taxable - received / rate,
            description: 'Purchase price variance',
          },
        ]
      : [{ key: PostingKey.PURCHASE_EXPENSE, debit: taxable, description: 'Purchases' }];
  const lines: PostingLine[] = [
    ...goods,
    { key: PostingKey.GST_INPUT, debit: tax, description: 'GST input credit' },
    {
      key: PostingKey.PURCHASE_EXPENSE,
      debit: charges,
      description: 'Freight, charges and round-off',
    },
    { key: PostingKey.TDS_RECEIVABLE, debit: tcs, description: 'TCS paid' },
    { key: PostingKey.TDS_PAYABLE, credit: tds, description: 'TDS deducted' },
    { key: PostingKey.ACCOUNTS_PAYABLE, credit: total - tds, ...party },
  ].map((l) => ({
    ...l,
    // Ledger is in the company's currency.
    debit: l.debit !== undefined ? l.debit * rate : undefined,
    credit: l.credit !== undefined ? l.credit * rate : undefined,
  }));
  if (
    invoice.invoiceType === InvoiceType.DEBIT_NOTE ||
    invoice.invoiceType === InvoiceType.CREDIT_NOTE
  ) {
    // A note from or to the supplier reduces what is owed: the same entry reversed.
    return lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }));
  }
  return lines;
}
