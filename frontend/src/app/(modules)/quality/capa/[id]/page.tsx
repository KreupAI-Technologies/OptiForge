'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { capaService, CAPA, CAPAStatus } from '@/services/capa.service';
import { QualityRecordDetail, fmtDate } from '@/components/quality/QualityRecordDetail';

type Raw = CAPA & {
  actionPlan?: string;
  approvedBy?: string;
  rejectionReason?: string;
  verifiedBy?: string;
  closedBy?: string;
};

/** The next workflow steps offered for each CAPA status. */
const STEPS: Partial<Record<CAPAStatus, { label: string; run: (id: string) => Promise<CAPA>; danger?: boolean }[]>> = {
  [CAPAStatus.DRAFT]: [{ label: 'Submit for Approval', run: (id) => capaService.initiateCAPA(id) }],
  [CAPAStatus.REJECTED]: [{ label: 'Resubmit for Approval', run: (id) => capaService.initiateCAPA(id) }],
  [CAPAStatus.PENDING_APPROVAL]: [{ label: 'Approve', run: (id) => capaService.approveCAPA(id) }],
  [CAPAStatus.APPROVED]: [{ label: 'Start', run: (id) => capaService.startCAPA(id) }],
  [CAPAStatus.IN_PROGRESS]: [{ label: 'Submit for Verification', run: (id) => capaService.submitForVerification(id) }],
  [CAPAStatus.IMPLEMENTATION]: [{ label: 'Submit for Verification', run: (id) => capaService.submitForVerification(id) }],
  [CAPAStatus.VERIFICATION]: [
    { label: 'Verify Effective', run: (id) => capaService.verifyCAPA(id, undefined, true) },
    { label: 'Not Effective', run: (id) => capaService.verifyCAPA(id, undefined, false), danger: true },
  ],
  [CAPAStatus.EFFECTIVENESS_REVIEW]: [
    { label: 'Close CAPA', run: (id) => capaService.closeCAPA(id, { closedBy: '', closedByName: '', closureNotes: '' } as never) },
  ],
};

export default function CAPADetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [capa, setCapa] = useState<Raw | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCapa((await capaService.getCAPAById(id)) as Raw);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load CAPA');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (label: string, fn: () => Promise<CAPA>) => {
    setBusy(true);
    try {
      setCapa((await fn()) as Raw);
      setRejecting(false);
      toast({ title: 'CAPA updated', description: label });
    } catch (e) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Action failed', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const c = capa;
  const steps = c ? STEPS[c.status] ?? [] : [];

  return (
    <QualityRecordDetail
      title={c?.title || 'CAPA'}
      subtitle={c?.capaNumber}
      status={c?.status}
      loading={loading}
      error={error}
      actions={
        c && (
          <>
            {steps.map((s) => (
              <Button
                key={s.label}
                variant={s.danger ? 'outline' : 'default'}
                className={s.danger ? 'text-red-600 border-red-300' : undefined}
                disabled={busy}
                onClick={() => run(s.label, () => s.run(c.id))}
              >
                {s.label}
              </Button>
            ))}
            {c.status === CAPAStatus.PENDING_APPROVAL && (
              <Button variant="outline" className="text-red-600 border-red-300" disabled={busy} onClick={() => { setRejecting(true); setReason(''); }}>
                Reject
              </Button>
            )}
          </>
        )
      }
      fields={
        c
          ? [
              { label: 'Type', value: <span className="capitalize">{c.type}</span> },
              { label: 'Priority', value: <span className="capitalize">{c.priority}</span> },
              { label: 'Owner', value: c.ownerName || 'Unassigned' },
              { label: 'NCR', value: c.ncrNumber || '-' },
              { label: 'Initiated', value: fmtDate(c.initiatedDate) },
              { label: 'Target date', value: fmtDate(c.targetCompletionDate) },
              { label: 'Progress', value: `${c.overallProgress ?? 0}%` },
              { label: 'Approved by', value: c.approvedBy || '-' },
              { label: 'Verified by', value: c.verifiedBy || '-' },
              { label: 'Closed', value: fmtDate(c.actualCompletionDate) },
            ]
          : []
      }
      sections={[
        { label: 'Description', text: c?.description },
        { label: 'Problem statement', text: c?.problemStatement },
        { label: 'Root cause', text: c?.rootCauseAnalysis?.rootCause },
        { label: 'Action plan', text: c?.actionPlan },
        { label: 'Rejection reason', text: c?.status === CAPAStatus.REJECTED ? c?.rejectionReason : undefined },
      ]}
    >
      {rejecting && c && (
        <Card>
          <CardContent className="pt-3 space-y-2">
            <p className="text-sm font-medium">Reason for rejection *</p>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejecting(false)} disabled={busy}>Cancel</Button>
              <Button
                className="bg-red-600 hover:bg-red-700"
                disabled={busy || !reason.trim()}
                onClick={() => run('Rejected', () => capaService.rejectCAPA(c.id, reason.trim()))}
              >
                {busy && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                Reject CAPA
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </QualityRecordDetail>
  );
}
