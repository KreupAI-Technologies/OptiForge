'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Calendar, Calculator, Clock, CheckCircle, AlertTriangle, Layers, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from '@/hooks/use-toast';
import { projectManagementService, Project } from '@/services/ProjectManagementService';

export default function DrawingTimelinePage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);

  // Calculator State
  const [complexity, setComplexity] = useState<'Low' | 'Medium' | 'High' | 'Complex'>('Medium');
  const [resources, setResources] = useState('2');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [estimatedDays, setEstimatedDays] = useState(0);
  const [completionDate, setCompletionDate] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);

  useEffect(() => {
    if (projectId) {
      loadProjectData(projectId);
    } else {
      loadProjects();
    }
  }, [projectId]);

  useEffect(() => {
    if (selectedProject) {
      calculateTimeline();
    }
  }, [complexity, resources, startDate, selectedProject]);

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
      const [project, tData] = await Promise.all([
        projectManagementService.getProject(id),
        projectManagementService.getDrawingTimeline(id)
      ]);
      setSelectedProject(project);

      if (tData) {
        setComplexity(tData.complexity);
        setResources(tData.resources.toString());
        setStartDate(tData.startDate);
        setEstimatedDays(tData.estimatedDays);
        setCompletionDate(tData.completionDate);
        setIsConfirmed(true);
      } else {
        setIsConfirmed(false);
        // Default values already set
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load project details.",
      });
      router.push('/project-management/technical/timeline');
    } finally {
      setLoading(false);
    }
  };

  const calculateTimeline = () => {
    let baseDays = 5; // Medium complexity default
    if (complexity === 'Low') baseDays = 3;
    if (complexity === 'High') baseDays = 10;
    if (complexity === 'Complex') baseDays = 18;

    const resCount = parseInt(resources || '1');
    const resourceFactor = 2 / (resCount > 0 ? resCount : 1); // Base 2 designers
    const totalDays = Math.max(1, Math.ceil(baseDays * resourceFactor));

    setEstimatedDays(totalDays);

    // Same rule as the server: working days (Mon-Fri) counted in UTC days.
    const [y, m, d] = startDate.split('-').map(Number);
    const end = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
    let daysAdded = 0;
    while (daysAdded < totalDays) {
      end.setUTCDate(end.getUTCDate() + 1);
      if (end.getUTCDay() !== 0 && end.getUTCDay() !== 6) {
        daysAdded++;
      }
    }

    setCompletionDate(end.toISOString().split('T')[0]);
  };

  const handleConfirm = async () => {
    try {
      // The server computes the dates (working days) and schedules the
      // "Production drawings" task on the project.
      const saved = await projectManagementService.confirmDrawingTimeline(projectId!, {
        complexity,
        resources: parseInt(resources) || 1,
        startDate,
      });
      if (saved) {
        setEstimatedDays(saved.estimatedDays);
        setCompletionDate(saved.completionDate);
      }
      setIsConfirmed(true);

      toast({
        title: "Timeline Confirmed",
        description: `Drawing schedule for ${selectedProject?.name} set to end on ${saved?.completionDate ?? completionDate}; the task is on the project schedule.`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save timeline confirmation.",
      });
    }
  };

  if (!projectId) {
    return (
      <div className="w-full py-2 space-y-2 px-3">
        <div className="flex items-center gap-2 mb-2">
          <Button variant="ghost" onClick={() => router.back()} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-4 h-4 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Select Project for Timeline</h1>
            <p className="text-sm text-gray-500">Step 3.3: Set technical drawing deadline</p>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            <p className="mt-3 text-gray-500">Loading projects...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {projects.map((project) => (
              <Card key={project.id}>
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
                      <span>Address:</span>
                      <span className="font-medium truncate ml-2">{project.location}</span>
                    </div>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                    onClick={() => router.push(`/project-management/technical/timeline?projectId=${project.id}`)}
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

  return (
    <div className="p-3 space-y-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => router.push('/project-management/technical/timeline')} className="p-0 hover:bg-transparent">
            <ArrowLeft className="w-4 h-4 text-gray-600" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Drawing Timeline Estimation</h1>
            <p className="text-sm text-gray-500">{selectedProject?.name} • Step 3.3</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => router.push('/project-management/technical/timeline')}>
          Change Project
        </Button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
          <p className="mt-3 text-gray-500">Loading calculator...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2 space-y-3">
            <Card>
              <CardHeader className="bg-gray-50/50 border-b">
                <CardTitle className="text-base flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  Project Complexity & Resources
                </CardTitle>
                <CardDescription>Adjust variables to generate a realistic technical schedule</CardDescription>
              </CardHeader>
              <CardContent className="pt-3 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-gray-500">Design Complexity</Label>
                    <Select value={complexity} onValueChange={(v: any) => setComplexity(v)} disabled={isConfirmed}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select complexity" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Low">Low - Standard Modular Layout</SelectItem>
                        <SelectItem value="Medium">Medium - Semi-Custom Units</SelectItem>
                        <SelectItem value="High">High - Bespoke Luxury Joinery</SelectItem>
                        <SelectItem value="Complex">Complex - Full Architectural Woodwork</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-gray-500">Assigned Drafters</Label>
                    <div className="relative">
                      <Users className="absolute left-3 top-3 h-4 w-4 text-gray-600" />
                      <Input
                        type="number"
                        min="1"
                        max="10"
                        className="pl-9 h-11"
                        value={resources}
                        disabled={isConfirmed}
                        onChange={(e) => setResources(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-gray-500">Timeline Start Date</Label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-3 h-4 w-4 text-gray-600" />
                      <Input
                        type="date"
                        className="pl-9 h-11"
                        value={startDate}
                        disabled={isConfirmed}
                        onChange={(e) => setStartDate(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-amber-50 rounded-lg p-3 border border-amber-100 flex gap-3">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-amber-900">Important Consideration</h4>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      This calculation assumes 8-hour working days and excludes weekends. It does not account for public holidays or delayed client approvals on concepts.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-2">
            <Card className="border-none bg-white text-gray-900">
              <CardHeader className="pb-2">
                <CardTitle className="text-gray-900 flex items-center gap-2 text-base">
                  <Calculator className="w-4 h-4 text-blue-700" />
                  Estimation Result
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-3">
                <div className="space-y-1 text-center py-2 bg-gray-50 rounded-lg border border-gray-200">
                  <p className="text-xs text-slate-400 font-semibold">Planned Duration</p>
                  <p className="text-xl font-semibold text-gray-900">{estimatedDays} <span className="text-base font-normal text-slate-400 italic">Days</span></p>
                </div>

                <div className="space-y-2 px-2">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                    <div className="flex items-center gap-2 text-slate-300">
                      <Calendar className="w-4 h-4" />
                      <span className="text-sm italic">Start:</span>
                    </div>
                    <span className="font-mono text-blue-700">{startDate}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-300">
                      <Clock className="w-4 h-4" />
                      <span className="text-sm italic font-semibold text-blue-700">Target End:</span>
                    </div>
                    <span className="text-xl font-semibold text-green-700 underline decoration-green-500/30 underline-offset-4">{completionDate}</span>
                  </div>
                </div>

                <Button
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-6 group"
                  onClick={handleConfirm}
                  disabled={isConfirmed}
                >
                  {isConfirmed ? (
                    <>
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Timeline Approved
                    </>
                  ) : (
                    <>
                      Confirm & Commit Schedule
                      <ArrowLeft className="w-4 h-4 ml-2 rotate-180" />
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {isConfirmed && (
              <div className="p-3 rounded-lg border border-green-100 bg-green-50 flex flex-col items-center text-center space-y-2">
                <div className="flex-shrink-0 text-gray-600">
                  <CheckCircle className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-green-900">Status: Scheduled</h4>
                  <p className="text-xs text-green-700">The technical team has been notified of this deadline.</p>
                </div>
                <Button variant="link" className="text-xs text-blue-600 h-6 p-0" onClick={() => router.push('/project-management/technical/drawings')}>
                  Go to Drawing Management
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
