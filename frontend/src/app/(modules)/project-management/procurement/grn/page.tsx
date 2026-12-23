'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, PackageCheck, AlertTriangle, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from '@/components/ui/badge';
import { projectManagementService, Project } from '@/services/ProjectManagementService';

interface GRNItem {
  id: string;
  description: string;
  orderedQty: number;
  receivedQty: number;
  unit: string;
  accepted: boolean;
  remarks: string;
}

export default function GRNEntryPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<GRNItem[]>([]);
  const [poRef, setPoRef] = useState('PO-2025-088');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [receivedBy, setReceivedBy] = useState('Store Manager');
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (projectId) {
      loadProjectData(projectId);
    } else {
      loadProjects();
    }
  }, [projectId]);

  const loadProjects = async () => {
    setLoading(true);
    try {
      const data = await projectManagementService.getProjects();
      setProjects(data);
    } catch (error) {
      toast({ variant: "destructive", title: "Error", description: "Failed to load projects." });
    } finally {
      setLoading(false);
    }
  };

  const loadProjectData = async (id: string) => {
    setLoading(true);
    try {
      const [project, grnItems] = await Promise.all([
        projectManagementService.getProject(id),
        projectManagementService.getGrnItems(id).catch(() => []),
      ]);
      setSelectedProject(project);

      // Prefer the project's real BOM line-items from the backend GRN feed.
      const sourced: GRNItem[] = (grnItems ?? []).map((line) => ({
        id: line.id,
        description: line.description,
        orderedQty: line.orderedQty,
        receivedQty: line.receivedQty,
        unit: line.unit,
        accepted: true,
        remarks: '',
      }));

      setItems(sourced);
    } catch (error) {
      toast({ variant: "destructive", title: "Error", description: "Failed to load project data." });
      router.push('/project-management/procurement/grn');
    } finally {
      setLoading(false);
    }
  };

  const handleQtyChange = (id: string, qty: number) => {
    setItems(items.map(item => item.id === id ? { ...item, receivedQty: qty } : item));
  };

  const handleAcceptChange = (id: string, checked: boolean) => {
    setItems(items.map(item => item.id === id ? { ...item, accepted: checked } : item));
  };

  const handleRemarksChange = (id: string, text: string) => {
    setItems(items.map(item => item.id === id ? { ...item, remarks: text } : item));
  };

  const handleSubmit = async () => {
    if (!poRef.trim()) {
      toast({ variant: "destructive", title: "PO reference required", description: "Enter the purchase-order reference before submitting the GRN." });
      return;
    }
    setSubmitting(true);
    try {
      const grn = await projectManagementService.createGoodsReceipt({
        purchaseOrderId: poRef.trim(),
        receivedBy: receivedBy.trim() || 'Store Manager',
        deliveryNoteRef: invoiceNo.trim(),
        receivedDate,
        lines: items.map((i) => ({
          bomDetailId: i.id,
          description: i.description,
          orderedQty: i.orderedQty,
          receivedQty: Number(i.receivedQty) || 0,
          unit: i.unit,
          accepted: i.accepted,
          remarks: i.remarks.trim() || undefined,
        })),
      });
      toast({ title: "GRN Submitted", description: `Goods Receipt Note ${grn?.id ? `#${grn.id}` : ''} created successfully.` });
      router.push('/project-management/procurement/bom-reception');
    } catch (error) {
      toast({ variant: "destructive", title: "Failed to submit GRN", description: error instanceof Error ? error.message : "Could not create the goods receipt note." });
    } finally {
      setSubmitting(false);
    }
  };

  // View 1: Project Selection
  if (!projectId) {
    return (
      <div className="w-full py-2 space-y-2 px-3">
        <div className="flex items-center gap-2 mb-2">
          <Button variant="ghost" onClick={() => router.back()} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-4 h-4 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Select Project for GRN Entry</h1>
            <p className="text-sm text-gray-500 font-medium">Step 4.8: Record received goods and verify quality</p>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-6">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            <p className="mt-3 text-gray-500 font-medium">Loading projects...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {projects.map((project) => (
              <Card key={project.id} className="group border-none ring-1 ring-gray-200 overflow-hidden">
                <CardHeader className="pb-3 bg-gray-50/50 border-b">
                  <div className="flex justify-between items-start">
                    <Badge variant="outline" className="mb-2 font-semibold bg-white">{project.projectCode}</Badge>
                    <Badge className={project.status === 'In Progress' ? 'bg-blue-100 text-blue-700' : ''}>{project.status}</Badge>
                  </div>
                  <CardTitle className="text-xl line-clamp-1 font-semibold">{project.name}</CardTitle>
                  <CardDescription className="font-medium">{project.clientName}</CardDescription>
                </CardHeader>
                <CardContent className="pt-3">
                  <div className="space-y-2 text-sm text-gray-600">
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs pt-0.5">Type</span>
                      <span className="font-medium">{project.projectType}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 text-xs pt-0.5">Location</span>
                      <span className="font-medium truncate ml-2 text-right">{project.location}</span>
                    </div>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                    onClick={() => router.push(`${window.location.pathname}?projectId=${project.id}`)}
                  >
                    Select Project
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  // View 2: Main Content
  return (
    <div className="p-3 space-y-3 font-sans">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => router.push(window.location.pathname)} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-4 h-4 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">GRN Entry & Verification</h1>
            <p className="text-sm text-gray-500 font-medium">{selectedProject?.name} • Step 4.8</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push(window.location.pathname)}>Change Project</Button>
          <Button onClick={handleSubmit} size="sm" disabled={submitting} className="bg-green-600 hover:bg-green-700">
            <Save className="w-4 h-4 mr-2" />{submitting ? 'Submitting…' : 'Submit GRN'}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-6">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="mt-3 text-gray-500 font-medium">Loading GRN data...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2 space-y-3">
            <Card className="border-none ring-1 ring-gray-200 overflow-hidden">
              <CardHeader className="bg-gray-50/50 border-b py-4">
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 text-gray-400">
                    <PackageCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">Received Items</CardTitle>
                    <CardDescription className="text-xs font-medium">Verify quantity and quality against PO</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px]">Accept</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Ordered</TableHead>
                      <TableHead>Received</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Checkbox
                            checked={item.accepted}
                            onChange={(e) => handleAcceptChange(item.id, e.target.checked)}
                          />
                        </TableCell>
                        <TableCell className="font-semibold text-gray-900">{item.description}</TableCell>
                        <TableCell className="font-medium">{item.orderedQty}</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={item.receivedQty}
                            onChange={(e) => handleQtyChange(item.id, parseInt(e.target.value))}
                            className={`w-20 h-8 ${item.receivedQty !== item.orderedQty ? 'border-orange-500 bg-orange-50' : ''}`}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{item.unit}</TableCell>
                        <TableCell>
                          <Input
                            value={item.remarks}
                            onChange={(e) => handleRemarksChange(item.id, e.target.value)}
                            placeholder="Issues?"
                            className="h-8"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-3">
            <Card className="border-none ring-1 ring-gray-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-gray-500">Receipt Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-gray-500">PO Reference</Label>
                  <Input value={poRef} onChange={(e) => setPoRef(e.target.value)} className="font-medium" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-gray-500">Vendor Invoice No.</Label>
                  <Input placeholder="INV-12345" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-gray-500">Received Date</Label>
                  <Input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-gray-500">Received By</Label>
                  <Input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} />
                </div>

                <div className="p-3 bg-yellow-50 rounded-lg border border-yellow-100 mt-3">
                  <h4 className="font-semibold text-yellow-900 mb-2 flex items-center text-sm capitalize">
                    <AlertTriangle className="w-4 h-4 mr-2" />
                    Quality Check
                  </h4>
                  <p className="text-xs text-yellow-700 font-medium leading-relaxed">
                    Ensure all items are inspected for damages before accepting. Rejected items should be marked in remarks.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
