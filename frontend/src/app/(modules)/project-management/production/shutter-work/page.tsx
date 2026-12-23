'use client';

export const dynamic = 'force-dynamic';

import { DataGrid } from '@/components/data-grid';
import { useState, useEffect } from 'react';
import { printJobCard } from '@/services/pm-execution.service';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  ArrowRight,
  DoorOpen,
  AlertTriangle,
  Printer
} from 'lucide-react';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { ProductionJobService } from '@/services/ProductionJobService';

interface ShutterJob {
  id: string;
  jobCode: string;
  shutterName: string;
  type: 'Glass' | 'Wood' | 'Acrylic';
  dimensions: string;
  quantity: number;
  status: 'Pending' | 'In Progress' | 'Completed';
  fitmentCheck: boolean;
  extra: Record<string, any>;
}

export default function ShutterWorkPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<ShutterJob[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);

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
      const rows = await ProductionJobService.listJobs(id, 'shutter');
      setJobs(rows.map((r) => ({
        id: r.id,
        jobCode: r.jobCode || r.id,
        shutterName: r.partName || '',
        type: (r.extra?.type as ShutterJob['type']) || 'Wood',
        dimensions: r.extra?.dimensions || '',
        quantity: r.quantity ?? 0,
        status: (r.status as ShutterJob['status']) || 'Pending',
        fitmentCheck: !!r.extra?.fitmentCheck,
        extra: r.extra || {},
      })));
    } catch (error) {
      toast({ variant: "destructive", title: "Error", description: "Failed to load project data." });
      router.push('/project-management/production/shutter-work');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id: string, newStatus: ShutterJob['status']) => {
    const prev = jobs;
    const current = jobs.find(job => job.id === id);
    setJobs(jobs.map(job => job.id === id ? { ...job, status: newStatus } : job));
    if (newStatus !== 'Completed' || !projectId) {
      // Persist the Pending→In Progress transition so job status survives reload.
      setSavingId(id);
      try {
        await ProductionJobService.updateStatus(id, { status: newStatus });
        toast({ title: 'Status Updated', description: `Job ${current?.jobCode || id} status changed to ${newStatus}` });
      } catch (error) {
        setJobs(prev);
        toast({ variant: 'destructive', title: 'Could not update status', description: error instanceof Error ? error.message : 'Failed to update job status.' });
      } finally {
        setSavingId(null);
      }
      return;
    }
    setSavingId(id);
    try {
      await ProductionJobService.updateStatus(id, { status: 'Completed' });
      await projectManagementService.logProductionOperation({
        projectId,
        operationType: 'assembly',
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        yieldCount: 1,
      });
      toast({ title: 'Shutter Work Logged', description: `Job ${current?.jobCode || id} completed and logged to production.` });
    } catch (error) {
      setJobs(prev);
      toast({ variant: 'destructive', title: 'Could not log operation', description: error instanceof Error ? error.message : 'Failed to log shutter operation.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleFitmentCheckToggle = async (id: string) => {
    const prev = jobs;
    const current = jobs.find(job => job.id === id);
    if (!current) return;
    const newValue = !current.fitmentCheck;
    const newExtra = { ...current.extra, fitmentCheck: newValue };
    setJobs(jobs.map(job => job.id === id ? { ...job, fitmentCheck: newValue, extra: newExtra } : job));
    try {
      await ProductionJobService.updateStatus(id, { extra: newExtra });
      if (newValue) {
        toast({ title: 'Fitment Verified', description: `Fitment checked for ${current.shutterName}. Ready for trial wall.` });
      }
    } catch (error) {
      setJobs(prev);
      toast({ variant: 'destructive', title: 'Could not update', description: error instanceof Error ? error.message : 'Failed to save fitment check.' });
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
            <h1 className="text-xl font-semibold text-gray-900">Select Project for Shutter Work</h1>
            <p className="text-sm text-gray-500 font-medium">Step 5.6: Manage shutter manufacturing and fitment checks</p>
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
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              5.6 Shutter Work
            </h1>
            <p className="text-sm text-gray-500 font-medium">{selectedProject?.name}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push(window.location.pathname)}>Change Project</Button>
          <Button onClick={() => router.push('/project-management/production/trial-wall')} size="sm">
            Next: Trial Wall <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-6">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="mt-3 text-gray-500 font-medium">Loading shutter jobs...</p>
        </div>
      ) : (
        <>
          <Card className="border-l-4 border-l-blue-500 bg-blue-50 border-none">
            <CardContent className="pt-3 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-blue-600 mt-0.5" />
              <div>
                <h3 className="font-semibold text-blue-700 text-sm">HANDLING INSTRUCTION</h3>
                <p className="text-xs text-blue-600">Handle glass and acrylic shutters with care. Ensure protective film is intact.</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-none ring-1 ring-gray-200 overflow-hidden">
            <CardHeader className="bg-gray-50/50 border-b py-4">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-400">
                  <DoorOpen className="h-4 w-4" />
                </div>
                <CardTitle className="text-base font-semibold">Shutter Job Queue</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <DataGrid>
                <thead className="font-semibold text-gray-500">
                  <tr>
                    <th>Job ID</th>
                    <th>Shutter Name</th>
                    <th>Type</th>
                    <th>Dimensions</th>
                    <th>Qty</th>
                    <th>Fitment Check</th>
                    <th>Status</th>
                    <th className="text-right pr-6">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id} className="border-t">
                      <td className="font-semibold text-gray-900">{job.jobCode}</td>
                      <td className="font-medium">{job.shutterName}</td>
                      <td><Badge variant="outline" className="text-xs font-semibold">{job.type}</Badge></td>
                      <td className="font-medium">{job.dimensions}</td>
                      <td className="font-medium">{job.quantity}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={job.fitmentCheck}
                            onChange={() => handleFitmentCheckToggle(job.id)}
                            className="h-4 w-4 rounded border-gray-300 text-orange-600"
                            id={`qc-${job.id}`}
                          />
                          <label htmlFor={`qc-${job.id}`} className={`text-xs font-semibold ${job.fitmentCheck ? 'text-green-600' : 'text-gray-500'}`}>
                            {job.fitmentCheck ? 'Verified' : 'Pending'}
                          </label>
                        </div>
                      </td>
                      <td>
                        <Badge variant={
                          job.status === 'Completed' ? 'default' :
                            job.status === 'In Progress' ? 'secondary' : 'outline'
                        } className={`text-xs font-semibold ${job.status === 'Completed' ? 'bg-green-100 text-green-800' :
                            job.status === 'In Progress' ? 'bg-blue-100 text-blue-800' : ''
                          }`}>{job.status}</Badge>
                      </td>
                      <td className="text-right pr-6">
                        <div className="flex justify-end gap-2">
                          {job.status !== 'Completed' && (
                            <Button size="sm" variant="outline" className="h-8 text-xs font-semibold" disabled={savingId === job.id}
                              onClick={() => handleStatusChange(job.id, job.status === 'Pending' ? 'In Progress' : 'Completed')}>
                              {savingId === job.id ? 'Saving…' : job.status === 'Pending' ? 'Start' : 'Complete'}
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" title="Print job card" onClick={() => printJobCard(`Shutter Work job card`, job)}>
                            <Printer className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
