'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Users, MessageCircle, FileText, Bell, Share2, Briefcase, Target, CheckCircle,
  Search, Download, Upload, Eye, Star, DollarSign, Plus, ExternalLink,
} from 'lucide-react';
import {
  ShareForecastModal,
  RequestQuotesModal,
  CollaborateDesignModal,
  MessageSuppliersModal,
  SupplierData,
} from '@/components/procurement/SupplierCollaborationModals';
import { procurementPagesService } from '@/services/procurement-pages.service';
import {
  apiErrorMessage,
  COLLAB_PROJECT_NEXT,
  CollabProject,
  CollabProjectStatus,
  supplierCollaborationProjectService,
} from '@/services/supplier-collaboration-project.service';
import { exportToCsv } from '@/lib/export';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

interface PortalSupplier {
  id: string;
  name: string;
  code: string;
  status: string;
  category: string;
  rating: number;
  activeOrders: number;
  contact: { name: string; email: string; phone: string };
  lastActivity: string;
}

interface PortalMessage {
  id: string;
  supplierId: string;
  supplierName: string;
  type: string;
  subject: string;
  message: string;
  status: string;
  priority: string;
  createdAt: string;
}

interface PortalDocument {
  id: string;
  supplierId: string;
  supplierName: string;
  documentType: string;
  fileName: string;
  fileUrl?: string | null;
  expiryDate?: string | null;
  status: string;
  createdAt: string;
}

const STATUS_LABEL: Record<CollabProjectStatus, string> = {
  planning: 'Planning',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const money = (v: number | string | null | undefined) => {
  const n = Number(v) || 0;
  return n >= 1000 ? `${(n / 1000).toFixed(0)}K` : n.toFixed(0);
};

const SupplierCollaboration: React.FC = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedSupplier, setSelectedSupplier] = useState<PortalSupplier | null>(null);

  const [isShareForecastModalOpen, setIsShareForecastModalOpen] = useState(false);
  const [isRequestQuotesModalOpen, setIsRequestQuotesModalOpen] = useState(false);
  const [isCollaborateDesignModalOpen, setIsCollaborateDesignModalOpen] = useState(false);
  const [isMessageSuppliersModalOpen, setIsMessageSuppliersModalOpen] = useState(false);

  const [suppliers, setSuppliers] = useState<PortalSupplier[]>([]);
  const [messages, setMessages] = useState<PortalMessage[]>([]);
  const [documents, setDocuments] = useState<PortalDocument[]>([]);
  const [projects, setProjects] = useState<CollabProject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const results = await Promise.allSettled([
      procurementPagesService.getSupplierPortalSuppliers(),
      procurementPagesService.getSupplierPortalMessages(),
      procurementPagesService.getSupplierPortalDocuments(),
      supplierCollaborationProjectService.list(),
    ]);
    const [s, m, d, p] = results;
    if (s.status === 'fulfilled') setSuppliers(s.value as PortalSupplier[]);
    if (m.status === 'fulfilled') setMessages(m.value as PortalMessage[]);
    if (d.status === 'fulfilled') setDocuments(d.value as PortalDocument[]);
    if (p.status === 'fulfilled') setProjects(p.value);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (failed) setError(apiErrorMessage(failed.reason, 'Some collaboration data failed to load'));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const asModalSupplier = (s: PortalSupplier | null): SupplierData | undefined =>
    s
      ? {
          id: s.id,
          name: s.name,
          contact: s.contact?.name ?? '',
          email: s.contact?.email ?? '',
          phone: s.contact?.phone ?? '',
          status: s.status === 'active' ? 'active' : s.status === 'pending' ? 'pending' : 'inactive',
          rating: s.rating,
        }
      : undefined;

  const openFor = (s: PortalSupplier | null, open: (v: boolean) => void) => {
    setSelectedSupplier(s);
    open(true);
  };

  // Persist a collaboration action as a supplier-portal message record, then refresh.
  const persistCollaboration = async (
    type: 'rfq' | 'po' | 'invoice' | 'quality' | 'general',
    subject: string,
    data: { message?: string; notes?: string; priority?: string; suppliers?: string[] },
  ) => {
    const ids = data?.suppliers?.length ? data.suppliers : selectedSupplier ? [selectedSupplier.id] : [];
    const targets = suppliers.filter((s) => ids.includes(s.id));
    if (!targets.length) {
      setError('Pick a supplier first (use Message or Collaborate on a supplier card).');
      return;
    }
    setError(null);
    try {
      for (const target of targets) {
        await procurementPagesService.createSupplierPortalMessage({
          supplierId: target.id,
          supplierName: target.name,
          type,
          subject,
          message: data?.message || data?.notes || subject,
          priority: data?.priority || 'medium',
        });
      }
      setNotice(`Sent to ${targets.map((t) => t.name).join(', ')}.`);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to send to the supplier'));
    }
  };

  // ---- projects ----
  const [projectForm, setProjectForm] = useState<{
    open: boolean; title: string; supplierId: string; description: string; priority: 'high' | 'medium' | 'low';
    startDate: string; endDate: string; targetSavings: string; team: string;
  }>({ open: false, title: '', supplierId: '', description: '', priority: 'medium', startDate: '', endDate: '', targetSavings: '', team: '' });
  const [openProject, setOpenProject] = useState<CollabProject | null>(null);
  const [projectNote, setProjectNote] = useState('');
  const [projectProgress, setProjectProgress] = useState('');
  const [projectSavings, setProjectSavings] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const newProject = (supplierId = '') => {
    setModalError(null);
    setProjectForm({ open: true, title: '', supplierId, description: '', priority: 'medium', startDate: '', endDate: '', targetSavings: '', team: '' });
  };

  const createProject = async (input?: {
    title: string; supplierId: string; description?: string; team?: string[]; targetSavings?: number;
  }) => {
    const payload = input ?? {
      title: (projectForm.title ?? '').trim(),
      supplierId: projectForm.supplierId,
      description: (projectForm.description ?? '').trim() || undefined,
      team: (projectForm.team ?? '').split(',').map((t) => t.trim()).filter(Boolean),
      targetSavings: projectForm.targetSavings ? Number(projectForm.targetSavings) : undefined,
    };
    if (!payload.title || !payload.supplierId) {
      setModalError('Title and supplier are required.');
      return;
    }
    const supplier = suppliers.find((s) => s.id === payload.supplierId);
    setBusy(true);
    setModalError(null);
    try {
      await supplierCollaborationProjectService.create({
        ...payload,
        supplierName: supplier?.name,
        ...(input
          ? {}
          : {
              priority: projectForm.priority,
              startDate: projectForm.startDate || undefined,
              endDate: projectForm.endDate || undefined,
            }),
      });
      setProjectForm((f) => ({ ...f, open: false }));
      setNotice(`Project “${payload.title}” created.`);
      await load();
    } catch (err) {
      const msg = apiErrorMessage(err, 'Failed to create the project');
      if (input) setError(msg);
      else setModalError(msg);
    } finally {
      setBusy(false);
    }
  };

  const showProject = (p: CollabProject) => {
    setModalError(null);
    setProjectNote('');
    setProjectProgress(String(p.progress));
    setProjectSavings(p.realisedSavings != null ? String(p.realisedSavings) : '');
    setOpenProject(p);
  };

  const projectAction = async (fn: () => Promise<CollabProject>) => {
    setBusy(true);
    setModalError(null);
    try {
      const updated = await fn();
      setProjects((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      showProject(updated);
    } catch (err) {
      setModalError(apiErrorMessage(err, 'The project update failed'));
    } finally {
      setBusy(false);
    }
  };

  // ---- documents / threads ----
  const [docForm, setDocForm] = useState({ open: false, supplierId: '', documentType: '', fileName: '', fileUrl: '', expiryDate: '' });
  const [viewMessage, setViewMessage] = useState<PortalMessage | null>(null);
  const [threadSearch, setThreadSearch] = useState('');
  const [threadSupplier, setThreadSupplier] = useState('all');
  const [threadPriority, setThreadPriority] = useState('all');
  const [docSearch, setDocSearch] = useState('');
  const [docSupplier, setDocSupplier] = useState('all');
  const [docType, setDocType] = useState('all');
  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierStatus, setSupplierStatus] = useState('all');

  const saveDocument = async () => {
    const supplier = suppliers.find((s) => s.id === docForm.supplierId);
    if (!supplier || !docForm.documentType.trim() || !docForm.fileName.trim()) {
      setModalError('Supplier, document type and file name are required.');
      return;
    }
    setBusy(true);
    setModalError(null);
    try {
      await procurementPagesService.createSupplierPortalDocument({
        supplierId: supplier.id,
        supplierName: supplier.name,
        documentType: (docForm.documentType ?? '').trim(),
        fileName: (docForm.fileName ?? '').trim(),
        fileUrl: (docForm.fileUrl ?? '').trim() || undefined,
        expiryDate: docForm.expiryDate || undefined,
      });
      setDocForm((f) => ({ ...f, open: false }));
      await load();
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to save the document'));
    } finally {
      setBusy(false);
    }
  };

  const shareDocument = (doc: PortalDocument) => {
    const supplier = suppliers.find((s) => s.id === doc.supplierId) ?? null;
    setSelectedSupplier(supplier);
    void persistCollaboration('general', `Shared document: ${doc.documentType} — ${doc.fileName}`, {
      message: `Please review ${doc.fileName}${doc.fileUrl ? ` (${doc.fileUrl})` : ''}.`,
      suppliers: supplier ? [supplier.id] : [],
    });
  };

  const threads = messages.filter(
    (m) =>
      (threadSupplier === 'all' || m.supplierId === threadSupplier) &&
      (threadPriority === 'all' || m.priority === threadPriority) &&
      (!threadSearch.trim() || `${m.subject} ${m.message}`.toLowerCase().includes(threadSearch.trim().toLowerCase())),
  );
  const docs = documents.filter(
    (d) =>
      (docSupplier === 'all' || d.supplierId === docSupplier) &&
      (docType === 'all' || d.documentType === docType) &&
      (!docSearch.trim() || `${d.fileName} ${d.documentType}`.toLowerCase().includes(docSearch.trim().toLowerCase())),
  );
  const visibleSuppliers = suppliers.filter(
    (s) =>
      (supplierStatus === 'all' || s.status === supplierStatus) &&
      (!supplierSearch.trim() || (s.name ?? '').toLowerCase().includes(supplierSearch.trim().toLowerCase())),
  );

  const perSupplier = useMemo(() => {
    const m = new Map<string, { messages: number; documents: number; projects: number }>();
    const get = (id: string) => m.get(id) ?? m.set(id, { messages: 0, documents: 0, projects: 0 }).get(id)!;
    messages.forEach((x) => get(x.supplierId).messages++);
    documents.forEach((x) => get(x.supplierId).documents++);
    projects.forEach((x) => get(x.supplierId).projects++);
    return m;
  }, [messages, documents, projects]);

  const activeProjects = projects.filter((p) => ['planning', 'in_progress', 'on_hold'].includes(p.status));
  const unread = messages.filter((m) => m.status === 'unread').length;
  const collaborationValue = projects
    .filter((p) => p.status !== 'cancelled')
    .reduce((s, p) => s + (Number(p.status === 'completed' ? p.realisedSavings ?? p.targetSavings : p.targetSavings) || 0), 0);

  const activity = useMemo(
    () =>
      [
        ...messages.map((m) => ({ at: m.createdAt, icon: 'msg', text: `Message: ${m.subject}`, who: m.supplierName })),
        ...documents.map((d) => ({ at: d.createdAt, icon: 'doc', text: `Document: ${d.documentType} — ${d.fileName}`, who: d.supplierName })),
        ...projects.flatMap((p) =>
          (p.history ?? []).map((h) => ({ at: h.at, icon: 'proj', text: `${p.title}: ${STATUS_LABEL[h.to as CollabProjectStatus] ?? h.to}`, who: p.supplierName ?? '' })),
        ),
      ]
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .slice(0, 8),
    [messages, documents, projects],
  );

  const projectCard = (project: CollabProject) => (
    <div key={project.id} className="border rounded-lg p-3">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h4 className="font-semibold">{project.title}</h4>
          <p className="text-sm text-gray-600">{project.supplierName} · {project.projectNumber}</p>
        </div>
        <span className={`px-2 py-1 rounded-full text-xs ${
          project.priority === 'high' ? 'bg-red-100 text-red-800' :
          project.priority === 'medium' ? 'bg-yellow-100 text-yellow-800' :
          'bg-green-100 text-green-800'
        }`}>
          {(project.priority ?? '').toUpperCase()}
        </span>
      </div>
      {project.description && <p className="text-sm text-gray-600 mb-3">{project.description}</p>}
      <div className="mb-3">
        <div className="flex justify-between text-sm mb-1">
          <span>{STATUS_LABEL[project.status]}</span>
          <span>{project.progress}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${project.progress}%` }} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm mb-3">
        <div><span className="text-gray-600">Start:</span> <span className="ml-1">{project.startDate ?? '—'}</span></div>
        <div><span className="text-gray-600">End:</span> <span className="ml-1">{project.endDate ?? '—'}</span></div>
        <div><span className="text-gray-600">Target savings:</span> <span className="ml-1 font-semibold">{money(project.targetSavings)}</span></div>
        <div><span className="text-gray-600">Team:</span> <span className="ml-1">{(project.team ?? []).length} members</span></div>
      </div>
      <div className="flex gap-2">
        <button onClick={() => showProject(project)} className="flex-1 bg-blue-500 text-white py-2 rounded hover:bg-blue-600 text-sm">
          View Details
        </button>
        <button
          onClick={() => openFor(suppliers.find((s) => s.id === project.supplierId) ?? null, setIsMessageSuppliersModalOpen)}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded hover:bg-gray-50"
        >
          <MessageCircle className="h-4 w-4 text-gray-600" />
          <span className="text-gray-700">Message</span>
        </button>
      </div>
    </div>
  );

  const renderDashboard = () => (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white rounded-lg shadow p-3">
          <Users className="h-8 w-8 text-blue-500 mb-2" />
          <p className="text-2xl font-bold">{suppliers.filter((s) => s.status === 'active').length}</p>
          <p className="text-sm text-gray-600">Active Partners</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <Briefcase className="h-8 w-8 text-green-500" />
            <span className="text-sm text-blue-600">{activeProjects.length} active</span>
          </div>
          <p className="text-2xl font-bold">{projects.length}</p>
          <p className="text-sm text-gray-600">Joint Projects</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <MessageCircle className="h-8 w-8 text-purple-500" />
            <span className="text-sm text-orange-600">{unread} unread</span>
          </div>
          <p className="text-2xl font-bold">{messages.length}</p>
          <p className="text-sm text-gray-600">Supplier Messages</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <Target className="h-8 w-8 text-orange-500 mb-2" />
          <p className="text-2xl font-bold">{money(collaborationValue)}</p>
          <p className="text-sm text-gray-600">Project Savings (target / realised)</p>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-3">
        <h3 className="text-lg font-semibold mb-2">Recent Activity</h3>
        {activity.length === 0 ? (
          <p className="text-sm text-gray-500">No collaboration activity yet.</p>
        ) : (
          <div className="space-y-2">
            {activity.map((a, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  {a.icon === 'msg' ? <MessageCircle className="h-4 w-4 text-blue-600" /> : a.icon === 'doc' ? <FileText className="h-4 w-4 text-purple-600" /> : <CheckCircle className="h-4 w-4 text-green-600" />}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{a.text}</p>
                  <p className="text-xs text-gray-600">{a.who} · {String(a.at).slice(0, 16).replace('T', ' ')}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-lg font-semibold">Active Collaboration Projects</h3>
          <button onClick={() => newProject()} className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 flex items-center gap-2">
            <Plus className="h-4 w-4" /> New Project
          </button>
        </div>
        {activeProjects.length === 0 ? (
          <p className="text-sm text-gray-500">No active projects. Start one with “New Project”.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2">{activeProjects.map(projectCard)}</div>
        )}
        {projects.length > activeProjects.length && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-gray-600">Completed and cancelled projects ({projects.length - activeProjects.length})</summary>
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2 mt-2">
              {projects.filter((p) => !activeProjects.includes(p)).map(projectCard)}
            </div>
          </details>
        )}
      </div>
    </div>
  );

  const renderSuppliers = () => (
    <div className="space-y-3">
      <div className="bg-white rounded-lg shadow p-3">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="flex items-center border rounded-lg px-3 py-2">
              <Search className="h-4 w-4 text-gray-400 mr-2" />
              <input type="text" value={supplierSearch} onChange={(e) => setSupplierSearch(e.target.value)} placeholder="Search suppliers..." className="outline-none" />
            </div>
            <select value={supplierStatus} onChange={(e) => setSupplierStatus(e.target.value)} className="px-3 py-2 border rounded-lg">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="pending">On hold</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Blacklisted</option>
            </select>
          </div>
          <Link href="/procurement/supplier-onboarding" className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600">
            Invite Supplier
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
        {visibleSuppliers.length === 0 && <p className="text-sm text-gray-500">No suppliers match.</p>}
        {visibleSuppliers.map((supplier) => {
          const c = perSupplier.get(supplier.id) ?? { messages: 0, documents: 0, projects: 0 };
          return (
            <div key={supplier.id} className="bg-white rounded-lg shadow p-3">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h4 className="font-semibold">{supplier.name}</h4>
                  <p className="text-sm text-gray-600">{supplier.contact?.name || 'No contact'} · {supplier.contact?.email || ''}</p>
                </div>
                <span className="px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-800 capitalize">{supplier.status}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-2 text-sm">
                <div><p className="text-gray-600">Projects</p><p className="font-semibold">{c.projects}</p></div>
                <div>
                  <p className="text-gray-600">Rating</p>
                  <div className="flex items-center gap-1"><Star className="h-4 w-4 text-yellow-400 fill-current" /><span className="font-semibold">{supplier.rating}</span></div>
                </div>
                <div><p className="text-gray-600">Messages / Documents</p><p className="font-semibold">{c.messages} / {c.documents}</p></div>
                <div><p className="text-gray-600">Open orders</p><p className="font-semibold">{supplier.activeOrders}</p></div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => newProject(supplier.id)} className="flex-1 bg-blue-500 text-white py-2 rounded hover:bg-blue-600 text-sm">
                  Collaborate
                </button>
                <button onClick={() => openFor(supplier, setIsMessageSuppliersModalOpen)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded hover:bg-gray-50">
                  <MessageCircle className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Message</span>
                </button>
                <Link href={`/procurement/vendors/${supplier.id}`} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded hover:bg-gray-50">
                  <ExternalLink className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Vendor</span>
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {suppliers.length > 0 && (
        <div className="bg-white rounded-lg shadow p-3">
          <h3 className="text-lg font-semibold mb-2">Collaboration by Supplier</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={suppliers.slice(0, 12).map((s) => ({ name: (s.name ?? '').split(' ')[0], ...(perSupplier.get(s.id) ?? { messages: 0, documents: 0, projects: 0 }) }))}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="projects" fill="#10B981" name="Projects" />
              <Bar dataKey="messages" fill="#3B82F6" name="Messages" />
              <Bar dataKey="documents" fill="#F59E0B" name="Documents" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );

  const supplierOptions = (
    <>
      <option value="all">All Suppliers</option>
      {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </>
  );

  const renderCommunication = () => (
    <div className="space-y-3">
      <div className="bg-white rounded-lg shadow p-3">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-semibold">Communication Center</h3>
          <div className="flex gap-2">
            <button onClick={() => openFor(null, setIsMessageSuppliersModalOpen)} className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 flex items-center gap-2">
              <Plus className="h-4 w-4" /> New Discussion
            </button>
            <Link href="/procurement/notifications" className="inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg hover:bg-gray-50">
              <Bell className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Notifications</span>
            </Link>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b flex items-center gap-2">
          <div className="flex items-center border rounded-lg px-3 py-2 flex-1">
            <Search className="h-4 w-4 text-gray-400 mr-2" />
            <input type="text" value={threadSearch} onChange={(e) => setThreadSearch(e.target.value)} placeholder="Search discussions..." className="outline-none flex-1" />
          </div>
          <select value={threadSupplier} onChange={(e) => setThreadSupplier(e.target.value)} className="px-3 py-2 border rounded-lg">{supplierOptions}</select>
          <select value={threadPriority} onChange={(e) => setThreadPriority(e.target.value)} className="px-3 py-2 border rounded-lg">
            <option value="all">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div className="divide-y">
          {threads.length === 0 && <p className="p-4 text-sm text-gray-500">No messages.</p>}
          {threads.map((m) => (
            <div key={m.id} className="p-4 hover:bg-gray-50 flex justify-between items-start">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-semibold">{m.subject}</h4>
                  {m.status === 'unread' && <span className="bg-blue-500 text-white text-xs px-2 py-1 rounded-full">new</span>}
                  <span className="px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-800 uppercase">{m.priority}</span>
                </div>
                <p className="text-sm text-gray-600 mb-1">{m.supplierName} · {m.type}</p>
                <p className="text-sm line-clamp-2">{m.message}</p>
                <p className="text-xs text-gray-500 mt-1">{String(m.createdAt).slice(0, 16).replace('T', ' ')}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setViewMessage(m)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                  <Eye className="h-4 w-4 text-gray-600" /><span className="text-gray-700">View</span>
                </button>
                <button
                  onClick={() => openFor(suppliers.find((s) => s.id === m.supplierId) ?? null, setIsMessageSuppliersModalOpen)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                >
                  <MessageCircle className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Reply</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderDocuments = () => (
    <div className="space-y-3">
      <div className="bg-white rounded-lg shadow p-3">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-semibold">Shared Documents</h3>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setModalError(null);
                setDocForm({ open: true, supplierId: docSupplier !== 'all' ? docSupplier : '', documentType: '', fileName: '', fileUrl: '', expiryDate: '' });
              }}
              className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 flex items-center gap-2"
            >
              <Upload className="h-4 w-4" /> Add Document
            </button>
            <button
              onClick={() =>
                exportToCsv('supplier-documents.csv', docs.map((d) => ({ supplier: d.supplierName, type: d.documentType, file: d.fileName, link: d.fileUrl ?? '', expiry: d.expiryDate ?? '', status: d.status })))
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg hover:bg-gray-50"
            >
              <Download className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Export</span>
            </button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-lg shadow p-3 flex items-center gap-2">
        <div className="flex items-center border rounded-lg px-3 py-2 flex-1">
          <Search className="h-4 w-4 text-gray-400 mr-2" />
          <input type="text" value={docSearch} onChange={(e) => setDocSearch(e.target.value)} placeholder="Search documents..." className="outline-none flex-1" />
        </div>
        <select value={docSupplier} onChange={(e) => setDocSupplier(e.target.value)} className="px-3 py-2 border rounded-lg">{supplierOptions}</select>
        <select value={docType} onChange={(e) => setDocType(e.target.value)} className="px-3 py-2 border rounded-lg">
          <option value="all">All Types</option>
          {Array.from(new Set(documents.map((d) => d.documentType))).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div className="bg-white rounded-lg shadow divide-y">
        {docs.length === 0 && <p className="p-4 text-sm text-gray-500">No documents.</p>}
        {docs.map((doc) => (
          <div key={doc.id} className="p-4 hover:bg-gray-50 flex justify-between items-start">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center"><FileText className="h-5 w-5 text-blue-600" /></div>
              <div>
                <h4 className="font-semibold">{doc.fileName}</h4>
                <p className="text-sm text-gray-600 mb-1">{doc.supplierName}</p>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <span>Type: {doc.documentType}</span>
                  <span>Added: {String(doc.createdAt).slice(0, 10)}</span>
                  {doc.expiryDate && <span>Expires: {String(doc.expiryDate).slice(0, 10)}</span>}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-800 uppercase">{doc.status}</span>
              {doc.fileUrl && (
                <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                  <Eye className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Open</span>
                </a>
              )}
              <button onClick={() => shareDocument(doc)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                <Share2 className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Share</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

  return (
    <div className="p-6">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold mb-2">Supplier Collaboration Portal</h2>
          <p className="text-gray-600">Joint projects, messages and shared documents with your suppliers</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setIsShareForecastModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition">
            <Share2 className="w-4 h-4" /> Share Forecast
          </button>
          <button onClick={() => setIsRequestQuotesModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition">
            <DollarSign className="w-4 h-4" /> Request Quotes
          </button>
          <button onClick={() => setIsCollaborateDesignModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition">
            <Users className="w-4 h-4" /> Collaborate
          </button>
          <button onClick={() => setIsMessageSuppliersModalOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
            <MessageCircle className="w-4 h-4" /> Message
          </button>
        </div>
      </div>

      {error && <div className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>}
      {notice && <div className="mb-3 text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">{notice}</div>}
      {selectedSupplier && (
        <div className="mb-3 text-sm text-gray-700">
          Working with <span className="font-semibold">{selectedSupplier.name}</span>{' '}
          <button onClick={() => setSelectedSupplier(null)} className="text-blue-600 hover:underline">clear</button>
        </div>
      )}

      <div className="flex gap-1 mb-3 border-b">
        {['dashboard', 'suppliers', 'communication', 'documents'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 font-medium capitalize transition-colors ${activeTab === tab ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-600 hover:text-gray-800'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && renderDashboard()}
      {activeTab === 'suppliers' && renderSuppliers()}
      {activeTab === 'communication' && renderCommunication()}
      {activeTab === 'documents' && renderDocuments()}

      {/* New project */}
      {projectForm.open && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setProjectForm((f) => ({ ...f, open: false }))}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">New Collaboration Project</h3>
            {modalError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{modalError}</div>}
            <input className={inputCls} placeholder="Title *" value={projectForm.title} onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })} />
            <select className={inputCls} value={projectForm.supplierId} onChange={(e) => setProjectForm({ ...projectForm, supplierId: e.target.value })}>
              <option value="">Supplier *</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <textarea rows={2} className={inputCls} placeholder="Description / objective" value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className={inputCls} value={projectForm.priority} onChange={(e) => setProjectForm({ ...projectForm, priority: e.target.value as 'high' | 'medium' | 'low' })}>
                <option value="high">High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </select>
              <input type="number" min={0} className={inputCls} placeholder="Target savings" value={projectForm.targetSavings} onChange={(e) => setProjectForm({ ...projectForm, targetSavings: e.target.value })} />
              <label className="text-sm text-gray-600">Start<input type="date" className={inputCls} value={projectForm.startDate} onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })} /></label>
              <label className="text-sm text-gray-600">End<input type="date" className={inputCls} value={projectForm.endDate} onChange={(e) => setProjectForm({ ...projectForm, endDate: e.target.value })} /></label>
            </div>
            <input className={inputCls} placeholder="Team (comma separated)" value={projectForm.team} onChange={(e) => setProjectForm({ ...projectForm, team: e.target.value })} />
            <div className="flex justify-end gap-2">
              <button onClick={() => setProjectForm((f) => ({ ...f, open: false }))} className="px-4 py-2 border rounded-lg">Cancel</button>
              <button onClick={() => createProject()} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">{busy ? 'Creating…' : 'Create Project'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Project details */}
      {openProject && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setOpenProject(null)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">{openProject.projectNumber} — {openProject.title}</h3>
            {modalError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{modalError}</div>}
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><span className="text-gray-500">Supplier:</span> {openProject.supplierName}</div>
              <div><span className="text-gray-500">Status:</span> {STATUS_LABEL[openProject.status]}</div>
              <div><span className="text-gray-500">Dates:</span> {openProject.startDate ?? '—'} → {openProject.endDate ?? '—'}</div>
              <div><span className="text-gray-500">Team:</span> {(openProject.team ?? []).join(', ') || '—'}</div>
              <div><span className="text-gray-500">Target savings:</span> {money(openProject.targetSavings)}</div>
              <div><span className="text-gray-500">Realised savings:</span> {openProject.realisedSavings != null ? money(openProject.realisedSavings) : '—'}</div>
              {openProject.description && <div className="col-span-2">{openProject.description}</div>}
            </div>
            {COLLAB_PROJECT_NEXT[openProject.status].length > 0 && (
              <div className="grid grid-cols-3 gap-2 items-end">
                <label className="text-sm text-gray-600">Progress %
                  <input type="number" min={0} max={100} className={inputCls} value={projectProgress} onChange={(e) => setProjectProgress(e.target.value)} />
                </label>
                <button
                  disabled={busy || projectProgress === ''}
                  onClick={() => projectAction(() => supplierCollaborationProjectService.update(openProject.id, { progress: Number(projectProgress) }))}
                  className="px-3 py-2 border rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
                >
                  Save Progress
                </button>
                <label className="text-sm text-gray-600">Realised savings (on completion)
                  <input type="number" min={0} className={inputCls} value={projectSavings} onChange={(e) => setProjectSavings(e.target.value)} />
                </label>
                <label className="col-span-3 text-sm text-gray-600">Note (needed to cancel)
                  <input className={inputCls} value={projectNote} onChange={(e) => setProjectNote(e.target.value)} />
                </label>
              </div>
            )}
            {openProject.history?.length > 0 && (
              <ul className="text-sm text-gray-700 space-y-1 border-t pt-2">
                {(openProject.history ?? []).map((h, i) => (
                  <li key={i}>{String(h.at).slice(0, 16).replace('T', ' ')} — {STATUS_LABEL[h.to as CollabProjectStatus] ?? h.to}{h.by ? ` by ${h.by}` : ''}{h.notes ? `: ${h.notes}` : ''}</li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => setOpenProject(null)} className="px-4 py-2 border rounded-lg">Close</button>
              {COLLAB_PROJECT_NEXT[openProject.status].map((st) => (
                <button
                  key={st}
                  disabled={busy}
                  onClick={() =>
                    projectAction(() =>
                      supplierCollaborationProjectService.changeStatus(openProject.id, {
                        status: st,
                        notes: projectNote.trim() || undefined,
                        realisedSavings: st === 'completed' && projectSavings !== '' ? Number(projectSavings) : undefined,
                      }),
                    )
                  }
                  className={`px-4 py-2 rounded-lg text-white text-sm disabled:opacity-50 ${st === 'cancelled' ? 'bg-gray-600' : st === 'completed' ? 'bg-green-600' : 'bg-blue-600'}`}
                >
                  {st === 'in_progress' ? (openProject.status === 'on_hold' ? 'Resume' : 'Start') : st === 'on_hold' ? 'Put on Hold' : st === 'completed' ? 'Complete' : 'Cancel Project'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Document */}
      {docForm.open && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setDocForm((f) => ({ ...f, open: false }))}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">Add Shared Document</h3>
            {modalError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{modalError}</div>}
            <select className={inputCls} value={docForm.supplierId} onChange={(e) => setDocForm({ ...docForm, supplierId: e.target.value })}>
              <option value="">Supplier *</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input className={inputCls} placeholder="Document type * (e.g. Specification)" value={docForm.documentType} onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })} />
            <input className={inputCls} placeholder="File name *" value={docForm.fileName} onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })} />
            <input className={inputCls} placeholder="Link to the file" value={docForm.fileUrl} onChange={(e) => setDocForm({ ...docForm, fileUrl: e.target.value })} />
            <label className="block text-sm text-gray-600">Expiry date<input type="date" className={inputCls} value={docForm.expiryDate} onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })} /></label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDocForm((f) => ({ ...f, open: false }))} className="px-4 py-2 border rounded-lg">Cancel</button>
              <button onClick={saveDocument} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Message */}
      {viewMessage && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setViewMessage(null)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">{viewMessage.subject}</h3>
            <p className="text-sm text-gray-600">{viewMessage.supplierName} · {viewMessage.type} · {String(viewMessage.createdAt).slice(0, 16).replace('T', ' ')}</p>
            <p className="text-sm whitespace-pre-line">{viewMessage.message}</p>
            <div className="flex justify-end"><button onClick={() => setViewMessage(null)} className="px-4 py-2 border rounded-lg">Close</button></div>
          </div>
        </div>
      )}

      <ShareForecastModal
        isOpen={isShareForecastModalOpen}
        onClose={() => setIsShareForecastModalOpen(false)}
        supplier={asModalSupplier(selectedSupplier)}
        onSubmit={(data) => {
          void persistCollaboration('rfq', `Demand forecast shared (${data?.period ?? ''})`, data);
          setIsShareForecastModalOpen(false);
        }}
      />
      <RequestQuotesModal
        isOpen={isRequestQuotesModalOpen}
        onClose={() => setIsRequestQuotesModalOpen(false)}
        supplier={asModalSupplier(selectedSupplier)}
        onSubmit={(data) => {
          void persistCollaboration('rfq', data?.title ? `Quote request: ${data.title}` : 'Quote request', data);
          setIsRequestQuotesModalOpen(false);
        }}
      />
      <CollaborateDesignModal
        isOpen={isCollaborateDesignModalOpen}
        onClose={() => setIsCollaborateDesignModalOpen(false)}
        supplier={asModalSupplier(selectedSupplier)}
        onSubmit={(data) => {
          setIsCollaborateDesignModalOpen(false);
          const supplierId = data?.supplier ?? selectedSupplier?.id;
          if (!supplierId) {
            setError('Pick a supplier first (use Collaborate on a supplier card).');
            return;
          }
          void createProject({
            title: data?.title || 'Design collaboration',
            supplierId,
            description: [data?.description, data?.objectives].filter(Boolean).join('\n') || undefined,
            team: Array.isArray(data?.teamMembers) ? data.teamMembers : undefined,
            targetSavings: Number(data?.budget) || undefined,
          });
        }}
      />
      <MessageSuppliersModal
        isOpen={isMessageSuppliersModalOpen}
        onClose={() => setIsMessageSuppliersModalOpen(false)}
        supplier={asModalSupplier(selectedSupplier)}
        onSubmit={(data) => {
          void persistCollaboration('general', data?.subject ?? 'Message to supplier', data);
          setIsMessageSuppliersModalOpen(false);
        }}
      />
    </div>
  );
};

export default SupplierCollaboration;
