'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { inspectionService, Inspection, InspectionResult } from '@/services/inspection.service';

interface Props {
  inspection: Inspection | null;
  onClose: () => void;
  onRecorded: (updated: Inspection) => void;
}

const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/**
 * Records an inspection's outcome (POST quality/inspection/:id/record-result):
 * result, accepted / rejected quantities and defect counts. The inspection is
 * then completed and waits on the QC approvals page.
 */
export function RecordInspectionResultDialog({ inspection, onClose, onRecorded }: Props) {
  const { toast } = useToast();
  const [result, setResult] = useState<InspectionResult>(InspectionResult.PASS);
  const [accepted, setAccepted] = useState('0');
  const [rejected, setRejected] = useState('0');
  const [critical, setCritical] = useState('0');
  const [major, setMajor] = useState('0');
  const [minor, setMinor] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!inspection) return;
    setResult(InspectionResult.PASS);
    setAccepted(String(inspection.totalQuantity || 0));
    setRejected('0');
    setCritical('0');
    setMajor('0');
    setMinor('0');
    setNotes('');
  }, [inspection]);

  const lot = inspection?.totalQuantity || 0;
  const over = lot > 0 && num(accepted) + num(rejected) > lot;

  const save = async () => {
    if (!inspection || over) return;
    setSaving(true);
    try {
      const updated = await inspectionService.recordResult(inspection.id, {
        result,
        acceptedQuantity: num(accepted),
        rejectedQuantity: num(rejected),
        criticalDefects: num(critical),
        majorDefects: num(major),
        minorDefects: num(minor),
        notes: notes.trim() || undefined,
      });
      toast({ title: 'Result recorded', description: `${inspection.inspectionNumber} is waiting for QC approval.` });
      onRecorded(updated);
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to record the result',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!inspection} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record Inspection Result</DialogTitle>
          <DialogDescription>
            {inspection?.inspectionNumber}: {inspection?.productName}
            {lot > 0 ? ` (lot of ${lot})` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="ir-result">Result</Label>
            <select
              id="ir-result"
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              value={result}
              onChange={(e) => setResult(e.target.value as InspectionResult)}
            >
              <option value={InspectionResult.PASS}>Pass</option>
              <option value={InspectionResult.CONDITIONAL}>Conditionally accepted</option>
              <option value={InspectionResult.FAIL}>Fail</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ir-accepted">Accepted qty</Label>
              <Input id="ir-accepted" type="number" min={0} value={accepted} onChange={(e) => setAccepted(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ir-rejected">Rejected qty</Label>
              <Input id="ir-rejected" type="number" min={0} value={rejected} onChange={(e) => setRejected(e.target.value)} />
            </div>
          </div>
          {over && <p className="text-xs text-red-600">Accepted plus rejected exceeds the lot quantity.</p>}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ir-critical">Critical defects</Label>
              <Input id="ir-critical" type="number" min={0} value={critical} onChange={(e) => setCritical(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ir-major">Major defects</Label>
              <Input id="ir-major" type="number" min={0} value={major} onChange={(e) => setMajor(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ir-minor">Minor defects</Label>
              <Input id="ir-minor" type="number" min={0} value={minor} onChange={(e) => setMinor(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ir-notes">Notes</Label>
            <Textarea id="ir-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observations, measurements, deviations" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className="bg-blue-600 hover:bg-blue-700" onClick={save} disabled={saving || over}>
            {saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
            Record Result
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
