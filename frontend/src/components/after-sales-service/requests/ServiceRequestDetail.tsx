'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Edit, Printer } from 'lucide-react';
import {
  afterSalesRequests,
  fmtDateTime,
  humanise,
  ServiceRequest,
  SLA_LABEL,
  SLA_TONE,
  SR_STATUS_LABEL,
  SR_STATUS_TONE,
} from '@/services/after-sales-requests.service';
import { ACTION_LABEL, availableActions, INSTANT, runInstant, ServiceRequestActionDialog, SrAction } from './ServiceRequestActions';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-900">{children || '-'}</dd>
    </div>
  );
}

/** One service request: details, SLA clock, actions and history. */
export function ServiceRequestDetail({ id }: { id: string }) {
  const [r, setR] = useState<ServiceRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<SrAction | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setR(await afterSalesRequests.get(id));
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!r) return <p className="p-6 text-sm text-gray-500">{error ?? 'Loading…'}</p>;

  const act = async (a: SrAction) => {
    setError(null);
    if (INSTANT.includes(a)) {
      try {
        await runInstant(r, a);
        load();
      } catch (e: any) {
        setError(e.message);
      }
    } else setDialog(a);
  };

  const editable = ['open', 'acknowledged', 'in_progress', 'on_hold'].includes(r.status);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2 print:hidden">
        <Link href="/after-sales-service/service-requests" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-4 w-4" /> Service requests
        </Link>
        <div className="flex flex-wrap gap-2">
          {availableActions(r).map((a) => (
            <button
              key={a}
              onClick={() => act(a)}
              className={`px-3 py-1.5 text-sm rounded-lg border ${a === 'resolve' || a === 'close' ? 'bg-blue-600 text-white border-blue-600' : a === 'cancel' ? 'text-red-600' : ''}`}
            >
              {ACTION_LABEL[a]}
            </button>
          ))}
          {editable && (
            <Link href={`/after-sales-service/field-service/add?serviceRequestId=${r.id}`} className="px-3 py-1.5 text-sm rounded-lg border flex items-center gap-1">
              Book field visit
            </Link>
          )}
          {editable && (
            <Link href={`/after-sales-service/service-requests/edit/${r.id}`} className="px-3 py-1.5 text-sm rounded-lg border flex items-center gap-1">
              <Edit className="h-4 w-4" /> Edit
            </Link>
          )}
          <button onClick={() => window.print()} className="px-3 py-1.5 text-sm rounded-lg border flex items-center gap-1">
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="bg-white border rounded-lg p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-gray-500">{r.requestNumber}</p>
            <h1 className="text-xl font-semibold text-gray-900">{r.subject}</h1>
            <div className="flex flex-wrap gap-2 mt-1">
              <span className={`text-xs px-2 py-0.5 rounded-full ${SR_STATUS_TONE[r.status]}`}>{SR_STATUS_LABEL[r.status]}</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 capitalize">{r.priority} priority</span>
              <span className={`text-xs px-2 py-0.5 rounded ${SLA_TONE[r.slaStatus]}`}>SLA {SLA_LABEL[r.slaStatus]}</span>
              {r.escalationLevel > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                  Escalated L{r.escalationLevel}
                  {r.escalatedTo ? ` to ${r.escalatedTo}` : ''}
                </span>
              )}
            </div>
          </div>
          <div className="text-right text-sm">
            <p>
              Response due {fmtDateTime(r.slaResponseDue)}{' '}
              {r.responseBreached && <span className="text-red-600">(missed)</span>}
              {r.responseTimeHours != null && <span className="text-gray-500"> · answered in {r.responseTimeHours} h</span>}
            </p>
            <p>
              Resolution due {fmtDateTime(r.slaResolutionDue)}
              {r.resolutionTimeHours != null && <span className="text-gray-500"> · resolved in {r.resolutionTimeHours} h</span>}
              {r.hoursToResolutionDue != null && (
                <span className={r.hoursToResolutionDue < 0 ? 'text-red-600' : 'text-gray-500'}>
                  {' '}
                  · {r.hoursToResolutionDue < 0 ? `${Math.abs(r.hoursToResolutionDue)} h over` : `${r.hoursToResolutionDue} h left`}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-2">Issue</h2>
            <p className="text-sm whitespace-pre-wrap text-gray-700">{r.issueDescription}</p>
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
              <Field label="Service type">{humanise(r.serviceType)}</Field>
              <Field label="Channel">{humanise(r.channel)}</Field>
              <Field label="Category">{r.issueCategory}</Field>
              <Field label="Product">{r.productName}</Field>
              <Field label="Serial no.">{r.serialNumber}</Field>
              <Field label="Billable">{r.isBillable ? 'Yes' : 'No (warranty / contract)'}</Field>
            </dl>
            {r.diagnosisNotes && <p className="text-sm mt-3"><b>Diagnosis:</b> {r.diagnosisNotes}</p>}
          </div>
          {(r.resolution || r.rootCause || r.partsUsed?.length) && (
            <div className="bg-white border rounded-lg p-4">
              <h2 className="font-semibold mb-2">Resolution</h2>
              {r.resolution && <p className="text-sm whitespace-pre-wrap">{r.resolution}</p>}
              <dl className="grid grid-cols-3 gap-3 mt-2">
                <Field label="Root cause">{r.rootCause}</Field>
                <Field label="Labour hours">{r.laborHours}</Field>
                <Field label="Customer rating">{r.customerRating ? `${r.customerRating} / 5` : null}</Field>
              </dl>
              {!!r.partsUsed?.length && (
                <ul className="text-sm mt-2 list-disc pl-5">
                  {(r.partsUsed ?? []).map((p, i) => (
                    <li key={i}>
                      {p.quantity} × {p.description} {p.partNumber ? `(${p.partNumber})` : ''}
                    </li>
                  ))}
                </ul>
              )}
              {r.customerFeedback && <p className="text-sm mt-2 italic">“{r.customerFeedback}”</p>}
            </div>
          )}
          <div className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-2">History</h2>
            <ol className="space-y-2">
              {(r.history ?? []).map((h) => (
                <li key={h.id} className="text-sm border-l-2 border-gray-200 pl-3">
                  <p>
                    <span className="font-medium capitalize">{humanise(h.action)}</span>
                    {h.previousStatus && h.newStatus && h.previousStatus !== h.newStatus && (
                      <span className="text-gray-500"> · {humanise(h.previousStatus)} → {humanise(h.newStatus)}</span>
                    )}
                  </p>
                  {h.notes && <p className="text-gray-700 whitespace-pre-wrap">{h.notes}</p>}
                  <p className="text-xs text-gray-400">
                    {h.performedBy} · {fmtDateTime(h.performedAt)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="space-y-3">
          <div className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-2">Customer</h2>
            <dl className="space-y-2">
              <Field label="Customer">
                {r.customerId ? (
                  <Link className="text-blue-600 hover:underline" href={`/crm/customers/360?id=${r.customerId}`}>
                    {r.customerName}
                  </Link>
                ) : (
                  r.customerName
                )}
              </Field>
              <Field label="Contact">{r.customerContact}</Field>
              <Field label="Phone">{r.customerPhone && <a href={`tel:${r.customerPhone}`}>{r.customerPhone}</a>}</Field>
              <Field label="Email">{r.customerEmail && <a href={`mailto:${r.customerEmail}`}>{r.customerEmail}</a>}</Field>
              <Field label="Service address">{r.serviceAddress}</Field>
            </dl>
          </div>
          <div className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-2">Assignment</h2>
            <dl className="space-y-2">
              <Field label="Technician">{r.assignedTechnician}</Field>
              <Field label="Team">{r.assignedTeam}</Field>
              <Field label="Visit scheduled">{r.scheduledDate ? fmtDateTime(r.scheduledDate) : null}</Field>
              <Field label="On hold for">{r.onHoldReason}</Field>
              <Field label="Escalation reason">{r.escalationReason}</Field>
              <Field label="Raised by">{r.createdBy} · {fmtDateTime(r.createdAt)}</Field>
            </dl>
          </div>
        </div>
      </div>

      {dialog && (
        <ServiceRequestActionDialog
          action={dialog}
          request={r}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            load();
          }}
        />
      )}
    </div>
  );
}
