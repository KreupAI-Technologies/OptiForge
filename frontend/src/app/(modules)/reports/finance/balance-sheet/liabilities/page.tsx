'use client';

import { BalanceSheetSectionView } from '@/components/finance/statements/StatementViews';

export default function Page() {
  return <BalanceSheetSectionView title="Liabilities" description="Liability accounts" sections={['currentLiabilities', 'nonCurrentLiabilities']} />;
}
