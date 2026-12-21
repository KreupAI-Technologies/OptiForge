'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function EsiReportPage() {
  return <PayrollSlipReport kind="esi" title="ESI Report" subtitle="ESI wages and employee / employer contributions for covered employees" />;
}
