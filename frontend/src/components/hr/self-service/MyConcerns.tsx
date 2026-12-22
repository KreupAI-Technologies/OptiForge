'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, MessageSquareWarning, ShieldAlert } from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import {
  FileGrievanceInput,
  FilePoshComplaintInput,
  MyConcerns as MyConcernsData,
  MySelfServiceApi,
} from '@/services/employee-self-service.service';

export const GRIEVANCE_CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'workplace', label: 'Workplace or working conditions' },
  { value: 'compensation', label: 'Pay or benefits' },
  { value: 'manager', label: 'My manager' },
  { value: 'discrimination', label: 'Discrimination' },
  { value: 'harassment', label: 'Harassment (not sexual)' },
  { value: 'policy', label: 'A company policy' },
  { value: 'safety', label: 'Health and safety' },
  { value: 'other', label: 'Something else' },
];

const PRIORITIES: Array<FileGrievanceInput['priority']> = ['low', 'medium', 'high', 'critical'];

const errText = (err: unknown, fallback: string) => {
  const m = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(m)) return m.join('; ');
  return typeof m === 'string' ? m : fallback;
};

const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '');
const tone = (s: string) =>
  ['resolved', 'closed'].includes(s) ? 'bg-green-100 text-green-800' : s === 'filed' || s === 'registered' ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800';

const emptyGrievance = (): FileGrievanceInput => ({ category: 'workplace', description: '', priority: 'medium', isAnonymous: false });
const emptyPosh = (): FilePoshComplaintInput => ({ subject: '', description: '', respondentName: '', respondentDepartment: '', incidentDate: '' });

/**
 * Raise a grievance or a POSH complaint and follow your own cases. Both go
 * to HR's confidential registers; you see only the stage and the outcome.
 */
export default function MyConcerns() {
  const { toast } = useToast();
  const [data, setData] = useState<MyConcernsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [grievance, setGrievance] = useState<FileGrievanceInput | null>(null);
  const [posh, setPosh] = useState<FilePoshComplaintInput | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await MySelfServiceApi.concerns());
    } catch (err) {
      setError(errText(err, 'Could not load your cases'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submitGrievance = async () => {
    if (!grievance) return;
    setSaving(true);
    try {
      const g = await MySelfServiceApi.fileGrievance({ ...grievance, description: (grievance.description ?? '').trim() });
      setGrievance(null);
      toast({ title: `Grievance ${g.caseNumber ?? ''} filed`, description: g.targetResolutionDate ? `HR aims to resolve it by ${g.targetResolutionDate}.` : undefined });
      await load();
    } catch (err) {
      toast({ title: 'Could not file the grievance', description: errText(err, 'Try again'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const submitPosh = async () => {
    if (!posh) return;
    setSaving(true);
    try {
      const body: FilePoshComplaintInput = {
        subject: (posh.subject ?? '').trim(),
        description: (posh.description ?? '').trim(),
        respondentName: posh.respondentName?.trim() || undefined,
        respondentDepartment: posh.respondentDepartment?.trim() || undefined,
        incidentDate: posh.incidentDate || undefined,
      };
      const p = await MySelfServiceApi.filePoshComplaint(body);
      setPosh(null);
      toast({ title: `Complaint ${p.complaintCode ?? ''} registered`, description: 'The Internal Committee will contact you.' });
      await load();
    } catch (err) {
      toast({ title: 'Could not register the complaint', description: errText(err, 'Try again'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const input = 'mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Raise a concern</h2>
          <p className="text-sm text-gray-600">Only HR officers handling your case can read it.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setGrievance(emptyGrievance())} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2">
            <MessageSquareWarning className="w-4 h-4" /> File a grievance
          </button>
          <button onClick={() => setPosh(emptyPosh())} className="px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" /> Report sexual harassment
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 flex items-center justify-between text-sm">
          <span>{error}</span>
          <button onClick={load} className="font-medium underline">Try again</button>
        </div>
      )}

      {!data && !error ? (
        <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
      ) : data && (data.grievances ?? []).length + (data.poshComplaints ?? []).length === 0 ? (
        <p className="text-sm text-gray-500">You have not raised any concerns.</p>
      ) : data ? (
        <div className="space-y-2">
          {(data.grievances ?? []).map((g) => (
            <div key={g.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200 flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-gray-900">
                  {g.caseNumber} · {GRIEVANCE_CATEGORIES.find((c) => c.value === g.category)?.label ?? label(g.category)}
                </p>
                <p className="text-sm text-gray-600">
                  Filed {g.filedDate} · {g.priority} priority{g.isAnonymous ? ' · anonymous' : ''}
                  {g.actualResolutionDate ? ` · resolved ${g.actualResolutionDate}` : g.targetResolutionDate ? ` · target ${g.targetResolutionDate}` : ''}
                </p>
                {g.resolutionDetails && <p className="text-sm text-gray-800 mt-1">{g.resolutionDetails}</p>}
              </div>
              <span className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${tone(g.status)}`}>{label(g.status)}</span>
            </div>
          ))}
          {(data.poshComplaints ?? []).map((p) => (
            <div key={p.id} className="bg-rose-50 rounded-lg p-3 border border-rose-200 flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-gray-900">{p.complaintCode} · {p.subject}</p>
                <p className="text-sm text-gray-600">
                  POSH complaint · registered {p.filingDate}
                  {p.inquiryStartDate ? ` · inquiry from ${p.inquiryStartDate}` : ''}
                  {p.inquiryCompletionDate ? ` · inquiry completed ${p.inquiryCompletionDate}` : ''}
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${tone(p.status)}`}>{label(p.status)}</span>
            </div>
          ))}
        </div>
      ) : null}

      <ModalWrapper isOpen={grievance !== null} onClose={() => setGrievance(null)} title="File a grievance" size="md">
        {grievance && (
          <div className="space-y-3">
            <label className="block text-sm font-medium text-gray-700">
              What is it about?
              <select className={input} value={grievance.category} onChange={(e) => setGrievance({ ...grievance, category: e.target.value })}>
                {GRIEVANCE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">
              How urgent is it?
              <select className={input} value={grievance.priority} onChange={(e) => setGrievance({ ...grievance, priority: e.target.value as FileGrievanceInput['priority'] })}>
                {PRIORITIES.map((p) => <option key={p} value={p} className="capitalize">{p}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">
              What happened?
              <textarea className={input} rows={5} value={grievance.description} onChange={(e) => setGrievance({ ...grievance, description: e.target.value })} placeholder="Describe the situation, when it started and what you would like done" />
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={!!grievance.isAnonymous} onChange={(e) => setGrievance({ ...grievance, isAnonymous: e.target.checked })} />
              Show my name only to the HR officers handling it
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setGrievance(null)} className="px-4 py-2 border border-gray-300 rounded-lg">Cancel</button>
              <button onClick={submitGrievance} disabled={saving || (grievance.description ?? '').trim().length < 10} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">
                {saving ? 'Filing…' : 'File grievance'}
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper isOpen={posh !== null} onClose={() => setPosh(null)} title="Report sexual harassment (POSH)" size="md">
        {posh && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Your complaint goes to the Internal Committee. Under the POSH Act it should normally be made within three months of the incident.
            </p>
            <label className="block text-sm font-medium text-gray-700">
              Subject
              <input className={input} value={posh.subject} onChange={(e) => setPosh({ ...posh, subject: e.target.value })} />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              What happened?
              <textarea className={input} rows={5} value={posh.description} onChange={(e) => setPosh({ ...posh, description: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium text-gray-700">
                Person involved (optional)
                <input className={input} value={posh.respondentName ?? ''} onChange={(e) => setPosh({ ...posh, respondentName: e.target.value })} />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Their department (optional)
                <input className={input} value={posh.respondentDepartment ?? ''} onChange={(e) => setPosh({ ...posh, respondentDepartment: e.target.value })} />
              </label>
            </div>
            <label className="block text-sm font-medium text-gray-700">
              Date of the incident (optional)
              <input type="date" className={input} max={new Date().toISOString().slice(0, 10)} value={posh.incidentDate ?? ''} onChange={(e) => setPosh({ ...posh, incidentDate: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPosh(null)} className="px-4 py-2 border border-gray-300 rounded-lg">Cancel</button>
              <button onClick={submitPosh} disabled={saving || (posh.subject ?? '').trim().length < 3 || (posh.description ?? '').trim().length < 10} className="px-4 py-2 bg-rose-600 text-white rounded-lg disabled:opacity-50">
                {saving ? 'Registering…' : 'Register complaint'}
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
