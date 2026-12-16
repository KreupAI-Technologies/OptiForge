'use client';

import { use, useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * /procurement/vendors/:id is the same vendor as /procurement/vendors/view/:id,
 * which shows the real record, its orders, invoices and status actions. This
 * older copy showed made-up figures, so it now forwards there.
 */
export default function VendorDetailsRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  useEffect(() => {
    router.replace(`/procurement/vendors/view/${id}`);
  }, [id, router]);
  return <div className="flex justify-center items-center min-h-screen text-gray-500">Opening vendor…</div>;
}
