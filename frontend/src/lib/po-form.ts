import type { PurchaseOrder, UpdatePurchaseOrderDto } from '@/services/purchase-order.service';

/**
 * The long purchase order form (add and edit) and the saved order.
 *
 * What the order has a column for goes there; the rest of the form (delivery
 * schedule, quality specifications, insurance, billing address, ...) is kept in
 * the order's formDetails, so an edit opens with everything that was typed.
 */
interface Address { street: string; city: string; state: string; pincode: string }

export interface POFormExtras {
  vendorGST: string;
  vendorPAN: string;
  vendorContact: string;
  vendorEmail: string;
  vendorPhone: string;
  poDate: string;
  incoterms: string;
  freightTerms: string;
  buyerName: string;
  requisitionRef: string;
  rfqRef: string;
  vendorAddress: Address;
  billingAddress: Address;
  deliveryAddress: Address;
  lineItems: Array<{ itemCode: string; description: string; hsn: string }>;
  deliverySchedule: Array<{ id: string; deliveryDate: string; quantity: string; location: string }>;
  qualitySpecs: Array<{ id: string; parameter: string; specification: string; testMethod: string; acceptanceCriteria: string }>;
  discountType: 'percentage' | 'amount';
  discountValue: string;
  notes: string;
  termsConditions: string;
  insuranceRequired: boolean;
  insuranceDetails: string;
  packagingRequirements: string;
  approvalRequired: boolean;
  approver: string;
}

/** Kept as typed, under the same names. */
const DETAILS = [
  'vendorGST', 'vendorPAN', 'incoterms', 'freightTerms', 'billingAddress', 'discountType',
  'insuranceRequired', 'insuranceDetails', 'approvalRequired', 'approver',
] as const;

export const addressText = (a: Partial<Address> | undefined) =>
  [a?.street, a?.city, a?.state, a?.pincode].map((x) => (x ?? '').trim()).filter(Boolean).join(', ');

/** The order's own fields from the form; the lines, vendor and dates are added by the page. */
export function poFieldsFromForm(f: POFormExtras): UpdatePurchaseOrderDto {
  const value = Number(f.discountValue) || 0;
  const formDetails: Record<string, unknown> = Object.fromEntries(DETAILS.map((k) => [k, f[k]]));
  formDetails.vendorAddress = f.vendorAddress;
  formDetails.deliveryAddress = f.deliveryAddress;
  formDetails.deliverySchedule = f.deliverySchedule.filter((d) => d.deliveryDate || Number(d.quantity) > 0 || d.location);
  formDetails.qualitySpecs = f.qualitySpecs.filter((q) => q.parameter || q.specification || q.testMethod || q.acceptanceCriteria);
  formDetails.hsn = Object.fromEntries(f.lineItems.filter((l) => l.hsn).map((l) => [l.itemCode || l.description, l.hsn]));
  return {
    poDate: f.poDate || undefined,
    buyerName: f.buyerName || undefined,
    prNumber: f.requisitionRef,
    rfqNumber: f.rfqRef,
    vendorAddress: addressText(f.vendorAddress),
    vendorContactPerson: f.vendorContact,
    vendorPhone: f.vendorPhone,
    vendorEmail: f.vendorEmail,
    deliveryAddress: addressText(f.deliveryAddress) || undefined,
    deliveryTerms: f.incoterms || undefined,
    notes: f.notes,
    terms: f.termsConditions,
    packingInstructions: f.packagingRequirements,
    ...(f.discountType === 'percentage' ? { discountPercentage: value } : { discountPercentage: 0, discountAmount: value }),
    formDetails,
  };
}

/** What a saved order puts back in the form. Fields the order does not hold are left out. */
export function formFromPO(po: PurchaseOrder): Partial<POFormExtras> {
  const d = po.formDetails ?? {};
  const pct = po.discountPercentage ?? 0;
  const out: Partial<POFormExtras> = {
    vendorContact: po.vendorContactPerson,
    vendorEmail: po.vendorEmail,
    vendorPhone: po.vendorPhone,
    incoterms: po.deliveryTerms,
    buyerName: po.buyerName,
    requisitionRef: po.prReference,
    rfqRef: po.rfqReference,
    vendorAddress: po.vendorAddress ? { street: po.vendorAddress, city: '', state: '', pincode: '' } : undefined,
    deliveryAddress: po.deliveryAddress ? { street: po.deliveryAddress, city: '', state: '', pincode: '' } : undefined,
    notes: po.notes,
    termsConditions: po.terms,
    packagingRequirements: po.packingInstructions,
    ...Object.fromEntries(DETAILS.map((k) => [k, d[k]])),
    // Another screen may have changed the address since: the order's text wins over the typed parts.
    ...(addressText(d.vendorAddress) && addressText(d.vendorAddress) === po.vendorAddress ? { vendorAddress: d.vendorAddress } : {}),
    ...(addressText(d.deliveryAddress) && addressText(d.deliveryAddress) === po.deliveryAddress ? { deliveryAddress: d.deliveryAddress } : {}),
    deliverySchedule: d.deliverySchedule?.length ? d.deliverySchedule : undefined,
    qualitySpecs: d.qualitySpecs?.length ? d.qualitySpecs : undefined,
    discountType: pct > 0 ? 'percentage' : 'amount',
    discountValue: String(pct > 0 ? pct : po.discountAmount || 0),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== null)) as Partial<POFormExtras>;
}
