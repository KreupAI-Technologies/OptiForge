'use client';

/**
 * Raises a legal or executive review on a contract or quote: an item in the
 * CPQ approval inbox linked to that record (payload.recordId / recordType).
 * The requester is the signed-in user (set on the server).
 */
import { useEffect, useState } from 'react';
import { ApprovalCategory, ApprovalItemPriority, cpqApprovalService } from '@/services/cpq/cpq-approval.service';
import { cpqContractService } from '@/services/cpq/cpq-contract.service';
import { cpqQuoteService } from '@/services/cpq/cpq-quote.service';
import { errorText } from '@/services/cpq/http';
import { Field, inputCls, Shell } from './CpqUi';

export interface RaiseReviewConfig {
  category: Extract<ApprovalCategory, 'legal' | 'executive'>;
  buttonLabel: string;
  /** Which records a review can be raised on. */
  recordTypes: ('contract' | 'quote')[];
  /** Review kinds stored in payload.reviewType (e.g. NDA, amendment). */
  reviewTypes: { value: string; label: string }[];
}

interface RecordOption {
  key: string;
  id: string;
  type: 'contract' | 'quote';
  reference: string;
  title: string;
  customerName?: string;
  value?: number;
}

export function RaiseReviewDialog({
  config,
  onClose,
  onRaised,
}: {
  config: RaiseReviewConfig;
  onClose: () => void;
  onRaised: (reference: string) => Promise<unknown>;
}) {
  const [records, setRecords] = useState<RecordOption[]>([]);
  const [recordKey, setRecordKey] = useState('');
  const [reviewType, setReviewType] = useState(config.reviewTypes[0]?.value ?? '');
  const [priority, setPriority] = useState<ApprovalItemPriority>('medium');
  const [reason, setReason] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loads: Promise<RecordOption[]>[] = [];
    if (config.recordTypes.includes('contract'))
      loads.push(
        cpqContractService.findAllContracts().then((cs) =>
          cs.map((c) => ({
            key: `contract:${c.id}`,
            id: c.id,
            type: 'contract' as const,
            reference: c.contractNumber,
            title: c.name,
            customerName: c.customerName,
            value: Number(c.totalValue) || undefined,
          })),
        ),
      );
    if (config.recordTypes.includes('quote'))
      loads.push(
        cpqQuoteService.findAll().then((qs) =>
          qs.map((q) => ({
            key: `quote:${q.id}`,
            id: q.id,
            type: 'quote' as const,
            reference: q.quoteNumber,
            title: (q as { title?: string }).title || q.quoteNumber,
            customerName: q.customerName,
            value: Number(q.totalAmount) || undefined,
          })),
        ),
      );
    Promise.all(loads)
      .then((lists) => setRecords(lists.flat()))
      .catch((err) => setError(errorText(err, 'Could not load records')));
  }, [config.recordTypes]);

  const record = records.find((r) => r.key === recordKey);

  return (
    <Shell
      title={config.buttonLabel}
      subtitle="The request lands in the approval inbox; someone other than you must decide it."
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel="Request review"
      onSubmit={async () => {
        if (!record) return setError('Pick the contract or quote to review');
        if (!reason.trim()) return setError('Say what needs reviewing');
        setBusy(true);
        setError(null);
        try {
          await cpqApprovalService.create({
            category: config.category,
            reference: record.reference,
            title: record.title,
            customerName: record.customerName ?? null,
            value: record.value ?? null,
            priority,
            reason: reason.trim(),
            dueDate: dueDate || null,
            payload: { recordId: record.id, recordType: record.type, reviewType },
          });
          await onRaised(record.reference);
          onClose();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="space-y-3">
        <Field label="Record *">
          <select className={inputCls} value={recordKey} onChange={(e) => setRecordKey(e.target.value)}>
            <option value="">Select…</option>
            {records.map((r) => (
              <option key={r.key} value={r.key}>
                {r.type === 'quote' ? 'Quote' : 'Contract'} {r.reference} — {r.customerName || r.title}
              </option>
            ))}
          </select>
        </Field>
        {(config.reviewTypes ?? []).length > 0 && (
          <Field label="Review type">
            <select className={inputCls} value={reviewType} onChange={(e) => setReviewType(e.target.value)}>
              {(config.reviewTypes ?? []).map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Priority">
          <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as ApprovalItemPriority)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </Field>
        <Field label="Due date">
          <input type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label="What needs reviewing *">
          <textarea rows={4} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Shell>
  );
}
