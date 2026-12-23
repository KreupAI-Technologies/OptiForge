"use client";

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { useEffect, useMemo, useState } from "react";
import { projectManagementService, type ResourceWorkload } from "@/services/ProjectManagementService";
import {
  Users,
  Search,
  Filter,
  PlusCircle,
  Download,
  AlertTriangle,
  ChevronRight,
  UserCheck,
  BarChart3,
  Calendar,
  TrendingUp,
  UserMinus,
  Award,
  Clock,
  Zap,
} from "lucide-react";
import { AssignToProjectModal } from "@/components/project-management/ResourceModals";
import { AdvancedFilterModal } from "@/components/project-management/ProjectListModals";
import { ConfirmDialog } from "@/components/modals/ConfirmDialog";
import { useToast } from "@/hooks/use-toast";
import {
  AllocateResourceModal,
  BulkAllocationModal,
  ResourceDetailsModal,
  EditAllocationModal,
  TransferResourceModal,
  ResourceAvailabilityModal,
  WorkloadBalancingModal,
  RequestResourceModal,
  ReleaseResourceModal,
  ResourceSkillsModal,
  TimeTrackingModal,
  ResourceForecastModal,
} from "@/components/projects/ProjectResourcesModals";

type Res = { id: string; userId: string; name: string; role: string; dept: string; utilization: number };

export default function ResourceAllocationPage() {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [resources, setResources] = useState<Res[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [headcount, setHeadcount] = useState(0);
  const [workload, setWorkload] = useState<ResourceWorkload | null>(null);

  const loadResources = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [raw, people, wl] = await Promise.all([
        projectManagementService.getProjectsResourcesList(),
        projectManagementService.getResourcePeople().catch(() => []),
        projectManagementService.getResourceWorkload().catch(() => null),
      ]);
      setHeadcount(people.length);
      setWorkload(wl);
      const personOf = new Map(people.map((p) => [p.id, p]));
      const mapped: Res[] = raw.map((r: any) => ({
        id: r.id ?? r.userId ?? r.resourceId ?? '',
        userId: r.userId ?? r.id ?? '',
        name: personOf.get(r.userId)?.name ?? r.resourceName ?? r.userName ?? r.name ?? r.userId ?? 'Unknown',
        role: r.role ?? personOf.get(r.userId)?.designation ?? '-',
        dept: personOf.get(r.userId)?.department ?? r.department ?? r.dept ?? '-',
        utilization: Number(r.utilization ?? r.allocationPercentage ?? r.allocation ?? 0),
      }));
      setResources(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load resources');
      setResources([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await loadResources();
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const ppl = workload?.people ?? [];
    const booked = ppl.filter((p) => p.allocation > 0);
    return {
      booked: booked.length,
      full: ppl.filter((p) => p.allocation >= 100).length,
      avg: booked.length ? Math.round(booked.reduce((s, p) => s + (Number(p.allocation) || 0), 0) / (booked.length || 1)) : 0,
      departments: new Set(ppl.map((p) => p.department || 'Unassigned')).size,
      assignments: ppl.reduce((s, p) => s + (p.assignments ?? []).filter((a) => a.inWindow).length, 0),
    };
  }, [workload]);

  // Top overutilized: sort by utilization desc, take top rows.
  const list = useMemo(
    () => [...resources].sort((a, b) => b.utilization - a.utilization).slice(0, 5),
    [resources],
  );

  // Modal state
  const [showFilter, setShowFilter] = useState(false);
  const [showAllocate, setShowAllocate] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [selectedResource, setSelectedResource] = useState<Res | null>(null);

  // New modal states
  const [isBulkAllocationModalOpen, setIsBulkAllocationModalOpen] = useState(false);
  const [isResourceDetailsModalOpen, setIsResourceDetailsModalOpen] = useState(false);
  const [isEditAllocationModalOpen, setIsEditAllocationModalOpen] = useState(false);
  const [isTransferResourceModalOpen, setIsTransferResourceModalOpen] = useState(false);
  const [isResourceAvailabilityModalOpen, setIsResourceAvailabilityModalOpen] = useState(false);
  const [isWorkloadBalancingModalOpen, setIsWorkloadBalancingModalOpen] = useState(false);
  const [isRequestResourceModalOpen, setIsRequestResourceModalOpen] = useState(false);
  const [isReleaseResourceModalOpen, setIsReleaseResourceModalOpen] = useState(false);
  const [isResourceSkillsModalOpen, setIsResourceSkillsModalOpen] = useState(false);
  const [isTimeTrackingModalOpen, setIsTimeTrackingModalOpen] = useState(false);
  const [isResourceForecastModalOpen, setIsResourceForecastModalOpen] = useState(false);
  const [selectedAllocation, setSelectedAllocation] = useState<any>(null);

  // Modal Handlers
  // Allocate a resource → POST /project-resources (createResource). The modal
  // collects resourceId (mapped to userId), projectId, role, allocation %, dates.
  const handleAllocateResource = async (data: any) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await projectManagementService.createResource({
        projectId: data.projectId,
        userId: data.resourceId ?? data.userId,
        role: data.role || undefined,
        allocationPercentage: data.allocation != null ? Number(data.allocation) : undefined,
        startDate: data.startDate || undefined,
        endDate: data.endDate || undefined,
      });
      setShowAllocate(false);
      toast?.({ title: "Resource allocated", description: "Resource allocated successfully" });
      await loadResources();
    } catch (err) {
      toast?.({
        title: "Allocation failed",
        description: err instanceof Error ? err.message : "Could not allocate resource.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Bulk allocation → one createResource call per selected resource.
  const handleBulkAllocation = async (data: any) => {
    if (isSubmitting) return;
    const ids: string[] = data.selectedResources ?? [];
    if (ids.length === 0) {
      toast?.({ title: "No resources selected", variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      await Promise.all(
        ids.map((userId) =>
          projectManagementService.createResource({
            projectId: data.projectId,
            userId,
            allocationPercentage: data.allocation != null ? Number(data.allocation) : undefined,
            startDate: data.startDate || undefined,
            endDate: data.endDate || undefined,
          }),
        ),
      );
      setIsBulkAllocationModalOpen(false);
      toast?.({ title: "Resources allocated", description: `${ids.length} resources allocated` });
      await loadResources();
    } catch (err) {
      toast?.({
        title: "Bulk allocation failed",
        description: err instanceof Error ? err.message : "Could not allocate resources.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Edit an existing allocation → PATCH /project-resources/:id (updateResource).
  const handleEditAllocation = async (data: any) => {
    const id = selectedAllocation?.id ?? data?.id;
    if (!id) {
      toast?.({ title: "Cannot update", description: "Missing allocation id.", variant: "destructive" });
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await projectManagementService.updateResource(id, {
        role: data.role || undefined,
        allocationPercentage: data.allocation != null ? Number(data.allocation) : undefined,
        startDate: data.startDate || undefined,
        endDate: data.endDate || undefined,
      });
      setIsEditAllocationModalOpen(false);
      toast?.({ title: "Allocation updated", description: "Allocation updated successfully" });
      await loadResources();
    } catch (err) {
      toast?.({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update allocation.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Release a resource → DELETE /project-resources/:id (deleteResource).
  const handleReleaseResource = async (_data: any) => {
    const id = selectedResource?.id;
    if (!id) {
      toast?.({ title: "Cannot release", description: "No resource selected.", variant: "destructive" });
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await projectManagementService.deleteResource(id);
      setIsReleaseResourceModalOpen(false);
      toast?.({ title: "Resource released", description: "Resource released successfully" });
      await loadResources();
    } catch (err) {
      toast?.({
        title: "Release failed",
        description: err instanceof Error ? err.message : "Could not release resource.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Transfer a resource allocation → POST /project-resources/transfer.
  const handleTransferResource = async (data: any) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await projectManagementService.transferResource({
        resourceId: selectedResource?.id,
        userId: selectedResource?.userId,
        role: selectedResource?.role,
        fromProject: data.fromProject,
        toProject: data.toProject,
        transferDate: data.transferDate || undefined,
        reason: data.reason || undefined,
      });
      setIsTransferResourceModalOpen(false);
      toast?.({ title: "Resource transferred", description: "Resource transferred successfully" });
      await loadResources();
    } catch (err) {
      toast?.({
        title: "Transfer failed",
        description: err instanceof Error ? err.message : "Could not transfer resource.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Workload balancing → POST /project-resources/balance-workload (returns
  // recommendations computed from current allocations).
  const handleWorkloadBalancing = async (data: any) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const result = await projectManagementService.balanceWorkload({
        department: data?.department,
        method: data?.method,
      });
      const count = Array.isArray(result?.recommendations) ? (result.recommendations ?? []).length : 0;
      setIsWorkloadBalancingModalOpen(false);
      toast?.({
        title: "Workload analysed",
        description: `${count} balancing recommendation${count === 1 ? "" : "s"} generated.`,
      });
      await loadResources();
    } catch (err) {
      toast?.({
        title: "Balancing failed",
        description: err instanceof Error ? err.message : "Could not compute workload balancing.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resource request → POST /project-resource-requests.
  const handleRequestResource = async (data: any) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await projectManagementService.createResourceRequest({
        projectId: data.projectId || undefined,
        resourceType: data.resourceType || undefined,
        skillsRequired: data.skillsRequired || undefined,
        quantity: data.quantity != null ? Number(data.quantity) : undefined,
        startDate: data.startDate || undefined,
        endDate: data.endDate || undefined,
        allocationPercentage: data.allocation != null ? Number(data.allocation) : undefined,
        priority: data.priority || undefined,
        justification: data.justification || undefined,
      });
      setIsRequestResourceModalOpen(false);
      toast?.({ title: "Request submitted", description: "Resource request submitted successfully" });
    } catch (err) {
      toast?.({
        title: "Request failed",
        description: err instanceof Error ? err.message : "Could not submit resource request.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save resource skills → POST /project-resource-skills (upsert per resource).
  const handleSaveSkills = async (data: any) => {
    const resourceId = selectedResource?.id;
    if (!resourceId) {
      toast?.({ title: "Cannot save skills", description: "No resource selected.", variant: "destructive" });
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await projectManagementService.saveResourceSkills({
        resourceId,
        resourceName: selectedResource?.name,
        skills: Array.isArray(data?.skills) ? data.skills : [],
      });
      setIsResourceSkillsModalOpen(false);
      toast?.({ title: "Skills saved", description: "Resource skills saved successfully" });
    } catch (err) {
      toast?.({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save resource skills.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Log time → POST /time-logs.
  const handleLogTime = async (data: any) => {
    const userId = selectedResource?.id;
    if (!userId) {
      toast?.({ title: "Cannot log time", description: "No resource selected.", variant: "destructive" });
      return;
    }
    if (!data?.project) {
      toast?.({ title: "Cannot log time", description: "A project is required.", variant: "destructive" });
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await projectManagementService.createTimeLog({
        projectId: data.project,
        userId,
        date: data.date,
        hours: data.hours != null ? Number(data.hours) : 0,
        description: data.description || data.activity || undefined,
        billable: data.billable !== false,
      });
      setIsTimeTrackingModalOpen(false);
      toast?.({ title: "Time logged", description: "Time entry recorded successfully" });
    } catch (err) {
      toast?.({
        title: "Time logging failed",
        description: err instanceof Error ? err.message : "Could not log time.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          Resource Allocation
        </h1>
        <p className="text-gray-600 mt-2">Allocate and manage project resources</p>
      </div>

      {/* Action Bar */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col gap-2">
          <div className="flex flex-col md:flex-row gap-2 justify-between">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
              <input
                type="text"
                placeholder="Search resources..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setShowFilter(true)}
              >
                <Filter />
                Filter
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowExport(true)}
              >
                <Download />
                Export
              </Button>
              <Button
                onClick={() => {
                  setSelectedResource(null);
                  setShowAllocate(true);
                }}
              >
                <PlusCircle />
                Allocate Resource
              </Button>
            </div>
          </div>

          {/* Additional Action Buttons */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-200">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBulkAllocationModalOpen(true)}
            >
              <UserCheck />
              Bulk Allocate
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsWorkloadBalancingModalOpen(true)}
            >
              <BarChart3 />
              Balance Workload
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsResourceAvailabilityModalOpen(true)}
            >
              <Calendar />
              Check Availability
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsRequestResourceModalOpen(true)}
            >
              <UserCheck />
              Request Resource
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsResourceForecastModalOpen(true)}
            >
              <Zap />
              View Forecast
            </Button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Total Resources</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{headcount}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Booked, next 30 days</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.booked}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">With free time</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{Math.max(0, headcount - stats.full)}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Over-allocated</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{workload?.summary.over ?? 0}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Overview cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
        <a href="/projects/resources/utilization" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Utilization</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avg}%</p>
            </div>
            <ChevronRight className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xs text-gray-500 mt-1">Average booking of people on live projects</p>
        </a>
        <a href="/projects/resources/team" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">On project teams</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{workload?.summary.people ?? 0}</p>
            </div>
            <ChevronRight className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xs text-gray-500 mt-1">Across {stats.departments} department{stats.departments === 1 ? '' : 's'}</p>
        </a>
        <a href="/projects/resources/calendar" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Live assignments</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.assignments}</p>
            </div>
            <ChevronRight className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xs text-gray-500 mt-1">Overlapping the next 30 days</p>
        </a>
      </div>

      {/* Overutilized list */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <h3 className="font-semibold text-gray-800">Top Overutilized Resources</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Resource</th>
                <th>Role</th>
                <th>Department</th>
                <th>Utilization</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={5} className="text-center text-gray-500">Loading resources...</td></tr>
              )}
              {!isLoading && loadError && (
                <tr><td colSpan={5} className="text-center text-red-600">{loadError}</td></tr>
              )}
              {!isLoading && !loadError && list.length === 0 && (
                <tr><td colSpan={5} className="text-center text-gray-500">No resources found.</td></tr>
              )}
              {!isLoading && !loadError && list.map(r => (
                <tr key={r.id}>
                  <td className="text-gray-800">{r.name} <span className="text-gray-400">({r.id})</span></td>
                  <td className="text-gray-700">{r.role}</td>
                  <td className="text-gray-700">{r.dept}</td>
                  <td>
                    <div className="w-40">
                      <div className="h-2 w-full bg-gray-100 rounded"><div className={`h-2 rounded ${r.utilization>85?'bg-red-500':'bg-yellow-500'}`} style={{ width: `${r.utilization}%` }} /></div>
                      <div className="mt-1 text-xs text-gray-600">{r.utilization}%</div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSelectedResource(r);
                          setIsResourceDetailsModalOpen(true);
                        }}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <UserCheck />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSelectedResource(r);
                          setIsTransferResourceModalOpen(true);
                        }}
                        className="h-7 w-7"
                        title="Transfer"
                      >
                        <TrendingUp />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSelectedResource(r);
                          setIsResourceSkillsModalOpen(true);
                        }}
                        className="text-red-700 h-7 w-7"
                        title="Manage Skills"
                      >
                        <Award />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSelectedResource(r);
                          setIsTimeTrackingModalOpen(true);
                        }}
                        className="h-7 w-7"
                        title="Log Time"
                      >
                        <Clock />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSelectedResource(r);
                          setIsReleaseResourceModalOpen(true);
                        }}
                        className="h-7 w-7"
                        title="Release"
                      >
                        <UserMinus />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Modals */}
      <AdvancedFilterModal
        isOpen={showFilter}
        onClose={() => setShowFilter(false)}
        onApply={(filters: any) => {
          setShowFilter(false);
          toast?.({ title: "Filters applied", description: JSON.stringify(filters) });
        }}
      />

      {/* AssignToProjectModal requires a selected resource; only render it when
          one is chosen. New (unselected) allocations use AllocateResourceModal
          below. onSubmit persists via POST /project-resources. */}
      {selectedResource && (
        <AssignToProjectModal
          isOpen={showAllocate}
          onClose={() => setShowAllocate(false)}
          resource={selectedResource as any}
          onSubmit={(data: any) =>
            handleAllocateResource({
              resourceId: selectedResource.id,
              projectId: data.projectId,
              role: selectedResource.role,
              allocation: data.allocation,
              startDate: data.startDate,
              endDate: data.endDate,
            })
          }
        />
      )}

      <ConfirmDialog
        isOpen={showExport}
        onClose={() => setShowExport(false)}
        onConfirm={() => {
          setShowExport(false);
          toast?.({ title: "Export started", description: "Generating resource allocation report..." });
        }}
        title="Export Resource Allocation"
        message="Do you want to export the current view as CSV?"
        confirmLabel="Export CSV"
        variant="info"
      />

      {/* New Modals */}
      <AllocateResourceModal
        isOpen={showAllocate}
        onClose={() => setShowAllocate(false)}
        onAllocate={handleAllocateResource}
        resource={selectedResource}
      />

      <BulkAllocationModal
        isOpen={isBulkAllocationModalOpen}
        onClose={() => setIsBulkAllocationModalOpen(false)}
        onAllocate={handleBulkAllocation}
      />

      <ResourceDetailsModal
        isOpen={isResourceDetailsModalOpen}
        onClose={() => setIsResourceDetailsModalOpen(false)}
        resource={selectedResource}
      />

      <EditAllocationModal
        isOpen={isEditAllocationModalOpen}
        onClose={() => setIsEditAllocationModalOpen(false)}
        onUpdate={handleEditAllocation}
        allocation={selectedAllocation}
      />

      <TransferResourceModal
        isOpen={isTransferResourceModalOpen}
        onClose={() => setIsTransferResourceModalOpen(false)}
        onTransfer={handleTransferResource}
        resource={selectedResource}
      />

      <ResourceAvailabilityModal
        isOpen={isResourceAvailabilityModalOpen}
        onClose={() => setIsResourceAvailabilityModalOpen(false)}
      />

      <WorkloadBalancingModal
        isOpen={isWorkloadBalancingModalOpen}
        onClose={() => setIsWorkloadBalancingModalOpen(false)}
        onBalance={handleWorkloadBalancing}
      />

      <RequestResourceModal
        isOpen={isRequestResourceModalOpen}
        onClose={() => setIsRequestResourceModalOpen(false)}
        onRequest={handleRequestResource}
      />

      <ReleaseResourceModal
        isOpen={isReleaseResourceModalOpen}
        onClose={() => setIsReleaseResourceModalOpen(false)}
        onRelease={handleReleaseResource}
        resource={selectedResource}
      />

      <ResourceSkillsModal
        isOpen={isResourceSkillsModalOpen}
        onClose={() => setIsResourceSkillsModalOpen(false)}
        onSave={handleSaveSkills}
        resource={selectedResource}
      />

      <TimeTrackingModal
        isOpen={isTimeTrackingModalOpen}
        onClose={() => setIsTimeTrackingModalOpen(false)}
        onSubmit={handleLogTime}
        resource={selectedResource}
      />

      <ResourceForecastModal
        isOpen={isResourceForecastModalOpen}
        onClose={() => setIsResourceForecastModalOpen(false)}
      />
    </div>
  );
}
