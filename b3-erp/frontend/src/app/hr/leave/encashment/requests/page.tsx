'use client';

import { DollarSign } from 'lucide-react';
import EncashmentBoard from '@/components/hr/leave/EncashmentBoard';

export default function Page() {
  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <DollarSign className="h-7 w-7 text-green-600" />
          Leave Encashment Requests
        </h1>
        <p className="text-gray-600 mt-1">Encash unused leave: days and amount come from the leave balance and the employee's basic salary.</p>
      </div>
      <EncashmentBoard view="requests" />
    </div>
  );
}
