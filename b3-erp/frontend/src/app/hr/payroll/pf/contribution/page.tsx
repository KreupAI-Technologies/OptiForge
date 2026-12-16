'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function PfContributionPage() {
  return <PayrollSlipReport kind="pf" title="PF Contribution" subtitle="Monthly provident fund contribution per member from the processed payroll; prepare and file the ECR under PF Returns" />;
}
