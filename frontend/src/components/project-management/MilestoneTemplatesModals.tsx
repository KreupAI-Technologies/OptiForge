'use client';

import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import { projectPortfolioService, type ProjectRow } from '@/services/project-portfolio.service';
import { X, Edit, Copy, Trash2, Upload } from 'lucide-react';

// ==================== 1. Create Milestone Template Modal ====================
interface CreateMilestoneTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (data: any) => void;
}

export function CreateMilestoneTemplateModal({ isOpen, onClose, onCreate }: CreateMilestoneTemplateModalProps) {
  const [formData, setFormData] = useState({
    templateName: '',
    projectType: 'Commercial Kitchen',
    description: '',
    estimatedDuration: '',
  });

  if (!isOpen) return null;

  const isValid = formData.templateName && formData.projectType && formData.description;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        {/* Header */}
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Create Milestone Template</h2>
              <p className="text-gray-600 text-sm">Define a reusable milestone set</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Template Name *</label>
            <input
              type="text"
              value={formData.templateName}
              onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
              placeholder="e.g., Commercial Kitchen - Full Installation Milestones"
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Project Type *</label>
              <select
                value={formData.projectType}
                onChange={(e) => setFormData({ ...formData, projectType: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option>Commercial Kitchen</option>
                <option>Cold Room</option>
                <option>Switchgear</option>
                <option>General</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Duration</label>
              <input
                type="text"
                value={formData.estimatedDuration}
                onChange={(e) => setFormData({ ...formData, estimatedDuration: e.target.value })}
                placeholder="e.g., 5-6 months"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Description *</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Describe the milestone template and its purpose..."
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (isValid) {
                onCreate(formData);
              }
            }}
            disabled={!isValid}
          >
            Create Template
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 2. Edit Milestone Template Modal ====================
interface EditMilestoneTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  template: any;
}

export function EditMilestoneTemplateModal({ isOpen, onClose, onSave, template }: EditMilestoneTemplateModalProps) {
  if (!isOpen || !template) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Edit Milestone Template</h2>
              <p className="text-gray-600 text-sm">{template.templateName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600">Edit template details and milestone definitions.</p>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onSave({})}
          >
            Save Changes
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 3. Duplicate Milestone Template Modal ====================
interface DuplicateMilestoneTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDuplicate: (data: any) => void;
  template: any;
}

export function DuplicateMilestoneTemplateModal({ isOpen, onClose, onDuplicate, template }: DuplicateMilestoneTemplateModalProps) {
  const [newName, setNewName] = useState('');

  if (!isOpen || !template) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Duplicate Template</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Create a copy of "{template.templateName}"</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">New Template Name</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={`${template.templateName} (Copy)`}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onDuplicate({ ...template, newName })}
            disabled={!newName}
          >
            Duplicate
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 4. Delete Milestone Template Modal ====================
interface DeleteMilestoneTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDelete: () => void;
  template: any;
}

export function DeleteMilestoneTemplateModal({ isOpen, onClose, onDelete, template }: DeleteMilestoneTemplateModalProps) {
  if (!isOpen || !template) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Delete Template</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-700 mb-2">
            Are you sure you want to delete <strong>{template.templateName}</strong>?
          </p>
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-sm text-red-800">
              <strong>Warning:</strong> This action cannot be undone. This template has been used {template.usageCount} times in projects.
            </p>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onDelete}>
            Delete Template
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 5. Manage Milestones Modal ====================
interface ManageMilestonesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  template: any;
}

export function ManageMilestonesModal({ isOpen, onClose, onSave, template }: ManageMilestonesModalProps) {
  type M = { milestoneName: string; phase: string; duration: string; order: number; criticalMilestone?: boolean; [k: string]: unknown };
  const [items, setItems] = useState<M[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  useEffect(() => {
    if (isOpen && template) {
      setItems(Array.isArray(template.milestones) ? (template.milestones ?? []).map((m: M) => ({ ...m })) : []);
      setEditing(null);
    }
  }, [isOpen, template]);
  if (!isOpen || !template) return null;

  const patch = (idx: number, change: Partial<M>) => setItems((list) => list.map((m, i) => (i === idx ? { ...m, ...change } : m)));
  const renumber = (list: M[]) => list.map((m, i) => ({ ...m, order: i + 1 }));
  const invalid = items.some((m) => !String(m.milestoneName ?? '').trim());

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Manage Milestones</h2>
              <p className="text-gray-600 text-sm">{template.templateName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="space-y-3">
            {items.length === 0 && <p className="text-sm text-gray-500">No milestones yet.</p>}
            {items.map((milestone, idx) => (
              <div key={idx} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                {editing === idx ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input autoFocus value={milestone.milestoneName} onChange={(e) => patch(idx, { milestoneName: e.target.value })} placeholder="Milestone" className="h-8 flex-1 min-w-[160px] rounded border border-gray-300 px-2 text-sm" />
                    <input value={milestone.phase ?? ''} onChange={(e) => patch(idx, { phase: e.target.value })} placeholder="Phase" className="h-8 w-32 rounded border border-gray-300 px-2 text-sm" />
                    <input value={milestone.duration ?? ''} onChange={(e) => patch(idx, { duration: e.target.value })} placeholder="e.g. 10 days" className="h-8 w-28 rounded border border-gray-300 px-2 text-sm" />
                    <label className="flex items-center gap-1 text-sm">
                      <input type="checkbox" checked={!!milestone.criticalMilestone} onChange={(e) => patch(idx, { criticalMilestone: e.target.checked })} />
                      Critical
                    </label>
                    <Button size="sm" onClick={() => setEditing(null)}>Done</Button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-cyan-600 text-white text-xs font-semibold">
                          {milestone.order}
                        </span>
                        <p className="font-medium text-gray-900">{milestone.milestoneName}</p>
                        {milestone.criticalMilestone && (
                          <span className="text-xs text-red-600 bg-red-50 px-2 py-0.5 rounded">Critical</span>
                        )}
                      </div>
                      <p className="text-sm text-gray-600">{milestone.phase} • {milestone.duration}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="icon" onClick={() => setEditing(idx)} title="Edit milestone">
                        <Edit />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setItems((list) => renumber(list.filter((_, i) => i !== idx)))} title="Remove milestone" className="text-red-700">
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-between bg-gray-50">
          <Button
            variant="outline"
            onClick={() => {
              setItems((list) => renumber([...list, { milestoneName: `Milestone ${list.length + 1}`, phase: '', duration: '7 days', order: list.length + 1 }]));
              setEditing(items.length);
            }}
          >
            + Add Milestone
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => onSave({ milestones: items })}
              disabled={invalid}
            >
              Save Changes
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== 6. View Template Details Modal ====================
interface ViewTemplateDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  template: any;
}

/** Days in a duration such as "10 days", "2 weeks" or "1 month". */
const durationDays = (d: unknown) => {
  const n = Number(String(d ?? '').match(/\d+/)?.[0] ?? 0);
  return /month/i.test(String(d)) ? n * 30 : /week/i.test(String(d)) ? n * 7 : n;
};

export function ViewTemplateDetailsModal({ isOpen, onClose, template }: ViewTemplateDetailsModalProps) {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [projectId, setProjectId] = useState('');
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  useEffect(() => {
    if (!isOpen) return;
    setResult(null);
    projectPortfolioService.list('active').then(setProjects).catch(() => setProjects([]));
  }, [isOpen]);
  if (!isOpen || !template) return null;

  /** Adds the template's milestones to the chosen project, due dates counted from its start. */
  const applyTemplate = async () => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    setApplying(true);
    setResult(null);
    try {
      let due = project.startDate ? new Date(project.startDate) : new Date();
      const list = [...(template.milestones ?? [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
      for (const m of list) {
        due = new Date(due.getTime() + durationDays(m.duration) * 86400000);
        await projectPortfolioService.addMilestone({
          projectId: project.id,
          name: m.milestoneName,
          description: [m.phase, m.criticalMilestone ? 'Critical' : ''].filter(Boolean).join(' • ') || undefined,
          dueDate: due.toISOString().slice(0, 10),
        });
      }
      setResult(`${list.length} milestones added to ${project.name}`);
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'Failed to apply the template');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">{template.templateName}</h2>
              <p className="text-gray-600 text-sm">{template.projectType}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Overview</h3>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-700">{template.description}</p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">{template.totalMilestones}</p>
                <p className="text-xs text-gray-600">Milestones</p>
              </div>
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">
                  {(template.milestones ?? []).filter((m: any) => m.criticalMilestone).length}
                </p>
                <p className="text-xs text-gray-600">Critical</p>
              </div>
              <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
                <p className="text-xl font-semibold text-gray-900">{template.usageCount}</p>
                <p className="text-xs text-gray-600">Usage Count</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3 text-center">
                <p className="text-base font-semibold text-green-600">{template.estimatedDuration}</p>
                <p className="text-xs text-gray-600">Duration</p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Milestones</h3>
              <div className="space-y-2">
                {template.milestones.slice(0, 5).map((milestone: any, idx: number) => (
                  <div key={idx} className="bg-gray-50 rounded-lg p-3 border-l-4 border-cyan-500">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-cyan-600 text-white text-xs font-semibold">
                        {milestone.order}
                      </span>
                      <p className="font-medium text-gray-900">{milestone.milestoneName}</p>
                      {milestone.criticalMilestone && (
                        <span className="text-xs text-red-600 bg-red-50 px-2 py-0.5 rounded">Critical</span>
                      )}
                    </div>
                  </div>
                ))}
                {(template.milestones ?? []).length > 5 && (
                  <p className="text-sm text-gray-500 text-center">
                    +{(template.milestones ?? []).length - 5} more milestones
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {result && <span className="text-sm text-gray-700 self-center mr-auto">{result}</span>}
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value="">Apply to project…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.projectCode ? `${p.projectCode} — ` : ''}{p.name}</option>
            ))}
          </select>
          <Button onClick={applyTemplate} disabled={!projectId || applying}>
            {applying ? 'Applying…' : 'Use Template'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 7. Export Template Modal ====================
interface ExportTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (data: any) => void;
  template: any;
}

export function ExportTemplateModal({ isOpen, onClose, onExport, template }: ExportTemplateModalProps) {
  const [format, setFormat] = useState('JSON');

  if (!isOpen || !template) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Export Template</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Export "{template.templateName}" to file</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Export Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option>JSON</option>
              <option>Excel</option>
              <option>PDF</option>
              <option>CSV</option>
            </select>
          </div>
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onExport({ format })}
          >
            Export
          </Button>
        </div>
      </div>
    </div>
  );
}

// ==================== 8. Import Template Modal ====================
interface ImportTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (data: any) => void;
}

export function ImportTemplateModal({ isOpen, onClose, onImport }: ImportTemplateModalProps) {
  const [file, setFile] = useState<File | null>(null);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Import Template</h2>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <p className="text-gray-600 mb-2">Import a milestone template from file</p>
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center">
            <Upload className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-sm text-gray-600 mb-2">Drop your file here or click to browse</p>
            <input
              type="file"
              accept=".json,.xlsx,.xls,.csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-yellow-50 file:text-yellow-700 hover:file:bg-yellow-100"
            />
          </div>
          {file && (
            <p className="text-sm text-gray-600 mt-2">Selected: {file.name}</p>
          )}
        </div>

        <div className="border-t border-gray-200 px-3 py-2 flex justify-end gap-3 bg-gray-50">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onImport({ file })}
            disabled={!file}
          >
            Import
          </Button>
        </div>
      </div>
    </div>
  );
}
