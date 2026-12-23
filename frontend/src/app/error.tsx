'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ErrorPanel } from '@/components/ErrorPanel';
import { Button, buttonVariants } from '@/components/ui/button';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Error:', error);
  }, [error]);

  return (
    <ErrorPanel
      title="Something went wrong"
      reference={error.digest}
      actions={
        <>
          <Button onClick={reset}>Try again</Button>
          <Link href="/dashboard" className={buttonVariants({ variant: 'outline' })}>
            Go to dashboard
          </Link>
        </>
      }
    >
      This page could not be shown. Try again; if it keeps happening, contact your administrator.
      {process.env.NODE_ENV === 'development' && <pre className="mt-2 overflow-auto text-xs text-red-700">{error.stack ?? error.message}</pre>}
    </ErrorPanel>
  );
}
