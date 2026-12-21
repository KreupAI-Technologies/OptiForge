'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function EsiContributionPage() {
  return <PayrollSlipReport kind="esi" title="ESI Contribution" subtitle="Monthly ESI contribution for employees up to the wage ceiling; prepare and file under ESI Returns" />;
}
