'use client';

import { percentOf } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { fieldService, TIME_SLOTS, Technician } from '@/services/field-service.service';
import {
  Installation,
  INSTALL_STEPS,
  installations,
  InstallStep,
  SITE_CHECKS,
} from '@/services/installation.service';
import { humanise, isoDay } from '@/services/warranty.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

export type InstallAction = 'survey' | 'schedule' | 'start' | 'progress' | 'complete' | 'handover' | 'cancel';
export const INSTALL_ACTION_LABEL: Record<InstallAction, string> = {
  survey: 'Site survey',
  schedule: 'Schedule',
  start: 'Start on site',
  progress: 'Update progress',
  complete: 'Complete',
  handover: 'Hand over',
  cancel: 'Cancel',
};

/** Actions open to an installation in its current status. */
export function installActions(i: Installation): InstallAction[] {
  switch (i.status) {
    case 'pending':
      return ['survey', 'schedule', 'cancel'];
    case 'scheduled':
      return ['start', 'survey', 'schedule', 'cancel'];
    case 'in_progress':
      return ['progress', 'complete'];
    case 'completed':
      return ['handover'];
    default:
      return [];
  }
}

export function InstallationActionDialog({
  action,
  inst,
  onClose,
  onDone,
}: {
  action: InstallAction;
  inst: Installation;
  onClose: () => void;
  onDone: (i: Installation) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // survey
  const [checks, setChecks] = useState<Record<string, boolean>>(
    inst.siteSurvey?.checks ?? Object.fromEntries(SITE_CHECKS.map((c) => [c, false])),
  );
  const [notes, setNotes] = useState(inst.siteSurvey?.notes ?? '');
  // schedule
  const [techs, setTechs] = useState<Technician[]>([]);
  const [date, setDate] = useState(inst.scheduledDate?.slice(0, 10) ?? isoDay());
  const [slot, setSlot] = useState(inst.scheduledTimeSlot ?? TIME_SLOTS[0]);
  const [lead, setLead] = useState(inst.leadTechnicianId ?? '');
  const [crew, setCrew] = useState<string[]>((inst.technicianIds ?? []).filter((t) => t !== inst.leadTechnicianId));
  const [team, setTeam] = useState(inst.assignedTeam ?? '');
  const [override, setOverride] = useState(false);
  // progress
  const [steps, setSteps] = useState<InstallStep[]>(inst.stepsDone ?? []);
  const [siteNotes, setSiteNotes] = useState(inst.installationNotes ?? '');
  const [issue, setIssue] = useState(inst.hasIssues);
  const [issueText, setIssueText] = useState(inst.issueDescription ?? '');
  // complete
  const [serials, setSerials] = useState<string[]>((inst.equipmentItems ?? []).map((i) => i.serialNumber ?? ''));
  const [report, setReport] = useState(inst.installationReport ?? '');
  const [config, setConfig] = useState(inst.configurationDone ?? '');
  // handover
  const [signer, setSigner] = useState(inst.customerContact ?? '');
  const [trained, setTrained] = useState(inst.trainingProvided);
  const [rating, setRating] = useState('');
  const [warranties, setWarranties] = useState(true);
  const [months, setMonths] = useState('12');
  // cancel / note
  const [text, setText] = useState('');

  useEffect(() => {
    if (action === 'schedule') fieldService.technicians().then(setTechs).catch(() => setTechs([]));
  }, [action]);

  const run = async (fn: () => Promise<Installation>) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await fn());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    switch (action) {
      case 'survey':
        return run(() => installations.siteSurvey(inst.id, { checks, notes: notes.trim() || undefined }));
      case 'schedule':
        if (!lead) return setError('Pick the lead technician');
        return run(() =>
          installations.schedule(inst.id, {
            scheduledDate: date,
            scheduledTimeSlot: slot,
            leadTechnicianId: lead,
            technicianIds: crew.length ? [lead, ...crew] : undefined,
            assignedTeam: team.trim() || undefined,
            overrideReadiness: override || undefined,
            note: text.trim() || undefined,
          }),
        );
      case 'start':
        return run(() => installations.start(inst.id));
      case 'progress':
        return run(() =>
          installations.progress(inst.id, {
            stepsDone: steps,
            installationNotes: siteNotes,
            hasIssues: issue,
            issueDescription: issue ? issueText : '',
          }),
        );
      case 'complete':
        return run(() =>
          installations.complete(inst.id, {
            installationReport: report.trim(),
            configurationDone: config.trim() || undefined,
            serials: serials
              .map((s, index) => ({ index, serialNumber: s.trim() }))
              .filter((s, index) => s.serialNumber && s.serialNumber !== (inst.equipmentItems[index].serialNumber ?? '')),
          }),
        );
      case 'handover':
        return run(() =>
          installations.handover(inst.id, {
            signedOffBy: signer.trim(),
            trainingProvided: trained,
            customerRating: rating ? Number(rating) : undefined,
            registerWarranties: warranties,
            defaultWarrantyMonths: warranties ? Number(months) || 12 : undefined,
          }),
        );
      case 'cancel':
        return run(() => installations.cancel(inst.id, text.trim()));
    }
  };

  const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const leadTech = techs.find((t) => t.id === lead);

  return (
    <Shell
      title={`${INSTALL_ACTION_LABEL[action]}: ${inst.installationNumber}`}
      subtitle={`${inst.customerName} · ${inst.installationAddress}`}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={INSTALL_ACTION_LABEL[action]}
      busy={busy}
      error={error}
      wide={action === 'complete' || action === 'schedule'}
    >
      {action === 'survey' && (
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Tick what is ready on site. The job can be scheduled once every checked item is ready.</p>
          <div className="grid grid-cols-2 gap-2">
            {SITE_CHECKS.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm border rounded-lg px-3 py-2">
                <input type="checkbox" checked={!!checks[c]} onChange={(e) => setChecks({ ...checks, [c]: e.target.checked })} />
                <span className="capitalize">{c}</span>
              </label>
            ))}
          </div>
          <label className="block text-sm">
            Notes
            <textarea className={input} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        </div>
      )}

      {action === 'schedule' && (
        <div className="space-y-3">
          {!inst.siteReady && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
              {inst.siteSurvey ? 'The site survey found the site not ready.' : 'No site survey yet.'}
              <label className="flex items-center gap-2 mt-2">
                <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
                Schedule anyway (give a reason below)
              </label>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              Date
              <input type="date" className={input} value={date} min={isoDay()} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label className="block text-sm">
              Time slot
              <select className={input} value={slot} onChange={(e) => setSlot(e.target.value)}>
                {TIME_SLOTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Lead technician
              <select className={input} value={lead} onChange={(e) => setLead(e.target.value)} required>
                <option value="">Select…</option>
                {techs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.technicianName} ({humanise(t.availabilityStatus)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Team name
              <input className={input} value={team} onChange={(e) => setTeam(e.target.value)} />
            </label>
          </div>
          {techs.length > 1 && (
            <div className="text-sm">
              Crew
              <div className="flex flex-wrap gap-2 mt-1">
                {techs
                  .filter((t) => t.id !== lead)
                  .map((t) => (
                    <label key={t.id} className="flex items-center gap-1 border rounded px-2 py-1">
                      <input type="checkbox" checked={crew.includes(t.id)} onChange={() => setCrew(toggle(crew, t.id))} />
                      {t.technicianName}
                    </label>
                  ))}
              </div>
            </div>
          )}
          {leadTech && ['off_duty', 'on_leave'].includes(leadTech.availabilityStatus) && (
            <p className="text-sm text-red-600">{leadTech.technicianName} is {humanise(leadTech.availabilityStatus)}.</p>
          )}
          <label className="block text-sm">
            Note {override && <span className="text-red-600">*</span>}
            <input className={input} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        </div>
      )}

      {action === 'start' && <p className="text-sm text-gray-700">Record arrival on site and start the installation now?</p>}

      {action === 'progress' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {INSTALL_STEPS.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm border rounded-lg px-3 py-2">
                <input type="checkbox" checked={steps.includes(s)} onChange={() => setSteps(toggle(steps, s))} />
                <span className="capitalize">{humanise(s)}</span>
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500">{percentOf(steps.length, INSTALL_STEPS.length)}% complete</p>
          <label className="block text-sm">
            Site notes
            <textarea className={input} rows={3} value={siteNotes} onChange={(e) => setSiteNotes(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={issue} onChange={(e) => setIssue(e.target.checked)} /> Open issue on site
          </label>
          {issue && (
            <label className="block text-sm">
              Issue
              <textarea className={input} rows={2} value={issueText} onChange={(e) => setIssueText(e.target.value)} required />
            </label>
          )}
        </div>
      )}

      {action === 'complete' && (
        <div className="space-y-3">
          {!(inst.stepsDone.includes('functional_test') && inst.stepsDone.includes('safety_test')) && (
            <p className="text-sm text-amber-700">Record the functional and safety tests under “Update progress” first.</p>
          )}
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500">
                <th className="py-1">Equipment</th>
                <th>Qty</th>
                <th>Serial number</th>
              </tr>
            </thead>
            <tbody>
              {(inst.equipmentItems ?? []).map((it, idx) => (
                <tr key={idx} className="border-t">
                  <td className="py-1">{it.productName}</td>
                  <td>{it.quantity}</td>
                  <td>
                    <input
                      className={input}
                      value={serials[idx]}
                      onChange={(e) => setSerials(serials.map((s, i) => (i === idx ? e.target.value : s)))}
                      required
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <label className="block text-sm">
            Installation report
            <textarea className={input} rows={4} value={report} onChange={(e) => setReport(e.target.value)} required minLength={5} />
          </label>
          <label className="block text-sm">
            Configuration done
            <input className={input} value={config} onChange={(e) => setConfig(e.target.value)} />
          </label>
        </div>
      )}

      {action === 'handover' && (
        <div className="space-y-3">
          <label className="block text-sm">
            Signed off by (customer representative)
            <input className={input} value={signer} onChange={(e) => setSigner(e.target.value)} required minLength={2} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={trained} onChange={(e) => setTrained(e.target.checked)} /> Operator training given
          </label>
          <label className="block text-sm">
            Customer rating
            <select className={input} value={rating} onChange={(e) => setRating(e.target.value)}>
              <option value="">Not rated</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={warranties} onChange={(e) => setWarranties(e.target.checked)} /> Register warranties for the installed units
          </label>
          {warranties && (
            <label className="block text-sm">
              Warranty months (units without their own term)
              <input type="number" min={1} max={240} className={input} value={months} onChange={(e) => setMonths(e.target.value)} />
            </label>
          )}
        </div>
      )}

      {action === 'cancel' && (
        <label className="block text-sm">
          Reason
          <textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} required minLength={3} />
        </label>
      )}
    </Shell>
  );
}
