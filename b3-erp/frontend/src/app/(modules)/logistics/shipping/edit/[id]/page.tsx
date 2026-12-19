'use client';

import { use } from 'react';
import ShipmentFormScreen from '@/components/logistics/ShipmentFormScreen';

export default function EditShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ShipmentFormScreen shipmentId={id} />;
}
