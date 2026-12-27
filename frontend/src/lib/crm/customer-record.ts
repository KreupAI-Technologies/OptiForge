import type { RecordShape } from '@/lib/record-shape';

type Fields = Record<string, any>;

/**
 * Fields of the customer form that have no column of their own in
 * crm_customers; they are kept together in its `details` column.
 */
export const CUSTOMER_DETAILS = [
  'customerNumber', 'legalName', 'tradeName', 'companySize', 'annualRevenue',
  'udyamNumber', 'gstNumber', 'panNumber', 'tanNumber', 'gstRegistrationType', 'website',
  'addresses', 'contacts',
  'creditUsed', 'availableCredit', 'creditCheckRequired', 'paymentMethod', 'dunningProcedure',
  'interestCalculation', 'bankDetails', 'preferredCurrency', 'exchangeRateType',
  'priceListAssignment', 'discountGroup', 'taxClassification', 'taxExempt', 'taxExemptReason', 'taxIdEin',
  'distributionChannel', 'division', 'salesOffice', 'salesGroup', 'salesRepresentative',
  'territoryAssignment', 'customerHierarchy', 'marketSegment', 'preferredVendorStatus',
  'abcClassificationSales', 'salesBlockReason', 'deliveryBlockReason', 'billingBlockReason',
  'incoterms', 'shippingConditions', 'deliveryPriority', 'partialDeliveryAllowed', 'maxPartialDeliveries',
  'shippingMethod', 'preferredCarrier', 'freightTerms', 'shippingInstructions', 'loadingUnloadingTimes',
  'dockHours', 'specialHandlingRequirements', 'insuranceRequired', 'warehouseAssignment',
  'deliveryTolerance', 'pickingLocation', 'packingRequirements', 'labelingRequirements', 'routeSchedule',
  'deliveryDayPreferences', 'deliveryTimeWindow',
  'customerSince', 'businessRelationshipType', 'riskRating', 'complianceStatus', 'certificationsRequired',
  'contractNumber', 'contractStartDate', 'contractEndDate', 'serviceLevelAgreement',
  'specialInstructions', 'internalNotes', 'tags', 'attachments', 'customFields',
  'dataPrivacyConsent', 'marketingConsent',
];

export const CUSTOMER: RecordShape = {
  names: { industrySector: 'industry', generalEmail: 'email', generalPhone: 'phone' },
  bag: 'details',
  extras: CUSTOMER_DETAILS,
};

/** What to save for the customer form: lists also show its main contact and city. */
export function customerPayload(form: Fields): Fields {
  const { details: _kept, ...fields } = form;
  const contacts: Fields[] = form.contacts ?? [];
  const main = contacts.find((c) => c.isPrimary) ?? contacts[0];
  const addresses: Fields[] = form.addresses ?? [];
  const address = addresses.find((a) => a.isDefaultBilling) ?? addresses[0];
  return {
    ...fields,
    creditLimit: Number(form.creditLimit) || 0,
    industry: form.industrySector,
    email: form.generalEmail,
    phone: form.generalPhone,
    ...(main ? { contactPerson: `${main.firstName} ${main.lastName}`.trim() } : {}),
    ...(address ? { location: [address.city, address.state].filter(Boolean).join(', ') } : {}),
  };
}

/** A saved customer as form values; empty columns leave the form's own start values. */
export function customerForm<T extends object>(empty: T, saved: Fields): T {
  const filled = Object.entries(saved).filter(([, value]) => value !== null && value !== undefined);
  return { ...empty, ...Object.fromEntries(filled) };
}
