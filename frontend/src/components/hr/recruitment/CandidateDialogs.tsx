'use client';

import React, { useState } from 'react';
import {
  CANDIDATE_SOURCES,
  Candidate,
  CandidateDetail,
  EMPLOYMENT_TYPES,
  Interview,
  Recommendation,
  Requisition,
  recruitmentService as api,
} from '@/services/hr-recruitment.service';
import { Field, Shell, errText, input, num } from './ui';
import { currencySign } from '@/lib/currency';

function useSubmit(onDone: () => void, onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone();
      onClose();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, submit };
}

export function CandidateDialog({
  candidate,
  requisitions,
  defaultRequisitionId,
  onClose,
  onSaved,
}: {
  candidate?: Candidate;
  requisitions: Requisition[];
  defaultRequisitionId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const c = candidate;
  const [f, setF] = useState({
    requisitionId: c?.requisitionId ?? defaultRequisitionId ?? requisitions[0]?.id ?? '',
    firstName: c?.firstName ?? '',
    lastName: c?.lastName ?? '',
    email: c?.email ?? '',
    phone: c?.phone ?? '',
    source: c?.source ?? 'Direct',
    referredBy: c?.referredBy ?? '',
    currentCompany: c?.currentCompany ?? '',
    currentDesignation: c?.currentDesignation ?? '',
    experienceYears: c?.experienceYears != null ? String(c.experienceYears) : '',
    currentSalary: c?.currentSalary != null ? String(c.currentSalary) : '',
    expectedSalary: c?.expectedSalary != null ? String(c.expectedSalary) : '',
    noticePeriodDays: c?.noticePeriodDays != null ? String(c.noticePeriodDays) : '',
    location: c?.location ?? '',
    skills: c?.skills ?? '',
    resumeUrl: c?.resumeUrl ?? '',
    rating: c?.rating != null ? String(c.rating) : '',
    notes: c?.notes ?? '',
  });
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  return (
    <Shell
      title={c ? `Edit ${c.firstName} ${c.lastName}` : 'Add candidate'}
      onClose={onClose}
      submitLabel="Save"
      busy={busy}
      error={error}
      wide
      onSubmit={() => {
        if (!f.requisitionId) return setError('Choose an open requisition');
        if (!f.firstName.trim() || !f.lastName.trim() || !f.email.trim()) return setError('Name and email are required');
        const body = {
          requisitionId: f.requisitionId,
          firstName: (f.firstName ?? '').trim(),
          lastName: (f.lastName ?? '').trim(),
          email: (f.email ?? '').trim(),
          phone: f.phone || undefined,
          source: f.source,
          referredBy: f.referredBy || undefined,
          currentCompany: f.currentCompany || undefined,
          currentDesignation: f.currentDesignation || undefined,
          experienceYears: num(f.experienceYears),
          currentSalary: num(f.currentSalary),
          expectedSalary: num(f.expectedSalary),
          noticePeriodDays: num(f.noticePeriodDays),
          location: f.location || undefined,
          skills: f.skills || undefined,
          resumeUrl: f.resumeUrl || undefined,
          notes: f.notes || undefined,
        };
        return submit(() =>
          c
            ? api.updateCandidate(c.id, { ...body, requisitionId: undefined, rating: num(f.rating) })
            : api.addCandidate(body),
        );
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Requisition" wide>
          <select className={input} value={f.requisitionId} onChange={set('requisitionId')} disabled={!!c}>
            {!requisitions.length && <option value="">No open requisitions</option>}
            {requisitions.map((r) => (
              <option key={r.id} value={r.id}>{r.requisitionNumber} — {r.title}</option>
            ))}
          </select>
        </Field>
        <Field label="First name"><input className={input} value={f.firstName} onChange={set('firstName')} /></Field>
        <Field label="Last name"><input className={input} value={f.lastName} onChange={set('lastName')} /></Field>
        <Field label="Email"><input type="email" className={input} value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><input className={input} value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Source">
          <select className={input} value={f.source} onChange={set('source')}>
            {CANDIDATE_SOURCES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Referred by"><input className={input} value={f.referredBy} onChange={set('referredBy')} /></Field>
        <Field label="Current company"><input className={input} value={f.currentCompany} onChange={set('currentCompany')} /></Field>
        <Field label="Current designation"><input className={input} value={f.currentDesignation} onChange={set('currentDesignation')} /></Field>
        <Field label="Experience (years)"><input type="number" min={0} step={0.5} className={input} value={f.experienceYears} onChange={set('experienceYears')} /></Field>
        <Field label="Notice period (days)"><input type="number" min={0} className={input} value={f.noticePeriodDays} onChange={set('noticePeriodDays')} /></Field>
        <Field label={`Current CTC (${currencySign()})`}><input type="number" min={0} className={input} value={f.currentSalary} onChange={set('currentSalary')} /></Field>
        <Field label={`Expected CTC (${currencySign()})`}><input type="number" min={0} className={input} value={f.expectedSalary} onChange={set('expectedSalary')} /></Field>
        <Field label="Location"><input className={input} value={f.location} onChange={set('location')} /></Field>
        {c && (
          <Field label="Rating (1-5)">
            <select className={input} value={f.rating} onChange={set('rating')}>
              <option value="">—</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
            </select>
          </Field>
        )}
        <Field label="Skills (comma separated)" wide><input className={input} value={f.skills} onChange={set('skills')} /></Field>
        <Field label="Resume link" wide><input className={input} value={f.resumeUrl} onChange={set('resumeUrl')} placeholder="https://…" /></Field>
        <Field label="Notes" wide><textarea rows={2} className={input} value={f.notes} onChange={set('notes')} /></Field>
      </div>
    </Shell>
  );
}

export function ScheduleDialog({ c, onClose, onSaved }: { c: Candidate; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ interviewType: 'Technical', scheduledAt: '', durationMinutes: '60', mode: 'In Person', location: '', interviewer: '' });
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={`Schedule interview — ${c.firstName} ${c.lastName}`}
      onClose={onClose}
      submitLabel="Schedule"
      busy={busy}
      error={error}
      onSubmit={() => {
        if (!f.scheduledAt || !f.interviewer.trim()) return setError('Date, time and interviewer are required');
        return submit(() =>
          api.scheduleInterview(c.id, {
            interviewType: f.interviewType,
            scheduledAt: new Date(f.scheduledAt).toISOString(),
            durationMinutes: Number(f.durationMinutes) || 60,
            mode: f.mode,
            location: f.location || undefined,
            interviewer: (f.interviewer ?? '').trim(),
          }),
        );
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Round type">
          <select className={input} value={f.interviewType} onChange={set('interviewType')}>
            {['Screening', 'Technical', 'Managerial', 'HR', 'Practical Test'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Mode">
          <select className={input} value={f.mode} onChange={set('mode')}>
            {['In Person', 'Video', 'Phone'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Date and time"><input type="datetime-local" className={input} value={f.scheduledAt} onChange={set('scheduledAt')} /></Field>
        <Field label="Duration (minutes)"><input type="number" min={15} className={input} value={f.durationMinutes} onChange={set('durationMinutes')} /></Field>
        <Field label="Interviewer"><input className={input} value={f.interviewer} onChange={set('interviewer')} /></Field>
        <Field label="Location / link"><input className={input} value={f.location} onChange={set('location')} /></Field>
      </div>
    </Shell>
  );
}

export function FeedbackDialog({ i, onClose, onSaved }: { i: Interview; onClose: () => void; onSaved: () => void }) {
  const [rating, setRating] = useState('4');
  const [recommendation, setRecommendation] = useState<Recommendation>('Hire');
  const [feedback, setFeedback] = useState('');
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  return (
    <Shell
      title={`Feedback — round ${i.round} (${i.interviewType})`}
      subtitle={i.candidateName}
      onClose={onClose}
      submitLabel="Record feedback"
      busy={busy}
      error={error}
      onSubmit={() => {
        if (!feedback.trim()) return setError('Write the interview feedback');
        return submit(() => api.feedback(i.id, { rating: Number(rating), recommendation, feedback: feedback.trim() }));
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rating">
          <select className={input} value={rating} onChange={(e) => setRating(e.target.value)}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="Recommendation">
          <select className={input} value={recommendation} onChange={(e) => setRecommendation(e.target.value as Recommendation)}>
            {['Strong Hire', 'Hire', 'Hold', 'No Hire'].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Feedback" wide>
          <textarea rows={4} className={input} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        </Field>
      </div>
    </Shell>
  );
}

export function RescheduleDialog({ i, onClose, onSaved }: { i: Interview; onClose: () => void; onSaved: () => void }) {
  const [at, setAt] = useState('');
  const [interviewer, setInterviewer] = useState(i.interviewer);
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  return (
    <Shell
      title={`Reschedule round ${i.round}`}
      subtitle={i.candidateName}
      onClose={onClose}
      submitLabel="Reschedule"
      busy={busy}
      error={error}
      onSubmit={() => {
        if (!at) return setError('Pick the new date and time');
        return submit(() => api.reschedule(i.id, { scheduledAt: new Date(at).toISOString(), interviewer: interviewer.trim() || undefined }));
      }}
    >
      <Field label="New date and time"><input type="datetime-local" className={input} value={at} onChange={(e) => setAt(e.target.value)} /></Field>
      <Field label="Interviewer"><input className={input} value={interviewer} onChange={(e) => setInterviewer(e.target.value)} /></Field>
    </Shell>
  );
}

const plusDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export function OfferDialog({ c, onClose, onSaved }: { c: CandidateDetail | Candidate; onClose: () => void; onSaved: () => void }) {
  const req = (c as CandidateDetail).requisition;
  const [f, setF] = useState({
    positionTitle: req?.title ?? c.requisitionTitle ?? '',
    employmentType: req?.employmentType ?? 'Full Time',
    annualCtc: c.expectedSalary != null ? String(c.expectedSalary) : '',
    joiningBonus: '',
    expiryDate: plusDays(7),
    joiningDate: plusDays(30),
    probationMonths: '6',
    workLocation: req?.location ?? '',
    terms: '',
  });
  const { busy, error, setError, submit } = useSubmit(onSaved, onClose);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={`Offer for ${c.firstName} ${c.lastName}`}
      subtitle="Drafted here; another user releases it to the candidate."
      onClose={onClose}
      submitLabel="Create draft offer"
      busy={busy}
      error={error}
      wide
      onSubmit={() => {
        if (!num(f.annualCtc)) return setError('Enter the annual CTC');
        return submit(() =>
          api.createOffer(c.id, {
            positionTitle: f.positionTitle || undefined,
            employmentType: f.employmentType,
            annualCtc: Number(f.annualCtc),
            joiningBonus: num(f.joiningBonus),
            joiningDate: f.joiningDate,
            expiryDate: f.expiryDate,
            probationMonths: num(f.probationMonths),
            workLocation: f.workLocation || undefined,
            terms: f.terms || undefined,
          }),
        );
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Position"><input className={input} value={f.positionTitle} onChange={set('positionTitle')} /></Field>
        <Field label="Employment type">
          <select className={input} value={f.employmentType} onChange={set('employmentType')}>
            {EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label={`Annual CTC (${currencySign()})`}><input type="number" min={1} className={input} value={f.annualCtc} onChange={set('annualCtc')} /></Field>
        <Field label={`Joining bonus (${currencySign()})`}><input type="number" min={0} className={input} value={f.joiningBonus} onChange={set('joiningBonus')} /></Field>
        <Field label="Offer valid until"><input type="date" className={input} value={f.expiryDate} onChange={set('expiryDate')} /></Field>
        <Field label="Joining date"><input type="date" className={input} value={f.joiningDate} onChange={set('joiningDate')} /></Field>
        <Field label="Probation (months)"><input type="number" min={0} max={24} className={input} value={f.probationMonths} onChange={set('probationMonths')} /></Field>
        <Field label="Work location"><input className={input} value={f.workLocation} onChange={set('workLocation')} /></Field>
        <Field label="Terms" wide><textarea rows={3} className={input} value={f.terms} onChange={set('terms')} /></Field>
      </div>
    </Shell>
  );
}

export function HireDialog({ c, onClose, onSaved }: { c: Candidate; onClose: () => void; onSaved: (msg: string) => void }) {
  const [f, setF] = useState({ employeeCode: '', joiningDate: '', dateOfBirth: '', gender: '', currentAddress: '', reportingManagerName: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={`Hire ${c.firstName} ${c.lastName}`}
      subtitle="Creates the employee record from the accepted offer."
      onClose={onClose}
      submitLabel="Hire"
      busy={busy}
      error={error}
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        try {
          const res = await api.hire(c.id, {
            employeeCode: f.employeeCode || undefined,
            joiningDate: f.joiningDate || undefined,
            dateOfBirth: f.dateOfBirth || undefined,
            gender: f.gender || undefined,
            currentAddress: f.currentAddress || undefined,
            reportingManagerName: f.reportingManagerName || undefined,
          });
          onSaved(`Hired as employee ${res.employeeCode}${res.requisitionStatus === 'Filled' ? '; the requisition is now filled' : ''}.`);
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Employee code (blank = next number)"><input className={input} value={f.employeeCode} onChange={set('employeeCode')} /></Field>
        <Field label="Joining date (blank = as offered)"><input type="date" className={input} value={f.joiningDate} onChange={set('joiningDate')} /></Field>
        <Field label="Date of birth"><input type="date" className={input} value={f.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
        <Field label="Gender">
          <select className={input} value={f.gender} onChange={set('gender')}>
            <option value="">—</option>
            {['Male', 'Female', 'Other'].map((g) => <option key={g}>{g}</option>)}
          </select>
        </Field>
        <Field label="Reporting manager"><input className={input} value={f.reportingManagerName} onChange={set('reportingManagerName')} /></Field>
        <Field label="Address"><input className={input} value={f.currentAddress} onChange={set('currentAddress')} /></Field>
      </div>
    </Shell>
  );
}
