'use client';

import { useEffect } from 'react';
import { ErrorPanel } from '@/components/ErrorPanel';
import { Button, buttonVariants } from '@/components/ui/button';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Global Error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <ErrorPanel
          title="Something went wrong"
          reference={error.digest}
          actions={
            <>
              <Button onClick={reset}>Try again</Button>
              {/* A full page load on purpose: the app frame itself has failed. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/dashboard" className={buttonVariants({ variant: 'outline' })}>
                Go to dashboard
              </a>
            </>
          }
        >
          The application could not be loaded. Try again; if it keeps happening, contact your administrator.
        </ErrorPanel>
      </body>
    </html>
  );
}
