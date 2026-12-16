'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle, Loader2, Shield, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { ncrService, NCR, NCRStatus } from '@/services/ncr.service';
import { QualityRecordDetail, fmtDate } from '@/components/quality/QualityRecordDetail';

type Raw = NCR & { assignedTo?: string; resolution?: string; closedBy?: string; closedDate?: string; rootCause?: string; containmentAction?: string };

export default function NCRDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [ncr, setNcr] = useState<Raw | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'close' | 'reject' | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setNcr((await ncrService.getNCRById(id)) as Raw);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load NCR');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const finish = async () => {
    if (!ncr || !mode) return;
    if (mode === 'reject' && !text.trim()) {
      toast({ title: 'Reason required', description: 'Say why this NCR is rejected.', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const updated =
        mode === 'close'
          ? await ncrService.closeNCR(ncr.id, { closedBy: '', closedByName: '', closureNotes: text.trim() })
          : await ncrService.rejectNCR(ncr.id, text.trim());
      setNcr(updated as Raw);
      setMode(null);
      setText('');
      toast({ title: mode === 'close' ? 'NCR closed' : 'NCR rejected', description: ncr.ncrNumber });
    } catch (e) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Action failed', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const n = ncr;
  const open = n && ![NCRStatus.CLOSED, NCRStatus.REJECTED].includes(n.status);

  return (
    <QualityRecordDetail
      title={n?.title || 'NCR'}
      subtitle={n?.ncrNumber}
      status={n?.status}
      loading={loading}
      error={error}
      actions={
        n &&
        open && (
          <>
            <Button variant="outline" onClick={() => router.push(`/quality/capa/new?ncrId=${n.id}`)}>
              <Shield className="w-4 h-4 mr-1" /> Create CAPA
            </Button>
            <Button className="bg-green-600 hover:bg-green-700" onClick={() => { setMode('close'); setText(''); }}>
              <CheckCircle className="w-4 h-4 mr-1" /> Close
            </Button>
            <Button variant="outline" className="text-red-600 border-red-300" onClick={() => { setMode('reject'); setText(''); }}>
              <XCircle className="w-4 h-4 mr-1" /> Reject
            </Button>
          </>
        )
      }
      fields={
        n
          ? [
              { label: 'Severity', value: <span className="capitalize">{n.severity}</span> },
              { label: 'Source', value: n.sourceReference || n.sourceType },
              { label: 'Reported by', value: n.discoveredByName || '-' },
              { label: 'Reported', value: fmtDate(n.reportedDate) },
              { label: 'Assigned to', value: n.assignedTo || 'Unassigned' },
              { label: 'Closed by', value: n.closedBy || '-' },
              { label: 'Closed', value: fmtDate(n.closedDate) },
            ]
          : []
      }
      sections={[
        { label: 'Description', text: n?.description },
        { label: 'Containment', text: n?.containmentAction },
        { label: 'Root cause', text: n?.rootCause },
        { label: n?.status === NCRStatus.REJECTED ? 'Rejection reason' : 'Resolution', text: n?.resolution },
      ]}
    >
      {mode && (
        <Card>
          <CardContent className="pt-4 space-y-2">
            <p className="text-sm font-medium">{mode === 'close' ? 'Closure notes' : 'Reason for rejection *'}</p>
            <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMode(null)} disabled={busy}>Cancel</Button>
              <Button onClick={finish} disabled={busy}>
                {busy && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                {mode === 'close' ? 'Close NCR' : 'Reject NCR'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </QualityRecordDetail>
  );
}
