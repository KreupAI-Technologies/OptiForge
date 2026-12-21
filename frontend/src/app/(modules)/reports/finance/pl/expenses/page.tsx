'use client';

import { ProfitLossSectionView } from '@/components/finance/statements/StatementViews';

export default function Page() {
  return <ProfitLossSectionView title="Expenses" description="Operating expenses, finance costs and tax by account" sections={['operatingExpenses', 'financialExpenses', 'otherExpenses']} />;
}
