'use client';

import { AlertTriangle, CheckCircle2, Circle, XCircle } from 'lucide-react';
import type { ConnectorState } from '@/services/it-admin.service';

const STATE: Record<ConnectorState, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  connected: { label: 'Working', cls: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle2 },
  attention: { label: 'Needs attention', cls: 'bg-yellow-50 text-yellow-800 border-yellow-200', Icon: AlertTriangle },
  off: { label: 'Switched off', cls: 'bg-gray-50 text-gray-700 border-gray-200', Icon: XCircle },
  not_set_up: { label: 'Not set up', cls: 'bg-gray-50 text-gray-500 border-gray-200', Icon: Circle },
};

/** Connector state as an icon and a word, never colour alone. */
export function StateBadge({ state }: { state: ConnectorState }) {
  const s = STATE[state] ?? STATE.not_set_up;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium ${s.cls}`}>
      <s.Icon className="w-3.5 h-3.5" />
      {s.label}
    </span>
  );
}
