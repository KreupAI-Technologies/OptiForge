'use client';

import { ProfitLossSectionView } from '@/components/finance/statements/StatementViews';

export default function Page() {
  return <ProfitLossSectionView title="Revenue" description="Revenue and other income by account" sections={['revenue', 'otherIncome']} />;
}
