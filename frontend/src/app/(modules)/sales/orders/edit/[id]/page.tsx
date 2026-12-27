'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import apiClient from '@/lib/api-client';
import SalesOrderForm, { DraftOrder } from '@/components/sales/SalesOrderForm';
import { buttonVariants } from '@/components/ui/button';

/** Edits a draft sales order. Once confirmed, an order only moves through its steps. */
export default function EditSalesOrderPage() {
  const id = useParams().id as string;
  const [order, setOrder] = useState<DraftOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    apiClient
      .get(`/sales/orders/${id}`)
      .then((res) => live && setOrder(res.data))
      .catch((err) => live && setError(err?.response?.data?.message || err?.message || 'Could not load the order'));
    return () => {
      live = false;
    };
  }, [id]);

  if (error) return <p className="p-3 text-red-600">{error}</p>;
  if (!order) return <p className="p-3 text-gray-600">Loading order…</p>;
  if ((order.status ?? '').toLowerCase() !== 'draft') {
    return (
      <div className="p-3 space-y-2">
        <p className="text-gray-700">
          {order.orderNumber} is no longer a draft, so its customer, lines and prices are fixed.
        </p>
        <Link href={`/sales/orders/${order.id}`} className={buttonVariants({ variant: 'outline' })}>
          Open the order
        </Link>
      </div>
    );
  }
  return <SalesOrderForm key={order.id} order={order} />;
}
