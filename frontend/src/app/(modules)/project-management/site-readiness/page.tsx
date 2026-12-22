'use client';

export const dynamic = 'force-dynamic';

import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle, XCircle, AlertTriangle, Package, ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useProjectContext } from '@/context/ProjectContext';
import { projectManagementService, Project, SiteReadiness } from '@/services/ProjectManagementService';

export default function SiteReadinessPage() {
  const { loadProject } = useProjectContext();
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [checks, setChecks] = useState<SiteReadiness[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newItem, setNewItem] = useState('');
  const [loading, setLoading] = useState(true);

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
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load projects.",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadProjectData = async (id: string) => {
    setLoading(true);
    try {
      const [project, record] = await Promise.all([
        projectManagementService.getProject(id),
        projectManagementService.getSiteReadiness(id)
      ]);
      setSelectedProject(project);
      setChecks(record);
      loadProject({
        id: project.id,
        name: project.name,
        projectType: project.projectType || 'Commercial Kitchen',
        customerName: project.clientName,
        status: project.status
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load project details.",
      });
      router.push('/project-management/site-readiness');
    } finally {
      setLoading(false);
    }
  };

  const overall: 'ready' | 'not_ready' | 'waiting' =
    checks.length > 0 && checks.every((c) => c.status === 'ready')
      ? 'ready'
      : checks.some((c) => c.status === 'not_ready')
        ? 'not_ready'
        : 'waiting';
  const lastChecked = checks
    .filter((c) => c.status !== 'waiting')
    .reduce((max, c) => (c.updatedAt > max ? c.updatedAt : max), '');

  const setStatus = async (check: SiteReadiness, status: SiteReadiness['status']) => {
    setBusyId(check.id);
    try {
      const saved = await projectManagementService.updateSiteReadiness(check.id, { status });
      if (saved) setChecks((prev) => prev.map((c) => (c.id === check.id ? { ...c, ...saved } : c)));
    } catch (error) {
      toast({ variant: "destructive", title: "Error", description: error instanceof Error ? error.message : "Failed to update the check." });
    } finally {
      setBusyId(null);
    }
  };

  const addCheck = async () => {
    if (!projectId || newItem.trim().length < 2) return;
    setBusyId('new');
    try {
      const saved = await projectManagementService.addSiteReadinessCheck(projectId, newItem.trim());
      if (saved) setChecks((prev) => [...prev, saved]);
      setNewItem('');
    } catch (error) {
      toast({ variant: "destructive", title: "Error", description: error instanceof Error ? error.message : "Failed to add the check." });
    } finally {
      setBusyId(null);
    }
  };

  if (!projectId) {
    return (
      <div className="w-full py-2 space-y-6">
        <div className="flex items-center gap-2 mb-3 px-3">
          <Button variant="ghost" onClick={() => router.back()} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Select Project for Site Readiness Check</h1>
            <p className="text-sm text-gray-500">Decision Point: Verify site conditions before proceeding to production</p>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            <p className="mt-4 text-gray-500">Loading projects...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 px-3">
            {projects.map((project) => (
              <Card key={project.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start">
                    <Badge variant="outline" className="mb-2">{project.projectCode}</Badge>
                    <Badge className={project.status === 'In Progress' ? 'bg-blue-100 text-blue-700' : ''}>
                      {project.status}
                    </Badge>
                  </div>
                  <CardTitle className="text-xl line-clamp-1">{project.name}</CardTitle>
                  <CardDescription>{project.clientName}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm text-gray-600">
                    <div className="flex justify-between">
                      <span>Type:</span>
                      <span className="font-medium">{project.projectType}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Location:</span>
                      <span className="font-medium">{project.location}</span>
                    </div>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full"
                    onClick={() => router.push(`/project-management/site-readiness?projectId=${project.id}`)}
                  >
                    Check Readiness
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full py-2 space-y-4">
      <div className="flex items-center justify-between mb-3 px-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => router.push('/project-management/site-readiness')} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Site Readiness Check</h1>
            <p className="text-sm text-gray-500">{selectedProject?.name} • Decision Point</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => router.push('/project-management/site-readiness')}>
          Change Project
        </Button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="mt-4 text-gray-500">Loading details...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 px-3">
          <div className="lg:col-span-3 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Readiness Checks</CardTitle>
                <CardDescription>Each check is marked by the site team; installation can start only when all are ready.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {checks.map((check) => (
                    <li key={check.id} className="flex items-center justify-between gap-3 py-2">
                      <div>
                        <p className="font-medium text-gray-900">{check.item}</p>
                        <p className="text-xs text-gray-500">
                          {check.status === 'ready' && check.verifiedBy ? `Ready, verified by ${check.verifiedBy}` : check.status === 'not_ready' ? 'Not ready' : 'Waiting'}
                          {check.notes ? ` · ${check.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant={check.status === 'ready' ? 'default' : 'outline'}
                          className={check.status === 'ready' ? 'bg-green-600 hover:bg-green-700' : ''}
                          disabled={busyId === check.id || check.status === 'ready'}
                          onClick={() => setStatus(check, 'ready')}
                        >
                          <CheckCircle className="w-4 h-4 mr-1" /> Ready
                        </Button>
                        <Button
                          size="sm"
                          variant={check.status === 'not_ready' ? 'destructive' : 'outline'}
                          disabled={busyId === check.id || check.status === 'not_ready'}
                          onClick={() => setStatus(check, 'not_ready')}
                        >
                          <XCircle className="w-4 h-4 mr-1" /> Not Ready
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2 mt-3">
                  <input
                    value={newItem}
                    onChange={(e) => setNewItem(e.target.value)}
                    placeholder="Add a check (e.g. Ceiling work complete)"
                    maxLength={200}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                  <Button size="sm" variant="outline" disabled={busyId === 'new' || newItem.trim().length < 2} onClick={addCheck}>
                    Add Check
                  </Button>
                </div>
              </CardContent>
              <CardFooter className="flex flex-col items-stretch gap-2">
                {overall === 'not_ready' && (
                  <div className="p-3 bg-yellow-50 border border-yellow-100 rounded-lg flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-yellow-600 mt-0.5" />
                    <p className="text-xs text-yellow-800 leading-relaxed">
                      The site is not ready. Hold dispatch and keep materials in storage until the open checks are ready.
                    </p>
                  </div>
                )}
                <Button
                  className="w-full bg-green-600 hover:bg-green-700"
                  disabled={overall !== 'ready'}
                  onClick={() => router.push('/project-management/production')}
                >
                  {overall === 'ready' ? 'Site Ready: Proceed to Production' : 'Proceed when every check is ready'}
                </Button>
              </CardFooter>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-blue-600" />
                  Status Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3 rounded-lg border bg-gray-50 flex flex-col items-center justify-center text-center">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Current State</p>
                  {overall === 'waiting' ? (
                    <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">Pending Check</Badge>
                  ) : overall === 'ready' ? (
                    <Badge className="bg-green-100 text-green-700 border-green-200">Ready</Badge>
                  ) : (
                    <Badge variant="destructive" className="bg-red-100 text-red-700 border-red-200">Not Ready</Badge>
                  )}
                </div>

                <div className="text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Last Checked:</span>
                    <span className="font-medium">{lastChecked ? dateText(lastChecked, 'en-IN') : 'Never'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Project Code:</span>
                    <span className="font-medium">{selectedProject?.projectCode}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="p-4 bg-blue-100 rounded-lg border border-blue-200">
              <h4 className="text-sm font-bold text-blue-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-4 h-4" />
                Important
              </h4>
              <p className="text-xs text-blue-800 leading-relaxed">
                The installer team can confirm attendance on site only after every check is marked ready.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
