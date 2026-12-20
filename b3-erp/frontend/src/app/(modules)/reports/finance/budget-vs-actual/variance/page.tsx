'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LedgerView } from '@/components/finance/statements/StatementViews';

function Drill() {
  const value = useSearchParams().get('code') ?? undefined;
  return <LedgerView title="Budget Line: Account Ledger" initialAccountCode={value} initialPeriod="fy-to-date" />;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Drill />
    </Suspense>
  );
}
