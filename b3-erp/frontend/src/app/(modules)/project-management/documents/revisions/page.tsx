'use client';

export const dynamic = 'force-dynamic';

import { Project, projectManagementService, DrawingRevision } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';
import { useSearchParams, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import {
  ArrowLeft,
  FileText,
  GitCompare,
  CheckCircle,
  AlertCircle,
  Download,
  Eye,
  Calendar,
  User,
  MessageSquare,
  Upload,
  Plus,
} from 'lucide-react';


export default function DrawingRevisionsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [revisions, setRevisions] = useState<DrawingRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedRevision, setSelectedRevision] = useState<DrawingRevision | null>(null);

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
      const [project, projectRevisions] = await Promise.all([
        projectManagementService.getProject(id),
        projectManagementService.getDrawingRevisions(id)
      ]);
      setSelectedProject(project);
      setRevisions(projectRevisions);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to load project revisions.",
      });
      router.push('/project-management/documents/revisions');
    } finally {
      setLoading(false);
    }
  };

  const filteredRevisions = revisions.filter(
    (r) => statusFilter === 'All' || r.status === statusFilter
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Draft':
        return 'bg-gray-100 text-gray-800';
      case 'Under Review':
        return 'bg-yellow-100 text-yellow-800';
      case 'Approved':
        return 'bg-green-100 text-green-800';
      case 'Superseded':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Approved':
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      case 'Under Review':
        return <AlertCircle className="w-5 h-5 text-yellow-600" />;
      default:
        return <FileText className="w-5 h-5 text-gray-600" />;
    }
  };

  const stats = {
    total: revisions.length,
    draft: revisions.filter((r) => r.status === 'Draft').length,
    underReview: revisions.filter((r) => r.status === 'Under Review').length,
    approved: revisions.filter((r) => r.status === 'Approved').length,
    superseded: revisions.filter((r) => r.status === 'Superseded').length,
  };

  return (
    <div className="w-full h-screen overflow-y-auto overflow-x-hidden bg-gray-50">
      {!projectId ? (
        <div className="flex flex-col">
          <div className="px-3 py-2 space-y-3">
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => router.back()} className="p-0 hover:bg-transparent">
                  <ArrowLeft className="w-6 h-6 text-gray-600" />
                </Button>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Select Project for Revisions</h1>
                  <p className="text-sm text-gray-500">Track and compare drawing revisions</p>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-20">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
                <p className="mt-4 text-gray-500">Loading projects...</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                    <div className="p-6 pt-0">
                      <Button
                        className="w-full"
                        onClick={() => router.push(`/project-management/documents/revisions?projectId=${project.id}`)}
                      >
                        View Revisions
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="px-3 py-2 space-y-3">
          {/* Header */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  onClick={() => router.push('/project-management/documents/revisions')}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </Button>
                <div>
                  <h1 className="text-3xl font-bold text-gray-900">
                    Drawing Revisions
                  </h1>
                  <p className="text-sm text-gray-600 mt-1">
                    {selectedProject?.name} • Phase 2: Track and compare drawing revisions
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => router.push('/project-management/documents/revisions')}
                >
                  Change Project
                </Button>
                <button
                  onClick={() => selectedProject && router.push(`/project-management/${selectedProject.id}/design-assets`)}
                  className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Upload Revision
                </button>
              </div>
            </div>
          </div>

          {/* Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Total Revisions</p>
                  <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
                </div>
                <FileText className="w-8 h-8 text-gray-600" />
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Draft</p>
                  <p className="text-2xl font-bold text-gray-600">{stats.draft}</p>
                </div>
                <FileText className="w-8 h-8 text-gray-600" />
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Under Review</p>
                  <p className="text-2xl font-bold text-yellow-600">{stats.underReview}</p>
                </div>
                <AlertCircle className="w-8 h-8 text-yellow-600" />
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Approved</p>
                  <p className="text-2xl font-bold text-green-600">{stats.approved}</p>
                </div>
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Superseded</p>
                  <p className="text-2xl font-bold text-red-600">{stats.superseded}</p>
                </div>
                <FileText className="w-8 h-8 text-red-600" />
              </div>
            </div>
          </div>

          {/* Filter */}
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700">Status:</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="All">All Status</option>
                <option value="Draft">Draft</option>
                <option value="Under Review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Superseded">Superseded</option>
              </select>
            </div>
          </div>

          {/* Revisions List */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-3 py-2 border-b border-gray-200 bg-gray-50">
              <h2 className="text-lg font-semibold text-gray-900">Drawing Revisions</h2>
            </div>
            <div className="divide-y divide-gray-200">
              {filteredRevisions.map((revision) => (
                <div key={revision.id} className="p-6 hover:bg-gray-50">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        {getStatusIcon(revision.status)}
                        <div>
                          <h3 className="text-lg font-semibold text-gray-900">
                            {revision.documentName} - v{revision.version}
                          </h3>
                          <p className="text-sm text-gray-600">{revision.documentNumber}</p>
                        </div>
                      </div>

                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3">
                        <div className="flex items-start gap-2">
                          <MessageSquare className="w-4 h-4 text-blue-600 mt-0.5" />
                          <div className="flex-1">
                            <p className="text-xs font-medium text-blue-900 mb-1">
                              Revision Description:
                            </p>
                            <p className="text-sm text-blue-700">{revision.changeDescription}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                        <div>
                          <p className="text-xs text-gray-500">Revision Date</p>
                          <p className="font-medium text-gray-900 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {revision.revisionDate}
                          </p>
                        </div>
                        {revision.previousVersion && (
                          <div>
                            <p className="text-xs text-gray-500">Previous Version</p>
                            <p className="font-medium text-gray-900">v{revision.previousVersion}</p>
                          </div>
                        )}
                      </div>

                      {revision.reviewedBy && (
                        <div className="mt-3 text-sm">
                          <p className="text-gray-600">
                            Reviewed by <span className="font-medium">{revision.reviewedBy}</span>
                            {revision.approvedDate && (
                              <> on {revision.approvedDate}</>
                            )}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="ml-6 flex flex-col items-end gap-3">
                      <span
                        className={`px-3 py-1 text-xs font-medium rounded-full ${getStatusColor(revision.status)}`}
                      >
                        {revision.status}
                      </span>
                      <div className="flex items-center gap-2">
                        {revision.fileUrl && (
                          <a
                            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                            title="View Drawing"
                            href={AttachmentsService.resolveUrl(revision.fileUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Eye className="w-4 h-4 text-gray-600" />
                          </a>
                        )}
                        {revision.previousVersion && (
                          <button
                            className="flex items-center gap-1 px-3 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors text-xs font-medium"
                            title="Compare Versions"
                            onClick={() => setSelectedRevision(revision)}
                          >
                            <GitCompare className="w-4 h-4" />
                            Compare
                          </button>
                        )}
                        {revision.fileUrl && (
                          <a
                            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                            title="Download"
                            href={AttachmentsService.resolveUrl(revision.fileUrl)}
                            download={revision.documentName}
                          >
                            <Download className="w-4 h-4 text-gray-600" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Comparison Modal (when selectedRevision is set) */}
          {selectedRevision && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
              <div className="bg-white rounded-lg p-3  w-full mx-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-2xl font-bold text-gray-900">Version Comparison</h2>
                  <button
                    onClick={() => setSelectedRevision(null)}
                    className="p-2 hover:bg-gray-100 rounded-lg"
                  >
                    ✕
                  </button>
                </div>

                {(() => {
                  const previous = revisions.find(
                    (r) => r.documentName === selectedRevision.documentName && r.version === selectedRevision.previousVersion,
                  );
                  return (
                    <div className="grid grid-cols-2 gap-2 mb-2">
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                        <h3 className="text-sm font-semibold text-red-900 mb-2">
                          Previous Version (v{selectedRevision.previousVersion})
                        </h3>
                        <p className="text-xs text-red-700">{previous?.changeDescription || 'No review comments'}</p>
                        {previous?.fileUrl && (
                          <a className="text-xs text-red-800 underline" href={AttachmentsService.resolveUrl(previous.fileUrl)} target="_blank" rel="noopener noreferrer">Open file</a>
                        )}
                      </div>
                      <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                        <h3 className="text-sm font-semibold text-green-900 mb-2">
                          Current Version (v{selectedRevision.version})
                        </h3>
                        <p className="text-xs text-green-700">{selectedRevision.changeDescription || 'No review comments'}</p>
                        {selectedRevision.fileUrl && (
                          <a className="text-xs text-green-800 underline" href={AttachmentsService.resolveUrl(selectedRevision.fileUrl)} target="_blank" rel="noopener noreferrer">Open file</a>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    onClick={() => setSelectedRevision(null)}
                    className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                  >
                    Close
                  </button>
                  {selectedRevision.status === 'Under Review' && (
                    <button
                      onClick={async () => {
                        try {
                          await projectManagementService.approveDrawingRevision(selectedRevision.id);
                          setRevisions((prev) => prev.map((r) => (r.id === selectedRevision.id ? { ...r, status: 'Approved' } : r)));
                          toast({ title: "Revision Approved", description: `${selectedRevision.documentName} v${selectedRevision.version}` });
                          setSelectedRevision(null);
                        } catch (error: any) {
                          toast({ variant: "destructive", title: "Error", description: error?.message || 'Could not approve the revision.' });
                        }
                      }}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                    >
                      Approve Revision
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
              <div>
                <h3 className="text-sm font-medium text-blue-900">About Drawing Revisions</h3>
                <p className="text-sm text-blue-700 mt-1">
                  Step 2.6: Track all drawing revisions made based on site measurements and client
                  feedback. Compare versions to review changes before approval. Maintains complete
                  revision history with change descriptions.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
