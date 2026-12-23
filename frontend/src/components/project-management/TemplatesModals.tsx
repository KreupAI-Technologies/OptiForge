'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { X, Plus, Edit, Copy, Trash2, Star, FileText, Settings, Share2, Archive } from 'lucide-react';

// Modal 1: Create Template Modal (Blue Gradient)
interface CreateTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (data: any) => void;
}

export function CreateTemplateModal({ isOpen, onClose, onCreate }: CreateTemplateModalProps) {
  const [formData, setFormData] = useState({
    templateName: '',
    projectType: 'Commercial Kitchen',
    category: 'Standard',
    complexity: 'Medium',
    description: '',
    estimatedDuration: '',
    estimatedBudget: '',
  });

  if (!isOpen) return null;

  const isValid = formData.templateName && formData.description && formData.estimatedDuration && formData.estimatedBudget;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3">
            <Plus className="h-4 w-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Create New Template</h2>
          </div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Template Name *</label>
            <input type="text" value={formData.templateName} onChange={(e) => setFormData({ ...formData, templateName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="e.g., Commercial Kitchen - Full Installation" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Project Type *</label>
              <select value={formData.projectType} onChange={(e) => setFormData({ ...formData, projectType: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option>Commercial Kitchen</option>
                <option>Cold Room</option>
                <option>Switchgear</option>
                <option>Industrial Kitchen</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Category *</label>
              <select value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option>Standard</option>
                <option>Custom</option>
                <option>Industry</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Complexity *</label>
            <select value={formData.complexity} onChange={(e) => setFormData({ ...formData, complexity: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option>Simple</option>
              <option>Medium</option>
              <option>Complex</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Description *</label>
            <textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={3} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" placeholder="Describe the template purpose..." />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Duration *</label>
              <input type="text" value={formData.estimatedDuration} onChange={(e) => setFormData({ ...formData, estimatedDuration: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="e.g., 3-4 months" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Budget *</label>
              <input type="text" value={formData.estimatedBudget} onChange={(e) => setFormData({ ...formData, estimatedBudget: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="e.g., ₹50L - ₹1Cr" />
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onCreate(formData)} disabled={!isValid}>Create Template</Button>
        </div>
      </div>
    </div>
  );
}

// Remaining 9 modals (compact implementations)
interface EditTemplateModalProps { isOpen: boolean; onClose: () => void; onUpdate: (data: any) => void; template: any; }
export function EditTemplateModal({ isOpen, onClose, onUpdate, template }: EditTemplateModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><Edit className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Edit Template</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3"><p className="text-gray-700">Editing: {template?.templateName}</p></div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onUpdate({})}>Save Changes</Button>
        </div>
      </div>
    </div>
  );
}

interface DuplicateTemplateModalProps { isOpen: boolean; onClose: () => void; onDuplicate: (data: any) => void; template: any; }
export function DuplicateTemplateModal({ isOpen, onClose, onDuplicate, template }: DuplicateTemplateModalProps) {
  const [newName, setNewName] = useState('');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><Copy className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Duplicate Template</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <label className="block text-sm font-medium text-gray-700 mb-2">New Template Name</label>
          <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder={`Copy of ${template?.templateName}`} />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onDuplicate({ newName })}>Duplicate</Button>
        </div>
      </div>
    </div>
  );
}

interface DeleteTemplateModalProps { isOpen: boolean; onClose: () => void; onDelete: () => void; template: any; }
export function DeleteTemplateModal({ isOpen, onClose, onDelete, template }: DeleteTemplateModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><Trash2 className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Delete Template</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <p className="text-gray-700">Are you sure you want to delete "{template?.templateName}"? This action cannot be undone.</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={onDelete}>Delete</Button>
        </div>
      </div>
    </div>
  );
}

interface TemplateSettingsModalProps { isOpen: boolean; onClose: () => void; onSave: (data: any) => void; template: any; }
export function TemplateSettingsModal({ isOpen, onClose, onSave, template }: TemplateSettingsModalProps) {
  const [settings, setSettings] = useState({
    budgetApprovalRequired: true,
    qualityChecksRequired: true,
    riskAssessmentRequired: false,
    documentationMandatory: true,
  });
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><Settings className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Template Settings</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-3">
          {Object.entries(settings).map(([key, value]) => (
            <label key={key} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <span className="text-sm font-medium text-gray-900">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
              <input type="checkbox" checked={value} onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })} className="rounded" />
            </label>
          ))}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(settings)}>Save Settings</Button>
        </div>
      </div>
    </div>
  );
}

interface ShareTemplateModalProps { isOpen: boolean; onClose: () => void; onShare: (data: any) => void; template: any; }
export function ShareTemplateModal({ isOpen, onClose, onShare, template }: ShareTemplateModalProps) {
  const [shareWith, setShareWith] = useState('team');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><Share2 className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Share Template</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <label className="block text-sm font-medium text-gray-700 mb-2">Share With</label>
          <select value={shareWith} onChange={(e) => setShareWith(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="team">My Team</option>
            <option value="department">My Department</option>
            <option value="organization">Entire Organization</option>
          </select>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onShare({ shareWith })}>Share</Button>
        </div>
      </div>
    </div>
  );
}

interface ExportTemplateModalProps { isOpen: boolean; onClose: () => void; onExport: (data: any) => void; template: any; }
export function ExportTemplateModal({ isOpen, onClose, onExport, template }: ExportTemplateModalProps) {
  const [format, setFormat] = useState('json');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><FileText className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Export Template</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <label className="block text-sm font-medium text-gray-700 mb-2">Export Format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="json">JSON (can be imported back)</option>
            <option value="csv">CSV</option>
          </select>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onExport({ format })}>Export</Button>
        </div>
      </div>
    </div>
  );
}

interface ImportTemplateModalProps { isOpen: boolean; onClose: () => void; onImport: (file: File | null) => void; }
export function ImportTemplateModal({ isOpen, onClose, onImport }: ImportTemplateModalProps) {
  const [file, setFile] = useState<File | null>(null);
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><FileText className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Import Template</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} accept=".json,application/json" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          {file && <p className="text-sm text-green-600 mt-2">Selected: {file.name}</p>}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onImport(file)} disabled={!file}>Import</Button>
        </div>
      </div>
    </div>
  );
}

interface ArchiveTemplateModalProps { isOpen: boolean; onClose: () => void; onArchive: () => void; template: any; }
export function ArchiveTemplateModal({ isOpen, onClose, onArchive, template }: ArchiveTemplateModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="bg-gray-200 px-3 py-2 flex items-center justify-between">
          <div className="flex items-center space-x-3"><Archive className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Archive Template</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <p className="text-gray-700">Archive "{template?.templateName}"? You can restore it later.</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="outline" onClick={onArchive}>Archive</Button>
        </div>
      </div>
    </div>
  );
}

interface FavoriteTemplateModalProps { isOpen: boolean; onClose: () => void; onToggleFavorite: () => void; template: any; }
export function FavoriteTemplateModal({ isOpen, onClose, onToggleFavorite, template }: FavoriteTemplateModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center space-x-3"><Star className="h-4 w-4 text-gray-900" /><h2 className="text-base font-semibold text-gray-900">Manage Favorite</h2></div>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <p className="text-gray-700">{template?.isFavorite ? 'Remove from' : 'Add to'} favorites: "{template?.templateName}"</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={onToggleFavorite}>{template?.isFavorite ? 'Remove' : 'Add'}</Button>
        </div>
      </div>
    </div>
  );
}
