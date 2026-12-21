import { TenantContext } from '../tenancy/tenant-context';

/** The company a seeder is filling; seeders only run inside one. */
export function seedCompanyId(): string {
  const companyId = TenantContext.companyId();
  if (!companyId) {
    throw new Error(
      'Company seeders run only inside a company context (CompanyProvisioningService)',
    );
  }
  return companyId;
}
