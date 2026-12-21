'use client';

import { useState } from 'react';
import {
  ACTION_LABELS,
  ACTIONS_BY_STATUS,
  runWorkOrderAction,
  WorkOrderAction,
  WorkOrderRow,
} from './work-order-api';

const STYLE: Record<WorkOrderAction, string> = {
  submit: 'bg-blue-600 text-white hover:bg-blue-700',
  release: 'bg-purple-600 text-white hover:bg-purple-700',
  start: 'bg-green-600 text-white hover:bg-green-700',
  progress: 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50',
  hold: 'bg-orange-500 text-white hover:bg-orange-600',
  resume: 'bg-green-600 text-white hover:bg-green-700',
  complete: 'bg-emerald-600 text-white hover:bg-emerald-700',
  close: 'bg-gray-700 text-white hover:bg-gray-800',
  cancel: 'bg-white border border-red-300 text-red-600 hover:bg-red-50',
  delete: 'bg-white border border-red-300 text-red-600 hover:bg-red-50',
};

interface Props {
  workOrder: Pick<WorkOrderRow, 'id' | 'woNumber' | 'rawStatus' | 'producedQuantity' | 'quantity'>;
  /** Called after an action succeeded (reload the data). */
  onChanged: (action: WorkOrderAction) => void;
  /** Limit to these actions (default: every action valid for the status). */
  only?: WorkOrderAction[];
  size?: 'sm' | 'md';
}

/** Lifecycle buttons for a work order, valid for its current status. */
export default function WorkOrderActions({ workOrder, onChanged, only, size = 'sm' }: Props) {
  const [busy, setBusy] = useState<WorkOrderAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actions = (ACTIONS_BY_STATUS[workOrder.rawStatus] ?? []).filter((a) => !only || only.includes(a));
  if (actions.length === 0) return null;

  const run = async (action: WorkOrderAction) => {
    setBusy(action);
    setError(null);
    try {
      if (await runWorkOrderAction(workOrder, action)) onChanged(action);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  };

  const pad = size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm';
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-1">
        {actions.map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => run(a)}
            disabled={busy !== null}
            className={`rounded-md font-medium disabled:opacity-50 ${pad} ${STYLE[a]}`}
          >
            {busy === a ? '...' : ACTION_LABELS[a]}
          </button>
        ))}
      </div>
      {error && <span className="max-w-xs text-right text-xs text-red-600">{error}</span>}
    </div>
  );
}
