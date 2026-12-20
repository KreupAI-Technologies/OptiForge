'use client';

import { BalanceSheetSectionView } from '@/components/finance/statements/StatementViews';

export default function Page() {
  return <BalanceSheetSectionView title="Assets" description="Asset accounts" sections={['currentAssets', 'nonCurrentAssets']} />;
}
