'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LedgerView } from '@/components/finance/statements/StatementViews';

function AccountLedger() {
  const code = useSearchParams().get('code') ?? undefined;
  return <LedgerView title="Account Ledger" initialAccountCode={code} />;
}

export default function AccountLedgerPage() {
  return (
    <Suspense fallback={null}>
      <AccountLedger />
    </Suspense>
  );
}
