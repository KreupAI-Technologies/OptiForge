'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CreditCard, DollarSign, Calendar, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from '@/components/ui/badge';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { projectFinancialsApi, type VendorPayables, type VendorPayableRow } from '@/services/api/projectFinancials';

const STATUS_VARIANT: Record<VendorPayableRow['status'], 'default' | 'destructive' | 'outline' | 'secondary'> = {
  Paid: 'default',
  Overdue: 'destructive',
  Due: 'outline',
  'Partly paid': 'outline',
  'Awaiting approval': 'secondary',
  'Not invoiced': 'secondary',
};

const inr = (n: number) => `₹ ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function PaymentProcessingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [payables, setPayables] = useState<VendorPayables | null>(null);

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
      setPayables(await projectFinancialsApi.getVendorPayables(id));
    } catch (error) {
      toast({ variant: "destructive", title: "Error", description: "Failed to load project data." });
      router.push('/project-management/procurement/payments');
    } finally {
      setLoading(false);
    }
  };

  // NEEDS BACKEND: no vendor-payment endpoint exists in the project procurement
  // module, so this marks the payment paid optimistically in the UI only.
  /** Payments are recorded in Finance, against the supplier invoice. */
  const payInFinance = (row: VendorPayableRow) => {
    const open = row.invoices.find((i) => i.amount - i.paid > 0.005 && !['Submitted', 'Under Verification', 'Matched', 'Mismatch'].includes(i.status));
    const q = new URLSearchParams({ type: 'made', vendorName: row.vendorName });
    if (row.vendorId) q.set('vendorId', row.vendorId);
    if (open) q.set('invoiceId', open.id);
    router.push(`/finance/payments/add?${q.toString()}`);
  };

  const totals = payables?.totals;
  const rows = payables?.rows ?? [];

  // View 1: Project Selection
  if (!projectId) {
    return (
      <div className="w-full py-2 space-y-6 px-3">
        <div className="flex items-center gap-2 mb-3">
          <Button variant="ghost" onClick={() => router.back()} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Select Project for Payments</h1>
            <p className="text-sm text-gray-500 font-medium">Step 4.7: Manage vendor payments and track financial milestones</p>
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
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Payment Processing</h1>
            <p className="text-sm text-gray-500 font-medium">{selectedProject?.name} • Step 4.7</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => router.push(window.location.pathname)}>Change Project</Button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="mt-4 text-gray-500 font-medium">Loading payment data...</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-3">
            {[
              { title: 'Committed (POs)', value: totals?.committed ?? 0, note: `${rows.length} purchase orders`, icon: <CreditCard className="h-4 w-4 text-blue-500" /> },
              { title: 'Invoiced', value: totals?.invoiced ?? 0, note: 'Supplier invoices, net of TDS', icon: <Calendar className="h-4 w-4 text-orange-500" /> },
              { title: 'Paid', value: totals?.paid ?? 0, note: 'Settled in Finance', icon: <CheckCircle className="h-4 w-4 text-green-500" /> },
              { title: 'Outstanding', value: totals?.outstanding ?? 0, note: `${inr(totals?.overdue ?? 0)} overdue`, icon: <DollarSign className="h-4 w-4 text-red-500" /> },
            ].map((c) => (
              <Card key={c.title} className="border-none shadow-sm ring-1 ring-gray-200">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-gray-500">{c.title}</CardTitle>
                  {c.icon}
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{inr(c.value)}</div>
                  <p className="text-[10px] text-muted-foreground font-medium">{c.note}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-none shadow-sm ring-1 ring-gray-200 overflow-hidden">
            <CardHeader className="bg-gray-50/50 border-b py-4">
              <div className="flex items-center gap-3">
                <div className="bg-blue-100 p-2 rounded-lg">
                  <CreditCard className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold tracking-tight">Supplier Payables</CardTitle>
                  <CardDescription className="text-xs font-medium">The project&apos;s purchase orders, their supplier invoices and payments recorded in Finance</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-gray-50/30">
                  <TableRow>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest">PO</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest">Supplier</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest">Invoices</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-right">PO value</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-right">Invoiced</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-right">Paid</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest">Next due</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest">Status</TableHead>
                    <TableHead className="text-right text-[10px] font-bold uppercase tracking-widest pr-6">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-sm text-gray-500 py-8">
                        No purchase orders are raised for this project yet.
                      </TableCell>
                    </TableRow>
                  )}
                  {rows.map((row) => (
                    <TableRow key={row.poId} className="hover:bg-blue-50/20 transition-colors">
                      <TableCell className="font-bold text-gray-900">{row.poNumber}</TableCell>
                      <TableCell className="font-medium">{row.vendorName || '—'}</TableCell>
                      <TableCell className="text-xs">
                        {row.invoices.length === 0 ? '—' : row.invoices.map((i) => i.vendorNumber || i.number).join(', ')}
                      </TableCell>
                      <TableCell className="text-right">{inr(row.poAmount)}</TableCell>
                      <TableCell className="text-right">{inr(row.invoiced)}</TableCell>
                      <TableCell className="text-right">{inr(row.paid)}</TableCell>
                      <TableCell className="font-medium">{row.nextDue ?? '—'}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[row.status]} className="text-[10px] font-bold">{row.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        {['Due', 'Overdue', 'Partly paid'].includes(row.status) && (
                          <Button size="sm" className="h-8 text-xs font-bold bg-blue-600 hover:bg-blue-700" onClick={() => payInFinance(row)}>
                            <CreditCard className="w-3 h-3 mr-1" />Record payment
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
