'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ErrorPanel } from '@/components/ErrorPanel';
import { Button, buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  const router = useRouter();
  return (
    <ErrorPanel
      title="Page not found"
      actions={
        <>
          <Link href="/dashboard" className={buttonVariants()}>
            Go to dashboard
          </Link>
          <Button variant="outline" onClick={() => router.back()}>
            Go back
          </Button>
        </>
      }
    >
      The address may be mistyped, or the page may have moved. Use the menu or the page search to find it.
    </ErrorPanel>
  );
}
