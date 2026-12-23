'use client';

import { Button } from '@/components/ui/button';
import { dateText, dateTimeText } from '@/lib/date-text';
import React, { useState } from 'react';
import {
  FileText,
  Download,
  Eye,
  Edit,
  Trash2,
  Copy,
  Send,
  Save,
  Plus,
  Image,
  Code,
  Type,
  Table,
  List,
  CheckSquare,
  DollarSign,
  Calendar,
  User,
  Mail,
  Phone,
  Building2,
  Package,
  Sparkles,
  Wand2,
  FileUp,
  Printer,
  Share2,
  Clock,
  Star,
  Filter,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export type DocumentType = 'quote' | 'proposal' | 'contract' | 'invoice' | 'sow' | 'custom';
export type TemplateStatus = 'active' | 'draft' | 'archived';
export type FieldType = 'text' | 'number' | 'date' | 'currency' | 'list' | 'table' | 'image' | 'signature';

export interface TemplateField {
  id: string;
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  defaultValue?: any;
  placeholder?: string;
  options?: string[]; // for list type
  formula?: string; // for calculated fields
}

export interface DocumentTemplate {
  id: string;
  name: string;
  description: string;
  type: DocumentType;
  status: TemplateStatus;
  thumbnail?: string;
  fields: TemplateField[];
  sections: {
    id: string;
    title: string;
    content: string;
    order: number;
    editable: boolean;
  }[];
  /** Free-form body with {{placeholder}} tokens. */
  content?: string;
  headerLogo?: string;
  footerText?: string;
  createdBy: string;
  createdAt: string;
  lastModified: string;
  usageCount: number;
  version: string;
}

export interface GeneratedDocument {
  id: string;
  templateId: string;
  templateName: string;
  documentType: DocumentType;
  title: string;
  customer: {
    name: string;
    email: string;
    company: string;
  };
  data: { [key: string]: any };
  status: 'draft' | 'sent' | 'viewed' | 'signed' | 'expired';
  createdBy: string;
  createdAt: string;
  sentAt?: string;
  viewedAt?: string;
  signedAt?: string;
  expiresAt?: string;
  downloadUrl?: string;
  pdfUrl?: string;
}

export interface DocumentGeneratorProps {
  templates: DocumentTemplate[];
  documents: GeneratedDocument[];
  onCreateTemplate?: () => void;
  onEditTemplate?: (templateId: string) => void;
  onDeleteTemplate?: (templateId: string) => void;
  onDuplicateTemplate?: (templateId: string) => void;
  onGenerateDocument?: (templateId: string) => void;
  onViewDocument?: (documentId: string) => void;
  onDownloadDocument?: (documentId: string) => void;
  onSendDocument?: (documentId: string) => void;
  onPreviewTemplate?: (templateId: string) => void;
  className?: string;
}

export const DocumentGenerator: React.FC<DocumentGeneratorProps> = ({
  templates,
  documents,
  onCreateTemplate,
  onEditTemplate,
  onDeleteTemplate,
  onDuplicateTemplate,
  onGenerateDocument,
  onViewDocument,
  onDownloadDocument,
  onSendDocument,
  onPreviewTemplate,
  className = '',
}) => {
  const [activeTab, setActiveTab] = useState<'templates' | 'documents'>('templates');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedDocs, setExpandedDocs] = useState<Set<string>>(new Set());

  const getDocTypeConfig = (type: DocumentType) => {
    switch (type) {
      case 'quote':
        return { icon: DollarSign, color: 'text-blue-600', bg: 'bg-blue-50', label: 'Quote' };
      case 'proposal':
        return { icon: FileText, color: 'text-purple-600', bg: 'bg-purple-50', label: 'Proposal' };
      case 'contract':
        return { icon: FileText, color: 'text-green-600', bg: 'bg-green-50', label: 'Contract' };
      case 'invoice':
        return { icon: DollarSign, color: 'text-orange-600', bg: 'bg-orange-50', label: 'Invoice' };
      case 'sow':
        return { icon: List, color: 'text-indigo-600', bg: 'bg-indigo-50', label: 'SOW' };
      case 'custom':
        return { icon: FileText, color: 'text-gray-600', bg: 'bg-gray-50', label: 'Custom' };
    }
  };

  const getStatusConfig = (status: TemplateStatus | string) => {
    switch (status) {
      case 'active':
        return { color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200', label: 'Active' };
      case 'draft':
        return { color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-200', label: 'Draft' };
      case 'archived':
        return { color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-200', label: 'Archived' };
      case 'sent':
        return { color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200', label: 'Sent' };
      case 'viewed':
        return { color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-200', label: 'Viewed' };
      case 'signed':
        return { color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200', label: 'Signed' };
      case 'expired':
        return { color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', label: 'Expired' };
      default:
        return { color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-200', label: status };
    }
  };

  const filteredTemplates = templates.filter((template) => {
    const matchesSearch = (template.name ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || template.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || template.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const filteredDocuments = documents.filter((doc) => {
    const matchesSearch =
      (doc.title ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (doc.customer.name ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || doc.documentType === typeFilter;
    const matchesStatus = statusFilter === 'all' || doc.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const templateStats = {
    total: templates.length,
    active: templates.filter((t) => t.status === 'active').length,
    draft: templates.filter((t) => t.status === 'draft').length,
    byType: templates.reduce((acc, t) => {
      acc[t.type] = (acc[t.type] || 0) + 1;
      return acc;
    }, {} as Record<DocumentType, number>),
  };

  const documentStats = {
    total: documents.length,
    draft: documents.filter((d) => d.status === 'draft').length,
    sent: documents.filter((d) => d.status === 'sent').length,
    signed: documents.filter((d) => d.status === 'signed').length,
  };

  const toggleExpanded = (docId: string) => {
    setExpandedDocs((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(docId)) {
        newSet.delete(docId);
      } else {
        newSet.add(docId);
      }
      return newSet;
    });
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Stats Bar */}
      <div className="grid grid-cols-4 gap-2">
        {activeTab === 'templates' ? (
          <>
            <div className="bg-primary-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Total Templates</p>
              <p className="text-xl font-semibold">{templateStats.total}</p>
            </div>
            <div className="bg-green-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Active</p>
              <p className="text-xl font-semibold">{templateStats.active}</p>
            </div>
            <div className="bg-amber-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Draft</p>
              <p className="text-xl font-semibold">{templateStats.draft}</p>
            </div>
            <div className="bg-primary-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Most Used</p>
              <p className="text-xl font-semibold">
                {templates.length > 0 ? Math.max(...templates.map((t) => t.usageCount)) : 0}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="bg-primary-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Total Documents</p>
              <p className="text-xl font-semibold">{documentStats.total}</p>
            </div>
            <div className="bg-amber-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Draft</p>
              <p className="text-xl font-semibold">{documentStats.draft}</p>
            </div>
            <div className="bg-primary-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Sent</p>
              <p className="text-xl font-semibold">{documentStats.sent}</p>
            </div>
            <div className="bg-green-600 rounded-lg p-3 text-white">
              <p className="text-sm opacity-90">Signed</p>
              <p className="text-xl font-semibold">{documentStats.signed}</p>
            </div>
          </>
        )}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('templates')}
            className={`flex-1 px-3 py-2 font-semibold transition-colors ${
              activeTab === 'templates'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Templates ({templates.length})
          </button>
          <button
            onClick={() => setActiveTab('documents')}
            className={`flex-1 px-3 py-2 font-semibold transition-colors ${
              activeTab === 'documents'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Generated Documents ({documents.length})
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3 flex-1">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={activeTab === 'templates' ? 'Search templates...' : 'Search documents...'}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              {/* Type Filter */}
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="quote">Quote</option>
                <option value="proposal">Proposal</option>
                <option value="contract">Contract</option>
                <option value="invoice">Invoice</option>
                <option value="sow">SOW</option>
                <option value="custom">Custom</option>
              </select>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                {activeTab === 'templates' ? (
                  <>
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </>
                ) : (
                  <>
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="viewed">Viewed</option>
                    <option value="signed">Signed</option>
                    <option value="expired">Expired</option>
                  </>
                )}
              </select>
            </div>

            {/* Create Button */}
            {activeTab === 'templates' && onCreateTemplate && (
              <Button
                onClick={onCreateTemplate}
              >
                <Plus />
                <span>New Template</span>
              </Button>
            )}
          </div>
        </div>

        {/* Templates Tab */}
        {activeTab === 'templates' && (
          <div className="p-3">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredTemplates.map((template) => {
                const typeConfig = getDocTypeConfig(template.type);
                const statusConfig = getStatusConfig(template.status);
                const TypeIcon = typeConfig.icon;

                return (
                  <div
                    key={template.id}
                    className="bg-white border-2 border-gray-200 rounded-lg hover:border-blue-400 overflow-hidden"
                  >
                    {/* Thumbnail */}
                    <div className={`h-32 ${typeConfig.bg} flex items-center justify-center`}>
                      <TypeIcon className={`h-16 w-16 ${typeConfig.color}`} />
                    </div>

                    {/* Content */}
                    <div className="p-3">
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="text-sm font-semibold text-gray-900 flex-1">{template.name}</h3>
                        <span
                          className={`px-1.5 py-0.5 rounded text-xs font-semibold border ${statusConfig.bg} ${statusConfig.color} ${statusConfig.border}`}
                        >
                          {statusConfig.label}
                        </span>
                      </div>

                      <p className="text-sm text-gray-600 mb-2 line-clamp-2">{template.description}</p>

                      <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                        <span className="flex items-center">
                          <Package className="h-3 w-3 mr-1" />
                          {(template.fields ?? []).length} fields
                        </span>
                        <span className="flex items-center">
                          <Star className="h-3 w-3 mr-1" />
                          Used {template.usageCount} times
                        </span>
                        <span>v{template.version}</span>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center space-x-2">
                        {onGenerateDocument && (
                          <Button
                            onClick={() => onGenerateDocument(template.id)}
                            className="flex-1"
                          >
                            <Wand2 />
                            <span>Generate</span>
                          </Button>
                        )}
                        {onPreviewTemplate && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onPreviewTemplate(template.id)}
                            title="Preview"
                          >
                            <Eye />
                          </Button>
                        )}
                        {onEditTemplate && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEditTemplate(template.id)}
                            title="Edit"
                          >
                            <Edit />
                          </Button>
                        )}
                        {onDuplicateTemplate && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDuplicateTemplate(template.id)}
                            title="Duplicate"
                          >
                            <Copy />
                          </Button>
                        )}
                        {onDeleteTemplate && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onDeleteTemplate(template.id)}
                            className="text-red-700"
                            title="Delete"
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredTemplates.length === 0 && (
              <div className="text-center py-6">
                <FileText className="h-5 w-5 text-gray-400 mb-3" />
                <p className="text-gray-600">No templates found</p>
                {onCreateTemplate && (
                  <Button
                    onClick={onCreateTemplate}
                    className="mt-3"
                  >
                    Create First Template
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Documents Tab */}
        {activeTab === 'documents' && (
          <div className="p-3">
            <div className="space-y-2">
              {filteredDocuments.map((doc) => {
                const typeConfig = getDocTypeConfig(doc.documentType);
                const statusConfig = getStatusConfig(doc.status);
                const TypeIcon = typeConfig.icon;
                const isExpanded = expandedDocs.has(doc.id);

                return (
                  <div
                    key={doc.id}
                    className="bg-white border-2 border-gray-200 rounded-lg hover:border-blue-400"
                  >
                    <div className="p-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-3 flex-1">
                          <div className="flex-shrink-0 text-gray-400">
                            <TypeIcon className="h-4 w-4" />
                          </div>

                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <h3 className="text-sm font-semibold text-gray-900">{doc.title}</h3>
                              <span
                                className={`px-1.5 py-0.5 rounded text-xs font-semibold border ${statusConfig.bg} ${statusConfig.color} ${statusConfig.border}`}
                              >
                                {statusConfig.label}
                              </span>
                              <span className={`px-2 py-1 rounded text-xs font-semibold ${typeConfig.bg} ${typeConfig.color}`}>
                                {typeConfig.label}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-sm text-gray-600 mb-2">
                              <div className="flex items-center">
                                <Building2 className="h-4 w-4 mr-2" />
                                {doc.customer.company}
                              </div>
                              <div className="flex items-center">
                                <User className="h-4 w-4 mr-2" />
                                {doc.customer.name}
                              </div>
                              <div className="flex items-center">
                                <Mail className="h-4 w-4 mr-2" />
                                {doc.customer.email}
                              </div>
                              <div className="flex items-center">
                                <Calendar className="h-4 w-4 mr-2" />
                                {dateText(doc.createdAt)}
                              </div>
                            </div>

                            {doc.expiresAt && (
                              <p className="text-xs text-orange-600">
                                <Clock className="h-3 w-3 inline mr-1" />
                                Expires: {dateText(doc.expiresAt)}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center space-x-2 ml-4">
                          {onViewDocument && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onViewDocument(doc.id)}
                              title="View"
                            >
                              <Eye />
                            </Button>
                          )}
                          {onDownloadDocument && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onDownloadDocument(doc.id)}
                              title="Download"
                            >
                              <Download />
                            </Button>
                          )}
                          {onSendDocument && doc.status === 'draft' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onSendDocument(doc.id)}
                              title="Send"
                            >
                              <Send />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            onClick={() => toggleExpanded(doc.id)}
                          >
                            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>

                      {/* Expanded Details */}
                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-gray-200">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <h4 className="text-sm font-semibold text-gray-900 mb-2">Timeline</h4>
                              <div className="space-y-2 text-sm text-gray-600">
                                <p>Created: {dateTimeText(doc.createdAt)}</p>
                                {doc.sentAt && <p>Sent: {dateTimeText(doc.sentAt)}</p>}
                                {doc.viewedAt && <p>Viewed: {dateTimeText(doc.viewedAt)}</p>}
                                {doc.signedAt && <p>Signed: {dateTimeText(doc.signedAt)}</p>}
                              </div>
                            </div>
                            <div>
                              <h4 className="text-sm font-semibold text-gray-900 mb-2">Template</h4>
                              <p className="text-sm text-gray-600">{doc.templateName}</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredDocuments.length === 0 && (
              <div className="text-center py-6">
                <FileText className="h-5 w-5 text-gray-400 mb-3" />
                <p className="text-gray-600">No documents found</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
