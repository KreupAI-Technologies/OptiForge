import { apiClient } from './api/client';

/** The signed-in company's own record (core_companies). */
export interface CompanyProfile {
  id: string;
  name: string;
  legalName: string | null;
  taxId: string;
  registrationNumber: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  logoUrl: string | null;
  baseCurrency: string;
  fiscalYearStart: string | null;
}

export type CompanyProfileInput = Pick<
  CompanyProfile,
  'name' | 'legalName' | 'taxId' | 'registrationNumber' | 'address' | 'email' | 'phone' | 'website'
>;

export const CompanyProfileService = {
  async get(): Promise<CompanyProfile> {
    return (await apiClient.get<CompanyProfile>('/companies/current')).data;
  },

  async update(input: CompanyProfileInput): Promise<CompanyProfile> {
    return (await apiClient.put<CompanyProfile>('/companies/current', input)).data;
  },

  async uploadLogo(file: File): Promise<CompanyProfile> {
    const form = new FormData();
    form.append('file', file);
    return (await apiClient.post<CompanyProfile>('/companies/current/logo', form)).data;
  },

  async removeLogo(): Promise<CompanyProfile> {
    return (await apiClient.delete<CompanyProfile>('/companies/current/logo')).data;
  },
};
