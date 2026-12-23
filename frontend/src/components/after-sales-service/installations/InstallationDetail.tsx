'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Circle } from 'lucide-react';
import {
  Installation,
  installations,
  INSTALL_STATUS_LABEL,
  INSTALL_STATUS_TONE,
  INSTALL_STEPS,
  SITE_CHECKS,
} from '@/services/installation.service';
import { fmtDate, fmtDateTime, humanise } from '@/services/warranty.service';
import { INSTALL_ACTION_LABEL, InstallAction, InstallationActionDialog, installActions } from './InstallationDialogs';

/** One installation: site, survey, crew, steps, units (with warranties) and history, with its actions. */
export function InstallationDetail({ id }: { id: string }) {
  const router = useRouter();
  const [inst, setInst] = useState<Installation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<InstallAction | null>(null);

  const load = useCallback(() => {
    installations
      .get(id)
      .then(setInst)
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const remove = async () => {
    if (!inst || !window.confirm(`Delete ${inst.installationNumber}?`)) return;
    try {
      await installations.remove(inst.id);
      router.push('/after-sales-service/installations');
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (error && !inst) return <p className="text-red-600">{error}</p>;
  if (!inst) return <p className="text-gray-500">Loading…</p>;

  const Field = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-sm text-gray-900">{value || '-'}</p>
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div>
          <Link href="/after-sales-service/installations" className="text-sm text-blue-600">
            ← Installations
          </Link>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            {inst.installationNumber}
            <span className={`px-2 py-0.5 rounded text-xs ${INSTALL_STATUS_TONE[inst.status]}`}>{INSTALL_STATUS_LABEL[inst.status]}</span>
          </h1>
          <p className="text-sm text-gray-500">
            {inst.customerName} · {inst.installationAddress}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['pending', 'scheduled'].includes(inst.status) && (
            <Link href={`/after-sales-service/installations/edit/${inst.id}`} className={buttonVariants({ variant: 'outline' })}>
              Edit
            </Link>
          )}
          {installActions(inst).map((a) => (
            <button
              key={a}
              onClick={() => setAction(a)}
              className={`px-3 py-2 text-sm rounded-lg border ${a === 'cancel' ? 'text-red-600 bg-white' : 'bg-blue-600 text-white'}`}
            >
              {INSTALL_ACTION_LABEL[a]}
            </button>
          ))}
          {['pending', 'cancelled'].includes(inst.status) && (
            <Button variant="outline" onClick={remove} className="text-red-700">
              Delete
            </Button>
          )}
        </div>
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {inst.cancellationReason && <p className="text-sm text-red-700">Cancelled: {inst.cancellationReason}</p>}
      {inst.hasIssues && <p className="text-sm text-red-700">Open issue: {inst.issueDescription}</p>}

      <div className="grid lg:grid-cols-3 gap-2">
        <section className="bg-white rounded-lg border p-3 grid grid-cols-2 gap-2 lg:col-span-2">
          <Field label="Contact" value={[inst.customerContact, inst.customerPhone].filter(Boolean).join(' · ')} />
          <Field label="Email" value={inst.customerEmail} />
          <Field label="Site contact" value={[inst.siteContactPerson, inst.siteContactPhone].filter(Boolean).join(' · ')} />
          <Field label="City / PIN" value={[inst.city, inst.state, inst.pincode].filter(Boolean).join(', ')} />
          <Field label="Sales order" value={inst.salesOrderNumber} />
          <Field label="Requested" value={fmtDate(inst.requestedDate)} />
          <Field
            label="Scheduled"
            value={inst.scheduledDate ? `${fmtDate(inst.scheduledDate)} ${inst.scheduledTimeSlot ?? ''}${inst.overdue ? ' (overdue)' : ''}` : 'Not scheduled'}
          />
          <Field label="Rescheduled" value={inst.rescheduleCount ? `${inst.rescheduleCount} time(s)` : 'No'} />
          <Field label="Lead technician" value={inst.leadTechnician} />
          <Field label="Team" value={inst.assignedTeam} />
          <Field label="Started" value={fmtDateTime(inst.actualStartDate)} />
          <Field label="Finished" value={fmtDateTime(inst.actualEndDate)} />
          <Field label="Signed off by" value={inst.customerSignature ? `${inst.customerSignature}, ${fmtDate(inst.signoffDate)}` : null} />
          <Field label="Customer rating" value={inst.customerRating ? `${inst.customerRating} / 5` : null} />
        </section>

        <section className="bg-white rounded-lg border p-3 space-y-2">
          <h2 className="font-semibold">Site survey</h2>
          {inst.siteSurvey ? (
            <>
              <p className={`text-sm ${inst.siteReady ? 'text-green-700' : 'text-amber-700'}`}>
                {inst.siteReady ? 'Site ready' : 'Site not ready'} · {inst.siteSurvey.surveyedBy}, {fmtDate(inst.siteSurvey.surveyedAt)}
              </p>
              <ul className="text-sm space-y-1">
                {SITE_CHECKS.filter((c) => c in inst.siteSurvey!.checks).map((c) => (
                  <li key={c} className="flex items-center gap-2 capitalize">
                    {inst.siteSurvey!.checks[c] ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <Circle className="w-4 h-4 text-amber-500" />}
                    {c}
                  </li>
                ))}
              </ul>
              {inst.siteSurvey.notes && <p className="text-xs text-gray-600">{inst.siteSurvey.notes}</p>}
            </>
          ) : (
            <p className="text-sm text-gray-500">Not surveyed yet.</p>
          )}
        </section>
      </div>

      <div className="grid lg:grid-cols-3 gap-2">
        <section className="bg-white rounded-lg border p-3 lg:col-span-2">
          <h2 className="font-semibold mb-2">Equipment ({inst.totalItems})</h2>
          <DataGrid>
            <thead className="text-gray-500">
              <tr>
                <th>Product</th>
                <th>Qty</th>
                <th>Serial</th>
                <th>Warranty</th>
              </tr>
            </thead>
            <tbody>
              {(inst.equipmentItems ?? []).map((it, i) => (
                <tr key={i} className="border-t">
                  <td>
                    {it.productName}
                    {it.productCode && <span className="text-xs text-gray-500"> ({it.productCode})</span>}
                  </td>
                  <td>{it.quantity}</td>
                  <td>{it.serialNumber ?? '-'}</td>
                  <td>
                    {it.warrantyId ? (
                      <Link href={`/after-sales-service/warranties/view/${it.warrantyId}`} className="text-blue-600">
                        Registered
                      </Link>
                    ) : it.warrantyMonths ? (
                      `${it.warrantyMonths} months at handover`
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
          {inst.installationReport && (
            <div className="mt-3">
              <p className="text-xs text-gray-500">Report</p>
              <p className="text-sm whitespace-pre-wrap">{inst.installationReport}</p>
            </div>
          )}
          {inst.installationNotes && (
            <div className="mt-3">
              <p className="text-xs text-gray-500">Site notes</p>
              <p className="text-sm whitespace-pre-wrap">{inst.installationNotes}</p>
            </div>
          )}
        </section>

        <section className="bg-white rounded-lg border p-3 space-y-2">
          <h2 className="font-semibold">Progress · {inst.completionPercentage}%</h2>
          <div className="h-2 bg-gray-100 rounded">
            <div className="h-2 bg-blue-500 rounded" style={{ width: `${inst.completionPercentage}%` }} />
          </div>
          <ul className="text-sm space-y-1">
            {INSTALL_STEPS.map((s) => (
              <li key={s} className="flex items-center gap-2 capitalize">
                {inst.stepsDone.includes(s) ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <Circle className="w-4 h-4 text-gray-300" />}
                {humanise(s)}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="bg-white rounded-lg border p-3">
        <h2 className="font-semibold mb-2">History</h2>
        <ul className="space-y-1 text-sm">
          {[...inst.timeline].reverse().map((e, i) => (
            <li key={i}>
              <span className="text-gray-500">{fmtDateTime(e.at)}</span> · <span className="capitalize">{humanise(e.action)}</span> by {e.by}
              {e.note && <span className="text-gray-600"> · {e.note}</span>}
            </li>
          ))}
        </ul>
      </section>

      {action && (
        <InstallationActionDialog
          action={action}
          inst={inst}
          onClose={() => setAction(null)}
          onDone={(i) => {
            setAction(null);
            setInst(i);
          }}
        />
      )}
    </div>
  );
}
