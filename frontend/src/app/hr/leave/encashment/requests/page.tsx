'use client';

import EncashmentBoard from '@/components/hr/leave/EncashmentBoard';

export default function Page() {
  return (
    <div className="p-3 space-y-2">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Leave Encashment Requests
        </h1>
        <p className="text-gray-600 mt-1">Encash unused leave: days and amount come from the leave balance and the employee's basic salary.</p>
      </div>
      <EncashmentBoard view="requests" />
    </div>
  );
}
