'use client';

import { useEffect, useState } from 'react';
import { crmService } from '@/services/crm.service';
import {
  PaymentTermsDto,
  PriceListItemDto,
  salesConfigService,
  TaxRateDto,
  TermsTemplateDto,
} from '@/services/sales-config.service';

export interface DocCustomer {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  location: string;
  region: string;
  paymentTerms: string;
  salesBlock: boolean;
}

/** The masters a quotation or order form needs, loaded once. */
export function useSalesMasters() {
  const [customers, setCustomers] = useState<DocCustomer[]>([]);
  const [products, setProducts] = useState<PriceListItemDto[]>([]);
  const [taxRates, setTaxRates] = useState<TaxRateDto[]>([]);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTermsDto[]>([]);
  const [termsTemplates, setTermsTemplates] = useState<TermsTemplateDto[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    const fail = (what: string) => (err: unknown) => {
      if (live) setErrors((e) => [...e, `${what}: ${err instanceof Error ? err.message : 'failed'}`]);
      return [] as any[];
    };
    Promise.all([
      crmService.customers.getAll().catch(fail('Customers')),
      salesConfigService.getPriceListItems().catch(fail('Price list')),
      salesConfigService.getTaxRates().catch(fail('Tax rates')),
      salesConfigService.getPaymentTerms().catch(fail('Payment terms')),
      salesConfigService.getTermsTemplates().catch(fail('Terms templates')),
    ]).then(([c, p, t, pt, tt]) => {
      if (!live) return;
      setCustomers(
        (Array.isArray(c) ? c : []).map((r: any) => ({
          id: String(r.id),
          name: r.customerName ?? r.name ?? '',
          contactPerson: r.contactPerson ?? '',
          email: r.email ?? '',
          phone: r.phone ?? '',
          location: r.location ?? '',
          region: r.region ?? '',
          paymentTerms: r.paymentTerms ?? '',
          salesBlock: Boolean(r.salesBlock),
        })),
      );
      setProducts((p as PriceListItemDto[]).filter((x) => String(x.status).toLowerCase() === 'active'));
      setTaxRates((t as TaxRateDto[]).filter((x) => x.status === 'active'));
      setPaymentTerms((pt as PaymentTermsDto[]).filter((x) => x.status === 'active'));
      setTermsTemplates((tt as TermsTemplateDto[]).filter((x) => x.status === 'active'));
    });
    return () => {
      live = false;
    };
  }, []);

  return { customers, products, taxRates, paymentTerms, termsTemplates, errors };
}
