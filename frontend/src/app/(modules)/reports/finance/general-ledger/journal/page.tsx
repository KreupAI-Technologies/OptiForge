'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/** Old link target: a journal opens in Finance > Accounting. */
function JournalRedirect() {
  const id = useSearchParams().get('id');
  const router = useRouter();
  useEffect(() => {
    router.replace(id ? `/finance/accounting/view/${encodeURIComponent(id)}` : '/reports/finance/general-ledger');
  }, [id, router]);
  return <p className="p-3 text-sm text-gray-500">Opening the journal…</p>;
}

export default function JournalPage() {
  return (
    <Suspense fallback={null}>
      <JournalRedirect />
    </Suspense>
  );
}
