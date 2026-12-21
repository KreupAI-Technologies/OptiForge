'use client';

import { SlaDashboard } from './requests/SlaDashboard';

/** Live SLA position of open service requests (same data as the SLA dashboard). */
export default function LiveSLATracking() {
  return <SlaDashboard compact />;
}
