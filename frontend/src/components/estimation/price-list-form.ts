import type { PriceList, PriceListStatus, PriceListType } from '@/services/estimation-price-list.service';
import { companyCurrency } from '@/lib/currency';

export const PRICE_LIST_STATUSES: PriceListStatus[] = ['draft', 'active', 'inactive', 'expired'];
export const PRICE_LIST_TYPES: PriceListType[] = ['standard', 'promotional', 'bulk', 'custom'];

export interface PriceListFormValues {
  priceListName: string;
  description: string;
  currency: string;
  priceType: PriceListType;
  customerSegment: string;
  effectiveFrom: string;
  effectiveTo: string;
  status: PriceListStatus;
}

export const emptyPriceList = (currency = companyCurrency()): PriceListFormValues => ({
  priceListName: '',
  description: '',
  currency,
  priceType: 'standard',
  customerSegment: '',
  effectiveFrom: '',
  effectiveTo: '',
  status: 'draft',
});

export function toFormValues(p: Partial<PriceList>): PriceListFormValues {
  return {
    priceListName: p.priceListName ?? '',
    description: p.description ?? '',
    currency: p.currency ?? companyCurrency(),
    priceType: (PRICE_LIST_TYPES.includes(p.priceType as PriceListType) ? p.priceType : 'standard') as PriceListType,
    customerSegment: p.customerSegment ?? '',
    effectiveFrom: (p.effectiveFrom ?? '').slice(0, 10),
    effectiveTo: (p.effectiveTo ?? '').slice(0, 10),
    status: (PRICE_LIST_STATUSES.includes(p.status as PriceListStatus) ? p.status : 'draft') as PriceListStatus,
  };
}

/** Field errors, empty when the values can be saved. */
export function validatePriceList(v: PriceListFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!v.priceListName.trim()) errors.priceListName = 'Name is required';
  if (!/^[A-Z]{3}$/.test(v.currency)) errors.currency = 'Use a 3-letter currency code';
  if (v.effectiveFrom && v.effectiveTo && v.effectiveTo < v.effectiveFrom) errors.effectiveTo = 'Must be on or after the start date';
  if (v.status === 'active' && !v.effectiveFrom) errors.effectiveFrom = 'An active price list needs a start date';
  return errors;
}

/** The body sent to the API: trimmed, blanks as null. */
export function toPayload(v: PriceListFormValues): Partial<PriceList> {
  const blank = (s: string) => (s.trim() ? s.trim() : (null as unknown as undefined));
  return {
    priceListName: v.priceListName.trim(),
    description: blank(v.description),
    currency: v.currency,
    priceType: v.priceType,
    customerSegment: blank(v.customerSegment),
    effectiveFrom: blank(v.effectiveFrom),
    effectiveTo: blank(v.effectiveTo),
    status: v.status,
  };
}
