'use client';

import { BalanceSheetSectionView } from '@/components/finance/statements/StatementViews';

export default function Page() {
  return <BalanceSheetSectionView title="Equity" description="Equity accounts" sections={['equity']} />;
}
