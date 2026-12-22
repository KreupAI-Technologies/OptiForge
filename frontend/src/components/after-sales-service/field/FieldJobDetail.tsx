'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Edit, Printer } from 'lucide-react';
import {
  FIELD_STATUS_LABEL,
  FIELD_STATUS_TONE,
  FieldJob,
  fieldService,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  humanise,
  PRIORITY_TONE,
} from '@/services/field-service.service';
import { FIELD_ACTION_LABEL, FIELD_INSTANT, FieldAction, FieldJobActionDialog, fieldActions, runFieldInstant } from './FieldJobActions';

/** One field job: site, schedule, technician, report and costs, timeline and the next actions. */
export function FieldJobDetail({ id }: { id: string }) {
  const [job, setJob] = useState<FieldJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<FieldAction | null>(null);

  const load = useCallback(() => {
    fieldService.get(id).then(setJob).catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);

  if (error && !job) return <p className="p-4 text-red-600">{error}</p>;
  if (!job) return <p className="p-4 text-gray-500">Loading…</p>;

  const act = async (a: FieldAction) => {
    if (!FIELD_INSTANT.includes(a)) return setAction(a);
    try {
      setError(null);
      await runFieldInstant(job, a);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-gray-500">{k}</span>
      <span className="text-right">{v ?? '-'}</span>
    </div>
  );

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap justify-between gap-3 items-start">
        <div>
          <Link href="/after-sales-service/field-service" className="text-sm text-blue-600 inline-flex items-center gap-1">
            <ArrowLeft className="h-4 w-4" /> Field service
          </Link>
          <h1 className="text-2xl font-bold">{job.jobNumber}</h1>
          <div className="flex gap-2 mt-1">
            <span className={`px-2 py-0.5 rounded text-xs ${FIELD_STATUS_TONE[job.status]}`}>{FIELD_STATUS_LABEL[job.status]}</span>
            <span className={`px-2 py-0.5 rounded text-xs capitalize ${PRIORITY_TONE[job.priority] ?? ''}`}>{job.priority}</span>
            {job.isOverdue && <span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-700">overdue</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {fieldActions(job).map((a) => (
            <button key={a} onClick={() => act(a)} className={`px-3 py-2 text-sm rounded-lg ${a === fieldActions(job)[0] ? 'bg-blue-600 text-white' : 'border bg-white'}`}>
              {FIELD_ACTION_LABEL[a]}
            </button>
          ))}
          {['scheduled', 'assigned', 'dispatched'].includes(job.status) && (
            <Link href={`/after-sales-service/field-service/edit/${job.id}`} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1">
              <Edit className="h-4 w-4" /> Edit
            </Link>
          )}
          <button onClick={() => window.print()} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1">
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Customer and site</h2>
          {row('Customer', job.customerName)}
          {row('Contact', job.customerContact)}
          {row('Phone', job.customerPhone)}
          {row('Address', job.serviceAddress)}
          {row('City', job.city)}
          {row('GPS', job.gpsCoordinates)}
          {row('Site contact', [job.siteContactPerson, job.siteContactPhone].filter(Boolean).join(' · ') || null)}
          {job.serviceRequest &&
            row(
              'Service request',
              <Link className="text-blue-600" href={`/after-sales-service/service-requests/view/${job.serviceRequest.id}`}>
                {job.serviceRequest.requestNumber} ({humanise(job.serviceRequest.status)})
              </Link>,
            )}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Schedule</h2>
          {row('Type', <span className="capitalize">{humanise(job.jobType)}</span>)}
          {row('Date', fmtDate(job.scheduledDate))}
          {row('Slot', job.scheduledTimeSlot ?? 'any time')}
          {row('Estimate', job.estimatedDuration ? `${job.estimatedDuration} min` : null)}
          {row('Technician', job.technicianName)}
          {row('Technician phone', job.technicianContact)}
          {row('Route stop', job.routeSequence)}
          {row('Dispatched', fmtDateTime(job.dispatchedAt))}
          {row('Checked in', fmtDateTime(job.actualStartTime))}
          {row('Finished', fmtDateTime(job.actualEndTime))}
          {row('Travel', job.travelTime != null ? `${job.travelTime} min` : null)}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Equipment and billing</h2>
          {row('Product', job.productName)}
          {row('Serial', job.serialNumber)}
          {row('Billable', job.isBillable ? 'Yes' : 'No')}
          {row('Billing', humanise(job.billingStatus))}
          {row('Parts', fmtMoney(job.partsCost))}
          {row('Labour', job.laborHours ? `${job.laborHours} h · ${fmtMoney(job.laborCost)}` : null)}
          {row('Travel cost', fmtMoney(job.travelCost))}
          {row('Other', fmtMoney(job.otherCharges))}
          {row('Total', <b>{fmtMoney(job.totalCost)}</b>)}
        </div>
      </div>

      <div className="bg-white border rounded-lg p-4 space-y-2">
        <h2 className="font-semibold">Work</h2>
        <p className="text-sm"><span className="text-gray-500">To do: </span>{job.workDescription ?? '-'}</p>
        {job.workPerformed && <p className="text-sm"><span className="text-gray-500">Performed: </span>{job.workPerformed}</p>}
        {job.partsUsed && (job.partsUsed ?? []).length > 0 && (
          <table className="text-sm min-w-full">
            <thead className="text-left text-gray-500">
              <tr><th>Part</th><th>Description</th><th>Qty</th><th>Unit price</th></tr>
            </thead>
            <tbody>
              {(job.partsUsed ?? []).map((p, i) => (
                <tr key={i}><td>{p.partNumber ?? '-'}</td><td>{p.description}</td><td>{p.quantity}</td><td>{fmtMoney(p.unitPrice)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        {job.status === 'completed' && (
          <p className="text-sm text-gray-600">
            Signed off by {job.customerSignature ?? 'nobody'} · rating {job.customerRating ?? '-'} · first-time fix {job.firstTimeFix ? 'yes' : 'no'}
            {job.followUpRequired ? ' · follow-up needed' : ''}
          </p>
        )}
        {job.cancellationReason && <p className="text-sm text-red-600">Cancelled: {job.cancellationReason}</p>}
      </div>

      <div className="bg-white border rounded-lg p-4">
        <h2 className="font-semibold mb-2">Timeline</h2>
        <ol className="space-y-1 text-sm">
          {[...job.timeline].reverse().map((e, i) => (
            <li key={i} className="flex gap-3">
              <span className="text-gray-500 w-32 shrink-0">{fmtDateTime(e.at)}</span>
              <span className="capitalize font-medium w-28 shrink-0">{humanise(e.action)}</span>
              <span className="text-gray-700">{e.note}</span>
              <span className="text-gray-400 ml-auto">{e.by}</span>
            </li>
          ))}
        </ol>
      </div>

      {action && (
        <FieldJobActionDialog
          action={action}
          job={job}
          onClose={() => setAction(null)}
          onDone={(j) => {
            setAction(null);
            if (action === 'delete') window.location.href = '/after-sales-service/field-service';
            else if (j) load();
          }}
        />
      )}
    </div>
  );
}
