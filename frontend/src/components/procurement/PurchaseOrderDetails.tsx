import type { ReactNode } from 'react';
import type { PurchaseOrder } from '@/services/purchase-order.service';
import { addressText } from '@/lib/po-form';

/** Everything the order forms ask beyond the lines and totals; only what was filled in is shown. */
export function PurchaseOrderDetails({ order }: { order: PurchaseOrder }) {
  const d = order.formDetails ?? {};
  const yes = (v: unknown) => (v ? 'Yes' : undefined);
  const rows: Array<[string, ReactNode]> = [
    ['Order type', order.poType],
    ['Priority', d.priority],
    ['Buyer', [order.buyerName, d.buyerEmail, d.buyerPhone].filter(Boolean).join(' · ')],
    ['RFQ', order.rfqReference],
    ['Project', order.project],
    ['Cost center', order.costCenter],
    ['Vendor e-mail', order.vendorEmail],
    ['Vendor phone', order.vendorPhone],
    ['Vendor GST', d.vendorGST],
    ['Vendor PAN', d.vendorPAN],
    ['Delivery address', order.deliveryAddress],
    ['Billing address', addressText(d.billingAddress)],
    ['Payment terms', order.paymentTerms],
    ['Payment method', d.paymentMethod],
    ['Down payment', d.downPayment ? `${d.downPayment}%` : undefined],
    ['Bank details', d.bankDetails],
    ['Incoterms', d.incoterms || order.deliveryTerms],
    ['Freight', d.freightTerms],
    ['Shipping method', order.shippingMethod],
    ['Insurance', d.insuranceRequired ? d.insuranceDetails || 'Required' : undefined],
    ['Several approval levels', yes(d.approvalRequired)],
    ['Approver', d.approver],
    ['Delivery instructions', order.specialInstructions],
    ['Packaging', order.packingInstructions],
    ['Notes', order.notes],
    ['Internal notes', d.internalNotes],
    ['Terms and conditions', order.terms],
  ];
  const shown = rows.filter(([, v]) => v);
  if (!shown.length) return null;
  return (
    <div className="mt-3 border-t pt-3">
      <h3 className="font-semibold mb-2">Order terms and references</h3>
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {shown.map(([label, value]) => (
          <div key={label}>
            <dt className="text-gray-500">{label}</dt>
            <dd className="text-gray-900 whitespace-pre-line">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
