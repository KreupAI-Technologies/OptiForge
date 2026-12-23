'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, dateTimeText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { FileText, Upload, Download, Eye, Trash2, Folder, Search } from 'lucide-react'
import { FinanceService } from '@/services/finance.service'
import { openUrl } from '@/lib/safe-url';
import { rowMatches } from '@/lib/row-search';

interface DocumentRow {
  id: string
  name: string
  category: string
  uploadedBy: string
  uploadDate: string
  size: string
  fileUrl: string
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '-'
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${(bytes / 1024).toFixed(0)} KB`
}

export default function DocumentManagementPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [documents, setDocuments] = useState<DocumentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewDoc, setViewDoc] = useState<DocumentRow | null>(null)

  const loadDocuments = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await FinanceService.getDocuments()
      const mapped: DocumentRow[] = (data || []).map((d: any) => ({
        id: String(d.id),
        name: d.name ?? d.referenceNumber ?? 'Document',
        category: d.category ?? d.documentType ?? '-',
        uploadedBy: d.uploadedBy ?? '-',
        uploadDate: d.createdAt ?? '',
        size: typeof d.fileSize === 'number' ? formatFileSize(d.fileSize) : (d.fileSize ?? '-'),
        fileUrl: d.fileUrl ?? d.url ?? d.downloadUrl ?? '',
      }))
      setDocuments(mapped)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load documents')
      setDocuments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDocuments()
  }, [])

  const handleUpload = async (data: any) => {
    try {
      await FinanceService.createDocument(data)
      await loadDocuments()
    } catch (e) {
      console.error('Failed to upload document', e)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await FinanceService.deleteDocument(id)
      await loadDocuments()
    } catch (e) {
      console.error('Failed to delete document', e)
    }
  }

  const handleDownload = (doc: DocumentRow) => {
    if (!doc.fileUrl) return
    openUrl(doc.fileUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Document Management</h1>
            <p className="text-gray-600 mt-1">Centralized financial document repository</p>
          </div>
          <Button
            onClick={() => handleUpload({ name: 'New Document', category: 'Financial Statements' })}
          >
            <Upload />
            Upload Document
          </Button>
        </div>

        {loading && <p className="text-sm text-gray-500">Loading documents…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          {['Financial Statements', 'Tax Documents', 'Audit', 'Legal'].map((cat, idx) => (
            <div key={idx} className="bg-white rounded-lg p-3 border border-gray-200 cursor-pointer">
              <Folder className="h-5 w-5 text-orange-600 mb-2" />
              <h3 className="font-semibold text-gray-900">{cat}</h3>
              <p className="text-sm text-gray-600 mt-1">{documents.filter(d => d.category === cat).length} files</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search documents..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Document Name</th>
                <th>Category</th>
                <th>Uploaded By</th>
                <th>Upload Date</th>
                <th>Size</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && documents.length === 0 && (
                <tr><td colSpan={6} className="text-gray-500 text-center">No documents found.</td></tr>
              )}
              {documents.filter((r) => rowMatches(r, searchTerm)).map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-orange-600" />
                      <span className="font-medium text-gray-900">{doc.name}</span>
                    </div>
                  </td>
                  <td className="text-gray-900">{doc.category}</td>
                  <td className="text-gray-900">{doc.uploadedBy}</td>
                  <td className="text-gray-900">{doc.uploadDate ? dateText(doc.uploadDate, 'en-IN') : '-'}</td>
                  <td className="text-gray-900">{doc.size}</td>
                  <td>
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setViewDoc(doc)}
                      >
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownload(doc)}
                        disabled={!doc.fileUrl}
                        title={doc.fileUrl ? 'Download document' : 'No file attached'}
                      >
                        <Download />
                        <span className="text-gray-700">Download</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(doc.id)}
                      >
                        <Trash2 />
                        <span className="text-red-600">Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {viewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3"
          onClick={() => setViewDoc(null)}
        >
          <div
            className="w-full max-w-lg rounded-lg bg-white p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <h2 className="text-base font-semibold text-gray-900">Document Details</h2>
              <button onClick={() => setViewDoc(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Name</dt><dd className="font-medium text-gray-900">{viewDoc.name}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Category</dt><dd className="text-gray-900">{viewDoc.category}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Uploaded By</dt><dd className="text-gray-900">{viewDoc.uploadedBy}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Upload Date</dt><dd className="text-gray-900">{viewDoc.uploadDate ? dateTimeText(viewDoc.uploadDate, 'en-IN') : '-'}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Size</dt><dd className="text-gray-900">{viewDoc.size}</dd></div>
            </dl>
            <div className="mt-3 flex justify-end gap-2">
              {viewDoc.fileUrl && (
                <Button
                  onClick={() => handleDownload(viewDoc)}
                >
                  <Download /> Download
                </Button>
              )}
              <Button variant="outline" onClick={() => setViewDoc(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
