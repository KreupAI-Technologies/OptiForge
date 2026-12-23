import { Button } from '@/components/ui/button';
import { useRef, useState } from 'react';
import { AttachmentsService } from '@/services/attachments.service';
import { X, FileSearch, Share2, Edit, CheckCircle2 } from 'lucide-react';
import { openUrl } from '@/lib/safe-url';

export function UploadDocumentModal({ isOpen, onClose, onUpload, projects }: any) {
  const [data, setData] = useState({ name: '', category: 'Contract', projectId: '', file: null as File | null });
  const fileInput = useRef<HTMLInputElement>(null);
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Upload Document</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3 space-y-2"><div><label className="block text-sm font-medium mb-1">Document Name</label><input type="text" value={data.name} onChange={(e) => setData({ ...data, name: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div><label className="block text-sm font-medium mb-1">Category</label><select value={data.category} onChange={(e) => setData({ ...data, category: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option>Contract</option><option>Drawing</option><option>Report</option><option>Certificate</option><option>Confirmation</option></select></div>{Array.isArray(projects) && projects.length > 0 && (<div><label className="block text-sm font-medium mb-1">Project</label><select value={data.projectId} onChange={(e) => setData({ ...data, projectId: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="">No project</option>{projects.map((p: any) => (<option key={p.id} value={p.id}>{p.name}</option>))}</select></div>)}<div className="border-2 border-dashed rounded-lg p-3 text-center"><input ref={fileInput} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0] ?? null; setData((d) => ({ ...d, file: f, name: d.name || (f ? (f.name ?? '').replace(/\.[^.]+$/, '') : '') })); }} /><Button onClick={() => fileInput.current?.click()}>Choose File</Button><p className="text-sm text-gray-600 mt-2">{data.file ? `${data.file.name} (${(data.file.size / 1024 / 1024).toFixed(2)} MB)` : 'No file chosen'}</p></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onUpload(data)} disabled={!data.file || !data.name}>Upload</Button></div></div></div>);
}

export function EditDocumentModal({ isOpen, onClose, onEdit, doc }: any) {
  const [data, setData] = useState({ name: '', tags: '' });
  const [forId, setForId] = useState<string | null>(null);
  if (doc && doc.id !== forId) {
    setForId(doc.id);
    setData({ name: doc.documentName || doc.name || '', tags: Array.isArray(doc.tags) ? (doc.tags ?? []).join(', ') : doc.tags || '' });
  }
  if (!isOpen || !doc) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Edit Document</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3 space-y-2"><div><label className="block text-sm font-medium mb-1">Name</label><input type="text" value={data.name} onChange={(e) => setData({ ...data, name: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div><label className="block text-sm font-medium mb-1">Tags</label><input type="text" value={data.tags} onChange={(e) => setData({ ...data, tags: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onEdit(data)}>Save</Button></div></div></div>);
}

export function ShareDocumentModal({ isOpen, onClose, onShare, doc }: any) {
  const [email, setEmail] = useState('');
  if (!isOpen || !doc) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Share Document</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Share with</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="email@example.com" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onShare({ email })}>Share</Button></div></div></div>);
}

export function MoveDocumentModal({ isOpen, onClose, onMove, doc }: any) {
  const [folder, setFolder] = useState('');
  if (!isOpen || !doc) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Move Document</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Move to Folder</label><input type="text" value={folder} onChange={(e) => setFolder(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onMove({ folder })}>Move</Button></div></div></div>);
}

export function CreateFolderModal({ isOpen, onClose, onCreate }: any) {
  const [name, setName] = useState('');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Create Folder</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Folder Name</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onCreate({ name })}>Create</Button></div></div></div>);
}

export function SetPermissionsModal({ isOpen, onClose, onSet, doc }: any) {
  const [permissions, setPermissions] = useState({ view: true, edit: false, delete: false });
  if (!isOpen || !doc) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Set Permissions</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3 space-y-3"><label className="flex items-center"><input type="checkbox" checked={permissions.view} onChange={(e) => setPermissions({ ...permissions, view: e.target.checked })} className="mr-2" /><span>View</span></label><label className="flex items-center"><input type="checkbox" checked={permissions.edit} onChange={(e) => setPermissions({ ...permissions, edit: e.target.checked })} className="mr-2" /><span>Edit</span></label><label className="flex items-center"><input type="checkbox" checked={permissions.delete} onChange={(e) => setPermissions({ ...permissions, delete: e.target.checked })} className="mr-2" /><span>Delete</span></label></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onSet(permissions)}>Save</Button></div></div></div>);
}

export function VersionHistoryModal({ isOpen, onClose, doc }: any) {
  if (!isOpen || !doc) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-3xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Version History</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-600">Version history for {doc.name}</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button onClick={onClose}>Close</Button></div></div></div>);
}

export function BulkDownloadModal({ isOpen, onClose, onDownload, selectedDocs }: any) {
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Bulk Download</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-700">Download {selectedDocs?.length || 0} documents as ZIP?</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onDownload()}>Download</Button></div></div></div>);
}

export function FilterDocumentsModal({ isOpen, onClose, onApply }: any) {
  const [filters, setFilters] = useState({ category: 'all', dateRange: 'all' });
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Filter Documents</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><div className="grid grid-cols-2 gap-2"><div><label className="block text-sm font-medium mb-1">Category</label><select value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="all">All</option><option>Contract</option><option>Drawing</option><option>Confirmation</option></select></div><div><label className="block text-sm font-medium mb-1">Date Range</label><select value={filters.dateRange} onChange={(e) => setFilters({ ...filters, dateRange: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option value="all">All</option><option>This Week</option><option>This Month</option></select></div></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onApply(filters)}>Apply</Button></div></div></div>);
}

export function SearchDocumentsModal({ isOpen, onClose, onSearch }: any) {
  const [query, setQuery] = useState('');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Search Documents</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><input type="text" value={query} onChange={(e) => setQuery(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="Search documents..." /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onSearch({ query })}>Search</Button></div></div></div>);
}

export function TagDocumentsModal({ isOpen, onClose, onTag, selectedDocs }: any) {
  const [tags, setTags] = useState('');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Tag Documents</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-sm text-gray-600 mb-2">Tagging {selectedDocs?.length || 0} documents</p><label className="block text-sm font-medium mb-2">Tags (comma-separated)</label><input type="text" value={tags} onChange={(e) => setTags(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onTag({ tags })}>Tag</Button></div></div></div>);
}

export function DeleteDocumentModal({ isOpen, onClose, onDelete, doc }: any) {
  if (!isOpen || !doc) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Delete Document</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><p className="text-gray-700">Are you sure you want to delete {doc.name}?</p><p className="text-sm text-red-600 mt-2">This action cannot be undone.</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="destructive" onClick={() => onDelete()}>Delete</Button></div></div></div>);
}

export function PreviewDocumentModal({ isOpen, onClose, doc, onShare, onEdit }: any) {
  if (!isOpen || !doc) return null;
  const fileUrl = doc.attachmentId ? AttachmentsService.downloadUrl(doc.attachmentId) : null;
  const download = () => {
    if (!fileUrl) return;
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = doc.documentName || doc.name || 'document';
    link.click();
  };
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center shrink-0 bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900 leading-tight">{doc.documentName || doc.name}</h2>
              <p className="text-gray-600 text-xs">{doc.documentNumber} • Version {doc.version || '1.0'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
            <X className="h-4 w-4 text-gray-900" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Main Preview Area */}
          <div className="flex-1 bg-gray-100 overflow-y-auto p-3 flex items-center justify-center">
            <div className="bg-white w-full max-w-[800px] aspect-[1/1.41] flex flex-col items-center justify-center rounded-lg border border-gray-200 p-3 text-center">
              <FileSearch className="w-4 h-4 text-gray-700 mb-3" />
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Attachment Preview</h3>
              <p className="text-gray-500 max-w-sm">{fileUrl ? `Open ${doc.documentName || doc.name} in a new tab to view it, or download the original file.` : 'No file has been uploaded for this document yet.'}</p>
              <div className="mt-3 flex gap-3">
                <Button onClick={download} disabled={!fileUrl}>Download Original</Button>
                <Button variant="outline" onClick={() => fileUrl && openUrl(fileUrl, '_blank', 'noopener')} disabled={!fileUrl}>Open in New Tab</Button>
              </div>
            </div>
          </div>

          {/* Metadata Sidebar */}
          <div className="w-72 bg-white border-l border-gray-200 p-3 flex flex-col gap-3 overflow-y-auto">
            <div>
              <h4 className="text-sm font-semibold text-gray-600 mb-2">Document Details</h4>
              <div className="space-y-2">
                <div className="flex justify-between items-start">
                  <span className="text-xs text-gray-500">Category</span>
                  <span className="text-xs font-semibold text-gray-900 bg-gray-100 px-2 py-0.5 rounded">{doc.category}</span>
                </div>
                <div className="flex justify-between items-start">
                  <span className="text-xs text-gray-500">Project</span>
                  <span className="text-xs font-semibold text-gray-900 text-right">{doc.projectName}</span>
                </div>
                <div className="flex justify-between items-start">
                  <span className="text-xs text-gray-500">Uploaded At</span>
                  <span className="text-xs font-semibold text-gray-900">{doc.uploadDate}</span>
                </div>
                <div className="flex justify-between items-start">
                  <span className="text-xs text-gray-500">Uploaded By</span>
                  <span className="text-xs font-semibold text-gray-900">{doc.uploadedBy}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100">
              <h4 className="text-sm font-semibold text-gray-600 mb-2">Compliance</h4>
              <div className="flex items-center gap-2 bg-green-50 p-3 rounded-lg border border-green-100">
                <CheckCircle2 className="w-4 h-4 text-green-600" />
                <span className="text-xs font-semibold text-green-800 capitalize">{doc.accessLevel || 'Internal'} · {doc.status || 'Draft'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-gray-50 px-3 py-2 flex justify-between items-center border-t shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => onShare?.(doc)} disabled={!onShare} className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors">
              <Share2 className="w-4 h-4" />
              <span className="text-xs font-semibold">Share</span>
            </button>
            <button onClick={() => onEdit?.(doc)} disabled={!onEdit} className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors">
              <Edit className="w-4 h-4" />
              <span className="text-xs font-semibold">Edit Metadata</span>
            </button>
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Close Viewer</Button>
        </div>
      </div>
    </div>
  );
}

export function ViewDetailsModal({ isOpen, onClose, doc }: any) {
  if (!isOpen || !doc) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-3xl"><div className="bg-gray-200 px-3 py-2 flex justify-between items-center"><h2 className="text-base font-semibold text-gray-900">Document Details</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">{([['Number', doc.documentNumber], ['Name', doc.documentName || doc.name], ['Type', doc.documentType], ['Category', doc.category], ['Project', doc.projectName], ['Version', doc.version], ['Status', doc.status], ['Access', doc.accessLevel], ['Folder', doc.folder], ['Uploaded', [doc.uploadDate, doc.uploadedBy].filter(Boolean).join(' by ')], ['Approved', [doc.approvalDate, doc.approvedBy].filter(Boolean).join(' by ')], ['Size', doc.fileSize], ['Tags', Array.isArray(doc.tags) ? (doc.tags ?? []).join(', ') : doc.tags], ['Description', doc.description]] as Array<[string, unknown]>).map(([k, v]) => (<div key={k}><dt className="text-gray-500">{k}</dt><dd className="font-medium text-gray-900">{v ? String(v) : '-'}</dd></div>))}</dl></div><div className="bg-gray-50 px-3 py-2 flex justify-end border-t"><Button variant="outline" onClick={onClose}>Close</Button></div></div></div>);
}
