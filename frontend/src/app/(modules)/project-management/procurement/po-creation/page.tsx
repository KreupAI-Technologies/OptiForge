'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Send, Download, Plus, FileText } from 'lucide-react';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { useAuth } from '@/context/AuthContext';
import { apiErrorMessage, pmRequisitions, requisitionCandidates } from '@/services/pm-execution.service';

interface POItem {
  id: string;
  itemId: string;
  itemCode: string;
  description: string;
  qty: number;
  unit: string;
  rate: number;
  amount: number;
}

export default function POCreationPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [vendor, setVendor] = useState('Merino Industries Ltd.');
  const [items, setItems] = useState<POItem[]>([]);
  const [expectedDelivery, setExpectedDelivery] = useState('');
  const [shipTo, setShipTo] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('Net 30');
  const [vendorNotes, setVendorNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { user } = useAuth();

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
      const project = await projectManagementService.getProject(id);
      setSelectedProject(project);
      const candidates = await requisitionCandidates(id).catch(() => []);
      setItems(candidates.map((c) => ({
        id: c.key, itemId: c.itemId, itemCode: c.itemCode, description: c.itemName,
        qty: c.quantity, unit: c.uom, rate: 0, amount: 0,
      })));
    } catch (error) {
      toast({ variant: "destructive", title: "Error", description: "Failed to load project data." });
      router.push('/project-management/procurement/po-creation');
    } finally {
      setLoading(false);
    }
  };

  const totalAmount = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const tax = totalAmount * 0.18;
  const grandTotal = totalAmount + tax;

  const updateItem = (id: string, patch: Partial<POItem>) => {
    setItems((prev) => prev.map((it) => {
      if (it.id !== id) return it;
      const next = { ...it, ...patch };
      next.amount = Math.round((Number(next.qty) || 0) * (Number(next.rate) || 0) * 100) / 100;
      return next;
    }));
  };

  const handleAddItem = () => {
    const key = `new-${Date.now()}`;
    setItems((prev) => [...prev, { id: key, itemId: key, itemCode: '', description: '', qty: 1, unit: 'NOS', rate: 0, amount: 0 }]);
  };

  const handleDownloadDraft = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Project', selectedProject?.name ?? projectId ?? ''],
      ['Vendor', vendor],
      ['Expected delivery', expectedDelivery],
      [],
      ['Item code', 'Description', 'Qty', 'Unit', 'Rate', 'Amount'],
      ...items.map((i) => [i.itemCode, i.description, i.qty, i.unit, i.rate, i.amount]),
      [],
      ['Subtotal', '', '', '', '', totalAmount],
      ['GST 18%', '', '', '', '', tax],
      ['Total', '', '', '', '', grandTotal],
    ];
    const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `po-draft-${projectId ?? 'project'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // A PO is issued from an approved requisition in the Procurement module, so
  // this raises that requisition (with the chosen vendor and rates) and submits it.
  const handleCreatePO = async () => {
    if (!projectId || !user) return;
    const lines = items.filter((i) => (i.description ?? '').trim() && Number(i.qty) > 0);
    if (!lines.length) {
      toast({ variant: 'destructive', title: 'No items', description: 'Add at least one line with a quantity.' });
      return;
    }
    setSubmitting(true);
    try {
      const requiredBy = expectedDelivery || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      const pr = await pmRequisitions.create({
        projectId,
        requesterId: user.id,
        requesterName: user.fullName || user.username,
        requiredByDate: requiredBy,
        priority: 'Medium',
        purpose: `Purchase for ${selectedProject?.name ?? projectId} - preferred vendor ${vendor}`,
        notes: [
          `Payment terms: ${paymentTerms}`,
          shipTo.trim() && `Deliver to: ${shipTo.trim()}`,
          vendorNotes.trim() && `Notes to vendor: ${vendorNotes.trim()}`,
        ].filter(Boolean).join('\n'),
        lines: lines.map((l) => ({
          itemId: l.itemId,
          itemCode: l.itemCode || l.description.slice(0, 20),
          itemName: l.description,
          uom: l.unit,
          quantity: Number(l.qty),
          unitPrice: Number(l.rate) || 0,
        })),
      });
      await pmRequisitions.submit(pr.id);
      toast({ title: 'Sent to Procurement', description: `Requisition ${pr.prNumber} submitted for approval and PO conversion.` });
      router.push(`/project-management/${projectId}/procurement`);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Could not raise the requisition', description: apiErrorMessage(e) });
    } finally {
      setSubmitting(false);
    }
  };

  // View 1: Project Selection
  if (!projectId) {
    return (
      <div className="w-full py-2 space-y-6 px-3">
        <div className="flex items-center gap-2 mb-3">
          <Button variant="ghost" onClick={() => router.back()} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Select Project for PO Creation</h1>
            <p className="text-sm text-gray-500 font-medium">Step 4.5: Generate PO from approved requisition</p>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            <p className="mt-4 text-gray-500 font-medium">Loading projects...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project) => (
              <Card key={project.id} className="hover:shadow-md transition-shadow group border-none shadow-sm ring-1 ring-gray-200 overflow-hidden">
                <CardHeader className="pb-3 bg-gray-50/50 border-b">
                  <div className="flex justify-between items-start">
                    <Badge variant="outline" className="mb-2 font-bold tracking-tighter bg-white">{project.projectCode}</Badge>
                    <Badge className={project.status === 'In Progress' ? 'bg-blue-100 text-blue-700' : ''}>{project.status}</Badge>
                  </div>
                  <CardTitle className="text-xl line-clamp-1 font-bold">{project.name}</CardTitle>
                  <CardDescription className="font-medium">{project.clientName}</CardDescription>
                </CardHeader>
                <CardContent className="pt-4">
                  <div className="space-y-2 text-sm text-gray-600">
                    <div className="flex justify-between">
                      <span className="text-gray-400 uppercase text-[10px] tracking-widest pt-0.5">Type</span>
                      <span className="font-medium">{project.projectType}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 uppercase text-[10px] tracking-widest pt-0.5">Location</span>
                      <span className="font-medium truncate ml-2 text-right">{project.location}</span>
                    </div>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold"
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
    <div className="w-full py-2 space-y-4 px-3 font-sans">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => router.push(window.location.pathname)} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Create Purchase Order</h1>
            <p className="text-sm text-gray-500 font-medium">{selectedProject?.name} • Step 4.5</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push(window.location.pathname)}>Change Project</Button>
          <Button variant="outline" size="sm" onClick={handleDownloadDraft}><Download className="w-4 h-4 mr-2" />Draft</Button>
          <Button onClick={handleCreatePO} disabled={submitting} size="sm" className="bg-blue-600 hover:bg-blue-700">
            <Send className="w-4 h-4 mr-2" />{submitting ? 'Sending...' : 'Send to Procurement'}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="mt-4 text-gray-500 font-medium">Loading PO data...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <Card className="border-none shadow-sm ring-1 ring-gray-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold uppercase tracking-widest text-gray-500">PO Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-widest text-gray-500">Vendor</Label>
                    <Select value={vendor} onValueChange={setVendor}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Merino Industries Ltd.">Merino Industries Ltd.</SelectItem>
                        <SelectItem value="Greenlam Industries">Greenlam Industries</SelectItem>
                        <SelectItem value="Hettich India Pvt Ltd">Hettich India Pvt Ltd</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-widest text-gray-500">Reference PR</Label>
                    <Input value="Raised on send" readOnly className="bg-gray-50" />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold uppercase tracking-widest text-gray-500">Expected Delivery</Label>
                    <Input type="date" value={expectedDelivery} onChange={(e) => setExpectedDelivery(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-widest text-gray-500">Shipping Address</Label>
                  <Textarea placeholder="Where the vendor should deliver" value={shipTo} onChange={(e) => setShipTo(e.target.value)} />
                </div>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm ring-1 ring-gray-200 overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between bg-gray-50/50 border-b py-4">
                <div className="flex items-center gap-3">
                  <div className="bg-blue-100 p-2 rounded-lg">
                    <FileText className="w-5 h-5 text-blue-600" />
                  </div>
                  <CardTitle className="text-lg font-bold tracking-tight">Line Items</CardTitle>
                </div>
                <Button size="sm" variant="outline" onClick={handleAddItem}><Plus className="w-4 h-4 mr-2" />Add Item</Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-gray-50/30">
                    <TableRow>
                      <TableHead className="text-[10px] font-bold uppercase tracking-widest">Description</TableHead>
                      <TableHead className="text-[10px] font-bold uppercase tracking-widest">Qty</TableHead>
                      <TableHead className="text-[10px] font-bold uppercase tracking-widest">Unit</TableHead>
                      <TableHead className="text-[10px] font-bold uppercase tracking-widest">Rate</TableHead>
                      <TableHead className="text-right text-[10px] font-bold uppercase tracking-widest pr-6">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id} className="hover:bg-blue-50/20 transition-colors">
                        <TableCell className="font-bold text-gray-900"><Input value={item.description} placeholder="Description" onChange={(e) => updateItem(item.id, { description: e.target.value })} /></TableCell>
                        <TableCell className="font-medium"><Input type="number" min={0} className="w-20" value={item.qty} onChange={(e) => updateItem(item.id, { qty: Number(e.target.value) })} /></TableCell>
                        <TableCell className="font-medium"><Input className="w-20" value={item.unit} onChange={(e) => updateItem(item.id, { unit: e.target.value })} /></TableCell>
                        <TableCell className="font-medium"><Input type="number" min={0} className="w-24" value={item.rate} onChange={(e) => updateItem(item.id, { rate: Number(e.target.value) })} /></TableCell>
                        <TableCell className="text-right font-bold pr-6">₹ {(item.amount ?? 0).toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
              <CardFooter className="flex flex-col items-end space-y-2 border-t pt-4 bg-gray-50/30 pr-6">
                <div className="flex justify-between w-48 text-sm"><span>Subtotal:</span><span className="font-medium">₹ {totalAmount.toLocaleString()}</span></div>
                <div className="flex justify-between w-48 text-sm"><span>GST (18%):</span><span className="font-medium">₹ {tax.toLocaleString()}</span></div>
                <div className="flex justify-between w-48 font-bold text-lg"><span>Total:</span><span>₹ {grandTotal.toLocaleString()}</span></div>
              </CardFooter>
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="border-none shadow-sm ring-1 ring-gray-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold uppercase tracking-widest text-gray-500">Terms & Conditions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-widest text-gray-500">Payment Terms</Label>
                  <Select value={paymentTerms} onValueChange={setPaymentTerms}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Advance">100% Advance</SelectItem>
                      <SelectItem value="Net 30">Net 30 Days</SelectItem>
                      <SelectItem value="Net 60">Net 60 Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-widest text-gray-500">Notes to Vendor</Label>
                  <Textarea placeholder="Special instructions..." value={vendorNotes} onChange={(e) => setVendorNotes(e.target.value)} className="h-32" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
