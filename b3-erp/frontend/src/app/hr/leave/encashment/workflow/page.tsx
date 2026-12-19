'use client';

import { DollarSign } from 'lucide-react';
import EncashmentRules from '@/components/hr/leave/EncashmentRules';

export default function Page() {
  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <DollarSign className="h-7 w-7 text-green-600" />
          Encashment Approval Workflow
        </h1>
        <p className="text-gray-600 mt-1">Amount bands and the approval levels each needs.</p>
      </div>
      <EncashmentRules />
    </div>
  );
}
