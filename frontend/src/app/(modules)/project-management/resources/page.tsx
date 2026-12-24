'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Search,
  Plus,
  Users,
  Briefcase,
  CheckCircle,
  Clock,
  AlertCircle,
  TrendingUp,
  Calendar,
  Edit,
  Mail,
  Phone,
  MoreVertical,
  UserPlus,
  Activity,
  Award,
  Banknote,
  FileText,
  GitCompare,
} from 'lucide-react';
import {
 AddResourceModal,
 EditResourceModal,
 AssignToProjectModal,
 ResourceCalendarModal,
 ResourceWorkloadModal,
 RequestResourceModal,
 SkillsMatrixModal,
 CostRatesModal,
 AvailabilityPlanningModal,
 ResourceHistoryModal,
 BulkAssignModal,
 ResourceComparisonModal,
} from '@/components/project-management/ResourceModals';

import { projectManagementService } from '@/services/ProjectManagementService'
import { apiError, pmPlanningService, ProjectOption, ResourceAllocation } from '@/services/pm-planning.service'
import { companyCurrency } from '@/lib/currency';

interface PageResource {
 id: string;
 employeeId: string;
 name: string;
 role: string;
 department: string;
 email: string;
 phone: string;
 skills: string[];
 currentProject: string;
 currentProjectId: string;
 allocation: number;
 availability: number;
 status: 'Available' | 'Partially Available' | 'Fully Allocated' | 'On Leave';
 totalProjects: number;
 completedProjects: number;
 efficiency: number;
 costRate: number;
 location: string;
 experienceYears: number;
}

export default function ResourcesListPage() {
 const [resources, setResources] = useState<PageResource[]>([])
 const [projects, setProjects] = useState<ProjectOption[]>([])
 const [selectedProjectId, setSelectedProjectId] = useState<string>('')
 const [allAllocations, setAllAllocations] = useState<ResourceAllocation[]>([])
 const [actionError, setActionError] = useState<string | null>(null)
 const [actionNotice, setActionNotice] = useState<string | null>(null)
 const [isLoading, setIsLoading] = useState(true)
 const [searchTerm, setSearchTerm] = useState('');
 const [statusFilter, setStatusFilter] = useState('All');
 const [roleFilter, setRoleFilter] = useState('All');
 const [currentPage, setCurrentPage] = useState(1);
 const itemsPerPage = 10;

 // Modal states
 const [modals, setModals] = useState({
  addResource: false,
  editResource: false,
  assignToProject: false,
  resourceCalendar: false,
  resourceWorkload: false,
  requestResource: false,
  skillsMatrix: false,
  costRates: false,
  availabilityPlanning: false,
  resourceHistory: false,
  bulkAssign: false,
  resourceComparison: false,
 });

 const [selectedResource, setSelectedResource] = useState<PageResource | null>(null);
 const [selectedResources, setSelectedResources] = useState<PageResource[]>([]);
 const [showResourceMenu, setShowResourceMenu] = useState<string | null>(null);

 useEffect(() => {
  fetchProjects()
 }, [])

 useEffect(() => {
  if (selectedProjectId) {
   fetchProjectResources(selectedProjectId)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [selectedProjectId])

 const fetchProjects = async () => {
  try {
   const data = await pmPlanningService.listProjects()
   setProjects(data)
   if (data.length > 0) {
    setSelectedProjectId(data[0].id)
   } else {
    setIsLoading(false)
   }
  } catch (error) {
   setActionError(apiError(error, 'Failed to load projects'))
   setIsLoading(false)
  }
 }

 /** People are the resource allocations (pm_resource_allocations) of the selected project. */
 const fetchProjectResources = async (projectId: string) => {
  setIsLoading(true)
  try {
   const [all, skillRows] = await Promise.all([
    pmPlanningService.listAllocations(),
    projectManagementService.listResourceSkills(),
   ])
   setAllAllocations(all)
   const keyOf = (a: ResourceAllocation) => (a.resourceId || a.resourceName || '').toLowerCase()
   // Saved skill sets are keyed by employee id, or by name when there is none.
   const skills = new Map<string, string[]>()
   for (const row of skillRows) {
    const list = Array.isArray(row.skills) ? row.skills : []
    if (row.resourceName) skills.set((row.resourceName ?? '').toLowerCase(), list)
    if (row.resourceId) skills.set((row.resourceId ?? '').toLowerCase(), list)
   }
   const skillsOf = (a: ResourceAllocation) =>
    skills.get(keyOf(a)) ?? skills.get((a.resourceName || '').toLowerCase()) ?? []
   const mapped: PageResource[] = all
    .filter((a) => a.projectId === projectId)
    .map((a) => {
     const mine = all.filter((x) => x.status === 'active' && keyOf(x) === keyOf(a))
     const load = mine.reduce((sum, x) => sum + Number(x.allocation || 0), 0)
     return {
      id: a.id,
      employeeId: a.resourceId || '—',
      name: a.resourceName || a.resourceId || 'Unnamed',
      role: a.role || 'Team Member',
      department: a.projectPhase || '—',
      email: '',
      phone: '',
      skills: skillsOf(a),
      currentProject: a.projectName || projects.find((p) => p.id === projectId)?.name || '',
      currentProjectId: projectId,
      allocation: Number(a.allocation || 0),
      availability: Math.max(0, 100 - load),
      status: a.status !== 'active' ? 'On Leave' : load >= 100 ? 'Fully Allocated' : load > 0 ? 'Partially Available' : 'Available',
      totalProjects: new Set(all.filter((x) => keyOf(x) === keyOf(a)).map((x) => x.projectId)).size,
      completedProjects: all.filter((x) => keyOf(x) === keyOf(a) && x.status === 'completed').length,
      efficiency: 0,
      costRate: Number(a.hourlyRate || 0),
      location: '—',
      experienceYears: 0,
     }
    })
   setResources(mapped)
  } catch (error) {
   setActionError(apiError(error, 'Failed to load resources'))
  } finally {
   setIsLoading(false)
  }
 }

 const allocationsOf = (r: PageResource) =>
  allAllocations.filter((a) => (a.resourceId && a.resourceId === r.employeeId) || (a.resourceName || '') === r.name)

 const projectName = (id: string) => projects.find((p) => p.id === id)?.name

 const openModal = (modalName: keyof typeof modals, resource?: PageResource) => {
  if (resource) setSelectedResource(resource);
  setModals({ ...modals, [modalName]: true });
 };

 const closeModal = (modalName: keyof typeof modals) => {
  setModals({ ...modals, [modalName]: false });
  setSelectedResource(null);
 };

 const handleModalSubmit = async (modalName: string, data: any) => {
  setActionError(null)
  setActionNotice(null)
  const r = selectedResource
  const project = { projectId: selectedProjectId, projectName: projectName(selectedProjectId) }
  try {
   switch (modalName) {
    case 'addResource':
     await pmPlanningService.createAllocation({
      ...project,
      resourceName: data.name,
      role: data.role,
      projectPhase: data.department || undefined,
      hourlyRate: Number(data.costRate || 0),
      allocation: 0,
     })
     if (data.skills?.length) await projectManagementService.saveResourceSkills({ resourceId: data.name, resourceName: data.name, skills: data.skills })
     setActionNotice(`${data.name} added to the project`)
     break
    case 'editResource':
     await pmPlanningService.updateAllocation(r!.id, {
      resourceName: data.name,
      role: data.role,
      allocation: Number(data.allocation ?? r!.allocation),
      hourlyRate: Number(data.costRate ?? r!.costRate),
     })
     setActionNotice('Resource updated')
     break
    case 'assignToProject':
     await pmPlanningService.createAllocation({
      resourceId: r!.employeeId !== '—' ? r!.employeeId : undefined,
      resourceName: r!.name,
      role: r!.role,
      projectId: data.projectId,
      projectName: data.projectName || projectName(data.projectId),
      allocation: Number(data.allocation),
      startDate: data.startDate || undefined,
      endDate: data.endDate || undefined,
     })
     setActionNotice(`${r!.name} assigned to ${data.projectName || 'the project'}`)
     break
    case 'skillsMatrix':
     await projectManagementService.saveResourceSkills({
      resourceId: r!.employeeId !== '—' ? r!.employeeId : r!.name,
      resourceName: r!.name,
      skills: (data as Array<{ skill: string }>).map((s) => s.skill),
     })
     setActionNotice('Skills saved')
     break
    case 'costRates':
     await pmPlanningService.updateAllocation(r!.id, { hourlyRate: Number(data.standardRate || 0) })
     setActionNotice('Cost rate saved')
     break
    case 'availabilityPlanning':
     // Time away is booked as a 100% allocation so it blocks capacity and shows up as a conflict.
     await pmPlanningService.createAllocation({
      resourceId: r!.employeeId !== '—' ? r!.employeeId : undefined,
      resourceName: r!.name,
      role: r!.role,
      projectName: `Unavailable: ${data.leaveType || 'Leave'}`,
      projectPhase: data.reason || data.leaveType,
      allocation: 100,
      startDate: data.startDate,
      endDate: data.endDate,
     })
     setActionNotice('Unavailability booked')
     break
    case 'requestResource':
     await pmPlanningService.createResourceRequest({
      projectId: data.projectId || undefined,
      projectName: data.projectName || projectName(data.projectId),
      resourceType: data.role,
      role: data.role,
      skillsRequired: (data.skillsRequired ?? []).join(', ') || undefined,
      allocationPercentage: Number(data.allocation || 100),
      startDate: data.startDate || undefined,
      endDate: data.endDate || undefined,
      priority: String(data.urgency || 'medium').toLowerCase(),
      justification: data.justification || undefined,
     })
     setActionNotice('Resource request submitted for approval')
     break
    case 'bulkAssign':
     for (const res of selectedResources) {
      await pmPlanningService.createAllocation({
       resourceId: res.employeeId !== '—' ? res.employeeId : undefined,
       resourceName: res.name,
       role: res.role,
       projectId: data.projectId,
       projectName: projectName(data.projectId),
       allocation: Number(data.allocation),
       startDate: data.startDate || undefined,
       endDate: data.endDate || undefined,
      })
     }
     setActionNotice(`${selectedResources.length} resource(s) assigned`)
     break
   }
   if (selectedProjectId) await fetchProjectResources(selectedProjectId)
  } catch (error) {
   setActionError(apiError(error, 'Save failed'))
  }
 };

 // Calculate statistics
 const stats = {
  total: resources.length,
  available: resources.filter(r => r.status === 'Available').length,
  fullyAllocated: resources.filter(r => r.status === 'Fully Allocated').length,
  partiallyAvailable: resources.filter(r => r.status === 'Partially Available').length,
  avgUtilization: resources.length > 0 ? Math.round(resources.reduce((sum, r) => sum + (Number(r.allocation) || 0), 0) / (resources.length || 1)) : 0,
  avgEfficiency: resources.length > 0 ? Math.round(resources.reduce((sum, r) => sum + (Number(r.efficiency) || 0), 0) / (resources.length || 1)) : 0,
 };

 // Filter resources
 const filteredResources = resources.filter(resource => {
  const matchesSearch =
   (resource.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (resource.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (resource.role ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (resource.skills ?? []).some(skill => skill.toLowerCase().includes(searchTerm.toLowerCase()));
  const matchesStatus = statusFilter === 'All' || resource.status === statusFilter;
  const matchesRole = roleFilter === 'All' || resource.role === roleFilter;
  return matchesSearch && matchesStatus && matchesRole;
 });

 // Pagination
 const totalPages = Math.ceil(filteredResources.length / itemsPerPage);
 const startIndex = (currentPage - 1) * itemsPerPage;
 const paginatedResources = filteredResources.slice(startIndex, startIndex + itemsPerPage);

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Available': return 'bg-green-100 text-green-700';
   case 'Partially Available': return 'bg-yellow-100 text-yellow-700';
   case 'Fully Allocated': return 'bg-blue-100 text-blue-700';
   case 'On Leave': return 'bg-gray-100 text-gray-700';
   default: return 'bg-gray-100 text-gray-700';
  }
 };

 const getStatusIcon = (status: string) => {
  switch (status) {
   case 'Available': return <CheckCircle className="w-4 h-4" />;
   case 'Partially Available': return <Clock className="w-4 h-4" />;
   case 'Fully Allocated': return <AlertCircle className="w-4 h-4" />;
   default: return <Clock className="w-4 h-4" />;
  }
 };

 const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-IN', {
   style: 'currency',
   currency: companyCurrency(),
   minimumFractionDigits: 0,
  }).format(amount);
 };

 const roles = Array.from(new Set(resources.map(r => r.role)));

 return (
  <div className="p-3 space-y-2">
   {actionError && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{actionError}</div>}
   {actionNotice && <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-700">{actionNotice}</div>}
   {/* Header Actions */}
   <div className="flex justify-between items-center mb-2">
    <div className="flex gap-2 items-center">
     <select
      value={selectedProjectId}
      onChange={(e) => setSelectedProjectId(e.target.value)}
      className="h-8 text-gray-700 hover:bg-gray-50 mr-4 rounded border border-gray-300 px-2 text-sm"
     >
      {projects.map((project) => (
       <option key={project.id} value={project.id}>
        {project.name}
       </option>
      ))}
     </select>
     {selectedResources.length > 0 && (
      <>
       <Button
        onClick={() => openModal('bulkAssign')}
       >
        <UserPlus />
        Bulk Assign ({selectedResources.length})
       </Button>
       <Button
        variant="outline"
        onClick={() => setSelectedResources([])}
       >
        Clear Selection
       </Button>
      </>
     )}
    </div>
    <div className="flex gap-2">
     <Button
      variant="destructive"
      onClick={() => openModal('resourceComparison')}
     >
      <GitCompare />
      Compare Resources
     </Button>
     <Button
      onClick={() => openModal('requestResource')}
     >
      <Users />
      Request Resource
     </Button>
     <Button
      onClick={() => openModal('addResource')}
     >
      <Plus />
      Add Resource
     </Button>
    </div>
   </div>

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Resources</p>
       <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <Users className="h-4 w-4" />
      </div>
     </div>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Available</p>
       <p className="text-xl font-semibold text-green-900 mt-1">{stats.available}</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <CheckCircle className="h-4 w-4" />
      </div>
     </div>
     <div className="mt-2">
      <span className="text-sm text-gray-500">{stats.partiallyAvailable} partially available</span>
     </div>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Utilization</p>
       <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgUtilization}%</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <TrendingUp className="h-4 w-4" />
      </div>
     </div>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Efficiency</p>
       <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgEfficiency}%</p>
      </div>
      <div className="flex-shrink-0 text-gray-400">
       <TrendingUp className="h-4 w-4" />
      </div>
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white rounded-lg border border-gray-200 p-3">
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
     {/* Search */}
     <div className="lg:col-span-2">
      <div className="relative">
       <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
       <input
        type="text"
        placeholder="Search by name, role, or skills..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
       />
      </div>
     </div>

     {/* Status Filter */}
     <select
      value={statusFilter}
      onChange={(e) => setStatusFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="All">All Status</option>
      <option value="Available">Available</option>
      <option value="Partially Available">Partially Available</option>
      <option value="Fully Allocated">Fully Allocated</option>
      <option value="On Leave">On Leave</option>
     </select>

     {/* Role Filter */}
     <select
      value={roleFilter}
      onChange={(e) => setRoleFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="All">All Roles</option>
      {roles.map(role => (
       <option key={role} value={role}>{role}</option>
      ))}
     </select>
    </div>
   </div>

   {/* Resources List */}
   <div className="bg-white rounded-lg border border-gray-200">
    <div className="divide-y divide-gray-200">
     {paginatedResources.map((resource) => (
      <div key={resource.id} className="p-3 hover:bg-gray-50 transition-colors">
       <div className="flex items-start justify-between">
        <div className="flex items-start gap-2 flex-1">
         {/* Avatar */}
         <div className="w-14 h-14 rounded-lg flex items-center justify-center flex-shrink-0 text-xl font-semibold bg-primary-100 text-gray-900">
          {(resource.name ?? '').split(' ').map(n => n[0]).join('')}
         </div>

         {/* Details */}
         <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
           <h3 className="text-sm font-semibold text-gray-900">{resource.name}</h3>
           <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(resource.status)}`}>
            {getStatusIcon(resource.status)}
            {resource.status}
           </span>
           <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
            {resource.employeeId}
           </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
           <div>
            <p className="text-xs text-gray-500">Role</p>
            <div className="flex items-center gap-1 mt-1">
             <Briefcase className="w-3 h-3 text-gray-400" />
             <p className="text-sm font-medium text-gray-900">{resource.role}</p>
            </div>
            <p className="text-xs text-gray-500">{resource.department}</p>
           </div>
           <div>
            <p className="text-xs text-gray-500">Experience</p>
            <p className="text-sm font-medium text-gray-900 mt-1">{resource.experienceYears} years</p>
            <p className="text-xs text-gray-500">{resource.location}</p>
           </div>
           <div>
            <p className="text-xs text-gray-500">Projects</p>
            <p className="text-sm font-medium text-gray-900 mt-1">
             {resource.completedProjects}/{resource.totalProjects} completed
            </p>
            <p className="text-xs text-green-600">Efficiency: {resource.efficiency}%</p>
           </div>
           <div>
            <p className="text-xs text-gray-500">Cost Rate</p>
            <p className="text-sm font-medium text-gray-900 mt-1">{formatCurrency(resource.costRate)}/day</p>
           </div>
          </div>

          {/* Allocation Progress */}
          <div className="mb-2">
           <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-gray-600">Current Allocation</span>
            <span className="text-xs font-medium text-gray-900">
             {resource.allocation}% allocated · {resource.availability}% available
            </span>
           </div>
           <div className="w-full bg-gray-200 rounded-full h-2">
            <div
             className={`h-2 rounded-full ${resource.allocation === 100 ? 'bg-red-500' :
              resource.allocation >= 70 ? 'bg-yellow-500' :
               'bg-green-500'
              }`}
             style={{ width: `${resource.allocation}%` }}
            ></div>
           </div>
          </div>

          {/* Current Project */}
          {resource.currentProject && (
           <div className="mb-2 bg-blue-50 rounded-lg p-3">
            <div className="flex items-center gap-2">
             <Calendar className="w-4 h-4 text-blue-600" />
             <span className="text-xs text-gray-600">Current Project:</span>
             <Link
              href={`/project-management/view/${resource.currentProjectId}`}
              className="text-sm font-medium text-blue-600 hover:text-blue-700"
             >
              {resource.currentProject}
             </Link>
            </div>
           </div>
          )}

          {/* Skills */}
          <div className="mb-2">
           <p className="text-xs text-gray-500 mb-2">Skills</p>
           <div className="flex flex-wrap gap-2">
            {(resource.skills ?? []).map((skill, index) => (
             <span
              key={index}
              className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded"
             >
              {skill}
             </span>
            ))}
           </div>
          </div>

          {/* Contact */}
          <div className="flex items-center gap-2 text-sm">
           <div className="flex items-center gap-1 text-gray-600">
            <Mail className="w-4 h-4" />
            <a href={`mailto:${resource.email}`} className="hover:text-blue-600">
             {resource.email}
            </a>
           </div>
           <div className="flex items-center gap-1 text-gray-600">
            <Phone className="w-4 h-4" />
            <a href={`tel:${resource.phone}`} className="hover:text-blue-600">
             {resource.phone}
            </a>
           </div>
          </div>
         </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 ml-4">
         <input
          type="checkbox"
          checked={selectedResources.some(r => r.id === resource.id)}
          onChange={(e) => {
           if (e.target.checked) {
            setSelectedResources([...selectedResources, resource]);
           } else {
            setSelectedResources(selectedResources.filter(r => r.id !== resource.id));
           }
          }}
          className="w-5 h-5 text-blue-600 rounded"
         />
         <div className="relative">
          <Button
           variant="ghost"
           size="icon"
           onClick={() => setShowResourceMenu(showResourceMenu === resource.id ? null : resource.id)}
          >
           <MoreVertical />
          </Button>
          {showResourceMenu === resource.id && (
           <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-200 z-10">
            <div className="py-1">
             <button
              onClick={() => {
               openModal('editResource', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <Edit className="w-4 h-4" />
              Edit Resource
             </button>
             <button
              onClick={() => {
               openModal('assignToProject', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <UserPlus className="w-4 h-4" />
              Assign to Project
             </button>
             <button
              onClick={() => {
               openModal('resourceCalendar', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <Calendar className="w-4 h-4" />
              View Calendar
             </button>
             <button
              onClick={() => {
               openModal('resourceWorkload', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <Activity className="w-4 h-4" />
              View Workload
             </button>
             <button
              onClick={() => {
               openModal('skillsMatrix', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <Award className="w-4 h-4" />
              Skills Matrix
             </button>
             <button
              onClick={() => {
               openModal('costRates', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <Banknote className="w-4 h-4" />
              Cost Rates
             </button>
             <button
              onClick={() => {
               openModal('availabilityPlanning', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <Clock className="w-4 h-4" />
              Availability Planning
             </button>
             <button
              onClick={() => {
               openModal('resourceHistory', resource);
               setShowResourceMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
             >
              <FileText className="w-4 h-4" />
              Resource History
             </button>
            </div>
           </div>
          )}
         </div>
        </div>
       </div>
      </div>
     ))}
    </div>

    {/* Pagination */}
    <div className="bg-gray-50 px-3 py-2 border-t border-gray-200 flex items-center justify-between">
     <div className="text-sm text-gray-700">
      Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredResources.length)} of{' '}
      {filteredResources.length} resources
     </div>
     <div className="flex gap-2">
      <Button
       variant="outline"
       onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
       disabled={currentPage === 1}
      >
       Previous
      </Button>
      <Button
       variant="outline"
       onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
       disabled={currentPage === totalPages}
      >
       Next
      </Button>
     </div>
    </div>
   </div>

   {/* All Modals */}
   <AddResourceModal
    isOpen={modals.addResource}
    onClose={() => closeModal('addResource')}
    onSubmit={(data) => handleModalSubmit('addResource', data)}
   />

   {selectedResource && (
    <>
     <EditResourceModal
      isOpen={modals.editResource}
      onClose={() => closeModal('editResource')}
      resource={selectedResource}
      onSubmit={(data) => handleModalSubmit('editResource', data)}
     />

     <AssignToProjectModal
      isOpen={modals.assignToProject}
      onClose={() => closeModal('assignToProject')}
      resource={selectedResource}
      projects={projects}
      onSubmit={(data) => handleModalSubmit('assignToProject', data)}
     />

     <ResourceCalendarModal
      isOpen={modals.resourceCalendar}
      onClose={() => closeModal('resourceCalendar')}
      resource={selectedResource}
      allocations={allocationsOf(selectedResource)}
     />

     <ResourceWorkloadModal
      isOpen={modals.resourceWorkload}
      onClose={() => closeModal('resourceWorkload')}
      resource={selectedResource}
      allocations={allocationsOf(selectedResource)}
     />

     <SkillsMatrixModal
      isOpen={modals.skillsMatrix}
      onClose={() => closeModal('skillsMatrix')}
      resource={selectedResource}
      onSubmit={(data) => handleModalSubmit('skillsMatrix', data)}
     />

     <CostRatesModal
      isOpen={modals.costRates}
      onClose={() => closeModal('costRates')}
      resource={selectedResource}
      onSubmit={(data) => handleModalSubmit('costRates', data)}
     />

     <AvailabilityPlanningModal
      isOpen={modals.availabilityPlanning}
      onClose={() => closeModal('availabilityPlanning')}
      resource={selectedResource}
      onSubmit={(data) => handleModalSubmit('availabilityPlanning', data)}
      allocations={allocationsOf(selectedResource)}
     />

     <ResourceHistoryModal
      isOpen={modals.resourceHistory}
      onClose={() => closeModal('resourceHistory')}
      resource={selectedResource}
      allocations={allocationsOf(selectedResource)}
     />
    </>
   )}

   <RequestResourceModal
    isOpen={modals.requestResource}
    onClose={() => closeModal('requestResource')}
    projects={projects}
    onSubmit={(data) => handleModalSubmit('requestResource', data)}
   />

   <BulkAssignModal
    isOpen={modals.bulkAssign}
    onClose={() => closeModal('bulkAssign')}
    selectedResources={selectedResources}
    projects={projects}
    onSubmit={(data) => handleModalSubmit('bulkAssign', data)}
   />

   <ResourceComparisonModal
    isOpen={modals.resourceComparison}
    onClose={() => closeModal('resourceComparison')}
    resources={resources as any}
    onSelect={(resource) => {
     setSelectedResource(resource as any);
     closeModal('resourceComparison');
     openModal('editResource', resource as any);
    }}
   />
  </div>
 );
}
