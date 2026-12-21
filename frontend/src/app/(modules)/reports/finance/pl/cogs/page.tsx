'use client';

import { ProfitLossSectionView } from '@/components/finance/statements/StatementViews';

export default function Page() {
  return <ProfitLossSectionView title="Cost of Goods Sold" description="Cost of goods sold by account" sections={['costOfGoodsSold']} />;
}
