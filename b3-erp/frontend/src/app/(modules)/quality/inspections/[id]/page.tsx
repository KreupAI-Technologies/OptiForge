'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle, ClipboardCheck, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { inspectionService, Inspection, InspectionStatus } from '@/services/inspection.service';
import { QualityRecordDetail, fmtDate } from '@/components/quality/QualityRecordDetail';
import { RecordInspectionResultDialog } from '@/components/quality/RecordInspectionResultDialog';

type Raw = Inspection & { rejectionReason?: string; approvedBy?: string; approvedAt?: string };

export default function InspectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [inspection, setInspection] = useState<Raw | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setInspection((await inspectionService.getInspectionById(id)) as Raw);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load inspection');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (approve: boolean) => {
    if (!inspection) return;
    setBusy(true);
    try {
      const updated = approve
        ? await inspectionService.approveInspection(inspection.id)
        : await inspectionService.rejectInspection(inspection.id, undefined, 'Rejected at QC review');
      setInspection(updated as Raw);
      toast({ title: approve ? 'Inspection approved' : 'Inspection rejected', description: inspection.inspectionNumber });
    } catch (e) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Action failed', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const open = inspection && [InspectionStatus.DRAFT, InspectionStatus.SCHEDULED, InspectionStatus.IN_PROGRESS].includes(inspection.status);
  const i = inspection;

  return (
    <>
      <QualityRecordDetail
        title={i?.productName || 'Inspection'}
        subtitle={i?.inspectionNumber}
        status={i?.status === InspectionStatus.PENDING_REVIEW ? 'awaiting approval' : i?.status}
        loading={loading}
        error={error}
        actions={
          i && (
            <>
              {open && (
                <Button onClick={() => setRecording(true)}>
                  <ClipboardCheck className="w-4 h-4 mr-1" /> Record Result
                </Button>
              )}
              {i.status === InspectionStatus.PENDING_REVIEW && (
                <>
                  <Button className="bg-green-600 hover:bg-green-700" disabled={busy} onClick={() => decide(true)}>
                    <CheckCircle className="w-4 h-4 mr-1" /> Approve
                  </Button>
                  <Button variant="outline" className="text-red-600 border-red-300" disabled={busy} onClick={() => decide(false)}>
                    <XCircle className="w-4 h-4 mr-1" /> Reject
                  </Button>
                </>
              )}
              {(i.overallResult === 'fail' || i.status === InspectionStatus.REJECTED) && (
                <Button variant="outline" className="text-red-600 border-red-300" onClick={() => router.push(`/quality/ncr/new?inspectionId=${i.id}`)}>
                  <AlertTriangle className="w-4 h-4 mr-1" /> Create NCR
                </Button>
              )}
            </>
          )
        }
        fields={
          i
            ? [
                { label: 'Type', value: String(i.type).replace(/_/g, ' ') },
                { label: 'Result', value: i.overallResult },
                { label: 'Item code', value: i.productCode || '-' },
                { label: 'Work order', value: i.workOrderId || '-' },
                { label: 'Lot quantity', value: i.totalQuantity },
                { label: 'Sample size', value: i.sampledQuantity },
                { label: 'Accepted', value: i.passedQuantity },
                { label: 'Rejected', value: i.failedQuantity },
                { label: 'Defects (C / M / m)', value: `${i.defectSummary.critical} / ${i.defectSummary.major} / ${i.defectSummary.minor}` },
                { label: 'Scheduled', value: fmtDate(i.scheduledDate) },
                { label: 'Completed', value: fmtDate(i.completedAt) },
                { label: 'Inspector', value: i.inspectorName || '-' },
                { label: 'Location', value: i.location || '-' },
                { label: 'Approved by', value: i.approvedBy || '-' },
              ]
            : []
        }
        sections={[
          { label: 'Notes', text: i?.notes },
          { label: 'Rejection reason', text: i?.status === InspectionStatus.REJECTED ? i?.rejectionReason : undefined },
        ]}
      />
      <RecordInspectionResultDialog
        inspection={recording ? inspection : null}
        onClose={() => setRecording(false)}
        onRecorded={(updated) => {
          setRecording(false);
          setInspection(updated as Raw);
        }}
      />
    </>
  );
}
