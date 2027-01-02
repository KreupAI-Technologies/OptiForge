'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle, AlertTriangle, FileText, Package, Layers, Send, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { projectManagementService, Project, type BOMReception } from '@/services/ProjectManagementService';
import { Attachment, AttachmentsService } from '@/services/attachments.service';

export default function BOMValidationPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);

  const [checks, setChecks] = useState({
    drawings: false,
    accessories: false,
    specs: false,
    quantities: false,
  });
  // null = the drawings could not be read.
  const [drawings, setDrawings] = useState<Attachment[] | null>(null);
  const [bom, setBom] = useState<BOMReception | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Submitted = the project's current BOM is verified or released (locked).
  const isSubmitted = !!bom && bom.status !== 'draft';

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
      const [project, boms, files] = await Promise.all([
        projectManagementService.getProject(id),
        projectManagementService.getBOMReceptions(id),
        AttachmentsService.list('production-drawing', id).catch(() => null)
      ]);
      setSelectedProject(project);
      setDrawings(files);
      const current = boms.find((b) => b.isLatest) ?? boms[0] ?? null;
      setBom(current);
      if (current && current.status !== 'draft') {
        setChecks({ drawings: true, accessories: true, specs: true, quantities: true });
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load validation data.",
      });
      router.push('/project-management/technical/validation');
    } finally {
      setLoading(false);
    }
  };

  const handleCheck = (key: keyof typeof checks) => {
    if (isSubmitted) return;
    setChecks(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const checksDone = Object.values(checks).filter(Boolean).length;
  const allChecked = Object.values(checks).every(Boolean);

  const handleSubmit = async () => {
    if (!projectId || !allChecked) {
      toast({
        title: "Validation Incomplete",
        description: "Please confirm all checks before submitting.",
        variant: "destructive",
      });
      return;
    }

    if (!bom) {
      toast({ title: "No BOM", description: "Create the project BOM before validating it.", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      // Verify locks the BOM as the signed-in user; release hands it to procurement.
      await projectManagementService.verifyBom(bom.id);
      await projectManagementService.releaseBom(bom.id);
      setBom({ ...bom, status: 'released' });

      toast({
        title: "BOM Submitted",
        description: `${bom.name} v${bom.version} for ${selectedProject?.name} is verified and released to Procurement.`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to submit validation.",
      });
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
            <h1 className="text-xl font-semibold text-gray-900">Select Project for Validation</h1>
            <p className="text-sm text-gray-500 font-medium font-sans">Step 3.7: Final check before procurement submission</p>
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
              <Card key={project.id} className="group cursor-pointer border-none ring-1 ring-gray-200 overflow-hidden" onClick={() => router.push(`${window.location.pathname}?projectId=${project.id}`)}>
                <CardHeader className="pb-3 bg-gray-50/50 border-b">
                  <div className="flex justify-between items-start">
                    <Badge variant="outline" className="mb-2 font-semibold bg-white">{project.projectCode}</Badge>
                    <Badge className={project.status === 'In Progress' ? 'bg-blue-100 text-blue-700' : ''}>
                      {project.status}
                    </Badge>
                  </div>
                  <CardTitle className="text-xl line-clamp-1 group-hover:text-blue-600 transition-colors font-semibold">{project.name}</CardTitle>
                  <CardDescription className="font-medium">{project.clientName}</CardDescription>
                </CardHeader>
                <CardContent className="pt-3 pb-0">
                  <div className="space-y-2 text-sm text-gray-600">
                    <div className="flex justify-between font-medium">
                      <span className="text-gray-400 text-xs pt-0.5">Type</span>
                      <span>{project.projectType}</span>
                    </div>
                    <div className="flex justify-between font-medium">
                      <span className="text-gray-400 text-xs pt-0.5">Location</span>
                      <span className="truncate ml-2 text-right">{project.location}</span>
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="pt-3">
                  <Button
                    className="w-full"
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

  // View 2: Validation Form
  return (
    <div className="p-3 space-y-2 font-sans">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => router.push(window.location.pathname)} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-4 h-4 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">BOM Validation</h1>
            <p className="text-sm text-gray-500 font-medium">
              {selectedProject?.name} • Final Step
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push(window.location.pathname)}>
            Change Project
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-6">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="mt-3 text-gray-500 font-medium">Loading validation state...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
          <div className="lg:col-span-2 space-y-2">
            <Card className="border-none ring-1 ring-gray-200 overflow-hidden">
              <CardHeader className="bg-gray-50/50 border-b py-5">
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 text-gray-400">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold text-gray-800">Design Package Summary</CardTitle>
                    <CardDescription className="text-gray-500 font-medium">Review all components before final submission</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-3 space-y-2">
                <div className="group flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-gray-50/50 hover:bg-blue-50/30 hover:ring-1 hover:ring-blue-100">
                  <div className="flex items-center gap-3">
                    <div className="flex-shrink-0 text-gray-400">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">Technical Drawings</p>
                      <p className="text-xs text-gray-500 font-medium">{drawings === null ? 'Could not count the drawings' : `${drawings.length} ${drawings.length === 1 ? 'file' : 'files'} uploaded`}</p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="text-blue-700 border-blue-200 hover:bg-white" onClick={() => router.push(`/project-management/technical/drawings?projectId=${projectId}`)}>Review repository</Button>
                </div>

                <div className="group flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-gray-50/50 hover:bg-purple-50/30 hover:ring-1 hover:ring-purple-100">
                  <div className="flex items-center gap-3">
                    <div className="flex-shrink-0 text-gray-400">
                      <Package className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">Accessories BOM</p>
                      <p className="text-xs text-gray-500 font-medium">{bom ? `Version ${bom.version}, ${bom.status}, ${bom.itemsCount} ${bom.itemsCount === 1 ? 'item' : 'items'}` : 'No BOM received yet'}</p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="text-purple-700 border-purple-200 hover:bg-white" onClick={() => router.push(`/project-management/technical/bom/accessories?projectId=${projectId}`)}>View items</Button>
                </div>

                <div className="group flex items-center justify-between p-3 border border-gray-100 rounded-lg bg-gray-50/50 hover:bg-amber-50/30 hover:ring-1 hover:ring-amber-100">
                  <div className="flex items-center gap-3">
                    <div className="flex-shrink-0 text-gray-400">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">Shutter Specifications</p>
                      <p className="text-xs text-gray-500 font-medium">Materials, finishes and hardware of the shutters</p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="text-amber-700 border-amber-200 hover:bg-white" onClick={() => router.push(`/project-management/technical/specs/shutters?projectId=${projectId}`)}>Edit specs</Button>
                </div>
              </CardContent>
            </Card>

            <div className="p-3 rounded-lg border border-blue-100 bg-blue-50/30 flex gap-3 border border-blue-200">
              <div className="flex-shrink-0 text-gray-400">
                <Info className="h-4 w-4" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-semibold text-blue-900 pl-0.5">Submission Protocol</h4>
                <p className="text-xs text-blue-800 leading-relaxed font-medium">
                  Submitting this package triggers the transition from Technical Design to Procurement phase. Ensure all drawings have been triple-checked for production readiness as changes after this stage may impact project timelines and material lead times.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Card className="border-none ring-1 ring-yellow-200 bg-yellow-50/50 overflow-hidden">
              <CardHeader className="bg-yellow-100/50 border-b border-yellow-200 py-5">
                <CardTitle className="text-yellow-900 flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4" />
                  Technical Approval
                </CardTitle>
                <CardDescription className="text-yellow-800/70 font-medium">{bom ? `${bom.name} v${bom.version} (${bom.status}, ${bom.itemsCount} lines)` : "This project has no BOM yet"}</CardDescription>
              </CardHeader>
              <CardContent className="p-3 space-y-2">
                <div className="space-y-2">
                  {[
                    { id: 'drawings', label: 'Drawings are production-ready' },
                    { id: 'accessories', label: 'Accessories list is complete' },
                    { id: 'specs', label: 'Material specs are verified' },
                    { id: 'quantities', label: 'Quantities match BOQ' }
                  ].map((item) => (
                    <div key={item.id} className="flex items-start space-x-3 group cursor-pointer" onClick={() => handleCheck(item.id as keyof typeof checks)}>
                      <Checkbox
                        id={item.id}
                        checked={checks[item.id as keyof typeof checks]}
                        className="mt-1 data-[state=checked]:bg-yellow-600 data-[state=checked]:border-yellow-600"
                        disabled={isSubmitted}
                      />
                      <Label
                        htmlFor={item.id}
                        className={`text-sm font-semibold leading-tight cursor-pointer transition-colors ${checks[item.id as keyof typeof checks] ? 'text-yellow-900' : 'text-yellow-800/60'}`}
                      >
                        {item.label}
                      </Label>
                    </div>
                  ))}
                </div>

                <Button
                  className={`w-full h-12 font-semibold ${isSubmitted ? 'bg-green-600 hover:bg-green-700' : 'bg-yellow-600 hover:bg-yellow-700'}`}
                  onClick={handleSubmit}
                  disabled={isSubmitted || !allChecked || submitting || !bom}
                >
                  {isSubmitted ? (
                    <>
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Procurement Handover
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4 mr-2" />
                      Validate & Submit
                    </>
                  )}
                </Button>

                {isSubmitted && (
                  <p className="text-xs text-center text-green-700 font-semibold animate-pulse">
                    Routing to supply chain team...
                  </p>
                )}
              </CardContent>
            </Card>

            <div className="bg-white p-3 rounded-lg border space-y-2">
              <h4 className="text-xs font-semibold text-gray-400">Workflow Status</h4>
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${isSubmitted ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'}`} />
                <p className="text-sm font-semibold text-gray-700">{isSubmitted ? 'Technical Phase Locked' : 'Pending Verification'}</p>
              </div>
              <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full ${isSubmitted ? 'bg-green-500' : 'bg-yellow-500'}`}
                  style={{ width: `${(checksDone / Object.keys(checks).length) * 100}%` }}
                />
              </div>
              <p className="text-xs text-gray-400 font-medium">{checksDone} of {Object.keys(checks).length} technical checks complete</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
