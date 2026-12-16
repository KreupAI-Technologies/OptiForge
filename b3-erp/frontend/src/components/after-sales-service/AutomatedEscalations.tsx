'use client';

import Link from 'next/link';
import { ServiceRequestsBoard } from './requests/ServiceRequestsBoard';

/**
 * Escalated service requests. Escalation steps come from each SLA policy
 * (default: level 1 at 75% of the resolution time, level 2 at the breach);
 * "Run escalations" raises the requests that reached a step.
 */
export default function AutomatedEscalations() {
  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-600">
        Escalation rules are set per SLA policy on the{' '}
        <Link href="/after-sales-service/service-requests/sla-dashboard" className="text-blue-600 hover:underline">
          SLA dashboard
        </Link>
        .
      </p>
      <ServiceRequestsBoard preset="escalated" />
    </div>
  );
}
