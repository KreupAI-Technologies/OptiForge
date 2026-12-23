'use client';

import { useState } from 'react';
import { Calendar, CheckCircle, Clock, User, X, XCircle } from 'lucide-react';
import { dateText } from '@/lib/date-text';
import { HrMovementsService, type EmployeeMovement } from '@/services/hr-movements.service';

type Request = Pick<
  EmployeeMovement,
  | 'id'
  | 'employeeCode'
  | 'name'
  | 'type'
  | 'fromDesignation'
  | 'toDesignation'
  | 'fromDepartment'
  | 'toDepartment'
  | 'effectiveDate'
  | 'requestDate'
  | 'requestedBy'
  | 'approvedBy'
  | 'reason'
  | 'status'
>;

interface Props {
  request: Request;
  onClose: () => void;
  onSaved: () => void;
}

const DATE = { day: 'numeric', month: 'short', year: 'numeric' } as const;

/** One transfer or promotion request: where it stands, and the next decision on it. */
export function TransferPromotionWorkflowModal({ request, onClose, onSaved }: Props) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (status: EmployeeMovement['status']) => {
    setSaving(true);
    setError(null);
    try {
      await HrMovementsService.setStatus(request.id, status);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The decision could not be saved.');
      setSaving(false);
    }
  };

  const rejected = request.status === 'rejected';
  const decided = request.status !== 'pending';
  const done = request.status === 'implemented';
  const steps = [
    { name: 'Requested', state: 'done', by: request.requestedBy, on: request.requestDate },
    {
      name: rejected ? 'Rejected' : 'Approved',
      state: rejected ? 'rejected' : decided ? 'done' : 'waiting',
      by: request.approvedBy,
    },
    ...(rejected
      ? []
      : [{ name: 'Put into effect', state: done ? 'done' : 'waiting', on: request.effectiveDate }]),
  ] as Array<{ name: string; state: 'done' | 'waiting' | 'rejected'; by?: string; on?: string }>;

  const button = 'px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50';

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-3 z-50">
      <div className="bg-white rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto" role="dialog" aria-label="Request status">
        <div className="flex justify-between items-start border-b border-gray-200 p-4">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              {request.name} ({request.employeeCode})
            </h2>
            <p className="text-sm text-gray-600">
              {request.fromDesignation} to {request.toDesignation}
              {request.fromDepartment !== request.toDepartment &&
                `, ${request.fromDepartment} to ${request.toDepartment}`}
            </p>
            {request.reason && <p className="mt-1 text-sm text-gray-500">{request.reason}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-gray-500 hover:bg-gray-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <ol className="space-y-3 p-4">
          {steps.map((step) => (
            <li key={step.name} className="flex gap-3">
              {step.state === 'done' ? (
                <CheckCircle className="w-5 h-5 text-green-600" />
              ) : step.state === 'rejected' ? (
                <XCircle className="w-5 h-5 text-red-600" />
              ) : (
                <Clock className="w-5 h-5 text-gray-400" />
              )}
              <div className="text-sm">
                <p className="font-semibold text-gray-900">
                  {step.name}
                  {step.state === 'waiting' && <span className="font-normal text-gray-500"> (not yet)</span>}
                </p>
                <p className="flex gap-3 text-gray-600">
                  {step.by && (
                    <span className="flex items-center gap-1">
                      <User className="w-4 h-4" />
                      {step.by}
                    </span>
                  )}
                  {step.on && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      {dateText(step.on, 'en-IN', DATE)}
                    </span>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ol>

        {error && <p className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {(request.status === 'pending' || request.status === 'approved') && (
          <div className="flex justify-end gap-2 border-t border-gray-200 p-4">
            {request.status === 'pending' ? (
              <>
                <button disabled={saving} onClick={() => decide('rejected')} className={`${button} bg-red-600 hover:bg-red-700`}>
                  Reject
                </button>
                <button disabled={saving} onClick={() => decide('approved')} className={`${button} bg-green-600 hover:bg-green-700`}>
                  Approve
                </button>
              </>
            ) : (
              <button disabled={saving} onClick={() => decide('implemented')} className={`${button} bg-indigo-600 hover:bg-indigo-700`}>
                Mark as in effect
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
