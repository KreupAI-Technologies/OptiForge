'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { estimationBOQService } from '@/services/estimation-boq.service';
import { stageState } from '@/lib/stage-progress';
import {
  ArrowLeft, Edit, FileText, Calendar, TrendingUp, DollarSign,
  CheckCircle, Clock, Activity, User, Building2, Package,
  MoreVertical, Download, Send, Copy, AlertCircle
} from 'lucide-react';
import { exportReport } from '@/lib/report-export';
import { lookup } from '@/lib/lookup';

interface BOQItem {
  id: string;
  itemNo: string;
  description: string;
  unit: string;
  quantity: number;
  unitRate: number;
  totalAmount: number;
  specifications: string;
  category: string;
}

interface BOQ {
  id: string;
  boqNumber: string;
  projectName: string;
  clientName: string;
  revisionNumber: number;
  status: 'draft' | 'under_review' | 'approved' | 'rejected' | 'in_costing' | 'completed';
  totalItems: number;
  totalQuantity: number;
  estimatedValue: number;
  linkedEstimation: string | null;
  createdBy: string;
  createdDate: string;
  approvedBy: string | null;
  approvedDate: string | null;
  projectLocation: string;
  projectDuration: string;
  currency: string;
}

interface BOQActivity {
  id: string;
  boqId: string;
  type: 'status_change' | 'revision' | 'approval' | 'costing' | 'note' | 'attachment';
  title: string;
  description: string;
  performedBy: string;
  timestamp: string;
  metadata?: {
    previousStatus?: string;
    newStatus?: string;
    revisionFrom?: number;
    revisionTo?: number;
    attachmentCount?: number;
  };
}

interface BOQStage {
  id: string;
  name: string;
  status: 'completed' | 'current' | 'pending';
  date?: string;
  icon: any;
  color: string;
}

const BOQ_STAGES = [
  { id: 'draft', name: 'Draft', icon: FileText, color: 'gray' },
  { id: 'under_review', name: 'Under Review', icon: AlertCircle, color: 'yellow' },
  { id: 'approved', name: 'Approved', icon: CheckCircle, color: 'green' },
  { id: 'in_costing', name: 'In Costing', icon: DollarSign, color: 'blue' },
  { id: 'completed', name: 'Completed', icon: TrendingUp, color: 'emerald' },
];

/** Progress from the BOQ status; only the created and approved dates are recorded. */
const getBOQStages = (boq: BOQ): BOQStage[] =>
  BOQ_STAGES.map((m) => ({
    ...m,
    status: stageState(BOQ_STAGES.map((x) => x.id), boq.status, m.id),
    date: m.id === 'draft' ? boq.createdDate || undefined : m.id === 'approved' ? boq.approvedDate || undefined : undefined,
  }));

const activityIcons = {
  status_change: Activity,
  revision: FileText,
  approval: CheckCircle,
  costing: DollarSign,
  note: FileText,
  attachment: Package,
};

const activityColors = {
  status_change: 'bg-orange-100 text-orange-600 border-orange-200',
  revision: 'bg-blue-100 text-blue-600 border-blue-200',
  approval: 'bg-green-100 text-green-600 border-green-200',
  costing: 'bg-purple-100 text-purple-600 border-purple-200',
  note: 'bg-yellow-100 text-yellow-600 border-yellow-200',
  attachment: 'bg-indigo-100 text-indigo-600 border-indigo-200',
};

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  under_review: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  in_costing: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
};

export default function ViewBOQPage() {
  const router = useRouter();
  const params = useParams();
  const boqId = params.id as string;

  const [boq, setBoq] = useState<BOQ | null>(null);
  const [boqItems, setBoqItems] = useState<BOQItem[]>([]);
  const [notes, setNotes] = useState<string>('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const handleSend = async () => {
    if (!boq) return;
    if (boq.status !== 'draft') {
      setActionMsg(`Only a draft BOQ can be sent for review (this one is ${(boq.status ?? '').replace(/_/g, ' ')}).`);
      return;
    }
    try {
      await estimationBOQService.submitForReview(boqId);
      setBoq({ ...boq, status: 'under_review' });
      setActionMsg('Sent for review.');
    } catch (e) {
      setActionMsg(e instanceof Error ? e.message : 'Could not send the BOQ for review');
    }
  };

  const handleAddNote = async () => {
    const note = window.prompt('Add a note to this BOQ');
    if (!note || !note.trim()) return;
    const stamped = `[${new Date().toLocaleString()}] ${note.trim()}`;
    const next = notes ? `${notes}\n${stamped}` : stamped;
    try {
      await estimationBOQService.update(boqId, { notes: next } as any);
      setNotes(next);
    } catch (e) {
      setActionMsg(e instanceof Error ? e.message : 'Could not save the note');
    }
  };
  const [activities] = useState<BOQActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await estimationBOQService.findOne(boqId)) as any;
        setNotes(typeof raw?.notes === 'string' ? raw.notes : '');
        if (!cancelled && raw) {
          setBoq({
            id: raw.id ?? boqId,
            boqNumber: raw.boqNumber ?? '',
            projectName: raw.projectName ?? '',
            clientName: raw.clientName ?? '',
            revisionNumber: raw.revisionNumber != null ? Number(raw.revisionNumber) : 0,
            status: (String(raw.status ?? '').toLowerCase().replace(/\s+/g, '_') as BOQ['status']) || 'draft',
            totalItems: raw.totalItems != null ? Number(raw.totalItems) : 0,
            totalQuantity: raw.totalQuantity != null ? Number(raw.totalQuantity) : 0,
            estimatedValue: raw.estimatedValue != null ? Number(raw.estimatedValue) : 0,
            linkedEstimation: raw.linkedEstimation ?? null,
            createdBy: raw.createdBy ?? '',
            createdDate: raw.createdDate ?? '',
            approvedBy: raw.approvedBy ?? null,
            approvedDate: raw.approvedDate ?? null,
            projectLocation: raw.projectLocation ?? '',
            projectDuration: raw.projectDuration ?? '',
            currency: raw.currency ?? 'INR',
          });
        }
        try {
          const items = (await estimationBOQService.findItems(boqId)) as any[];
          if (!cancelled && Array.isArray(items)) {
            setBoqItems(items.map((it: any, idx: number) => ({
              id: it.id ?? String(idx),
              itemNo: it.itemNo ?? String(idx + 1),
              description: it.description ?? '',
              unit: it.unit ?? '',
              quantity: Number(it.quantity ?? 0),
              unitRate: Number(it.unitRate ?? 0),
              totalAmount: Number(it.totalAmount ?? 0),
              category: it.category ?? '',
              specifications: it.specifications ?? '',
            })));
          }
        } catch { /* no items */ }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load BOQ');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [boqId]);

  const [activeTab, setActiveTab] = useState<'overview' | 'items' | 'activity'>('overview');

  const tabs = [
    { id: 'overview', name: 'Overview', icon: FileText },
    { id: 'items', name: 'BOQ Items', icon: Package },
    { id: 'activity', name: 'Activity Timeline', icon: Activity },
  ];

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2">
      {isLoading && (
        <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading BOQ...
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {actionMsg && (
        <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800" onClick={() => setActionMsg(null)}>
          {actionMsg}
        </div>
      )}
      {!isLoading && !boq ? (
        <div className="p-6 text-gray-500">BOQ not found.</div>
      ) : !boq ? null : (
      <>
      {/* Header */}
      <div className="mb-3">
        <button
          onClick={() => router.push('/estimation/boq')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="font-medium">Back to BOQ List</span>
        </button>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          {/* BOQ Header Info */}
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-start space-x-4">
              <div className="h-16 w-16 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center">
                <FileText className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">{boq.boqNumber}</h1>
                <p className="text-lg text-gray-600 mt-1">{boq.projectName}</p>
                <div className="flex items-center space-x-4 mt-2">
                  <span className={`px-3 py-1 text-sm font-semibold rounded-full ${statusColors[boq.status]}`}>
                    {(boq.status ?? '').replace('_', ' ').charAt(0).toUpperCase() + (boq.status ?? '').replace('_', ' ').slice(1)}
                  </span>
                  <span className="text-sm text-gray-500">Revision: {boq.revisionNumber}</span>
                  <span className="text-sm text-gray-500">Created by: {boq.createdBy}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => router.push(`/estimation/boq/edit/${boqId}`)}
                className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                <Edit className="h-4 w-4" />
                <span>Edit</span>
              </button>
              <button onClick={() => boq && exportReport(`BOQ ${boq.boqNumber}`, { ...boq, items: boqItems })} className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                <Download className="h-4 w-4" />
                <span>Export</span>
              </button>
              <button onClick={handleSend} className="flex items-center space-x-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors">
                <Send className="h-4 w-4" />
                <span>Send</span>
              </button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
              <p className="text-xs font-medium text-blue-600 uppercase mb-1">Estimated Value</p>
              <p className="text-2xl font-bold text-blue-900">₹{((Number(boq.estimatedValue) || 0) / 10000000).toFixed(2)}Cr</p>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
              <p className="text-xs font-medium text-purple-600 uppercase mb-1">Total Items</p>
              <p className="text-lg font-semibold text-purple-900">{boq.totalItems} Items</p>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
              <p className="text-xs font-medium text-green-600 uppercase mb-1">Client</p>
              <p className="text-lg font-semibold text-green-900">{boq.clientName}</p>
            </div>
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
              <p className="text-xs font-medium text-orange-600 uppercase mb-1">Duration</p>
              <p className="text-lg font-semibold text-orange-900">{boq.projectDuration}</p>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="bg-gradient-to-br from-gray-50 to-blue-50 rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-bold text-gray-700 uppercase mb-2">BOQ Progress</h3>
            <div className="relative">
              <div className="flex items-center justify-between">
                {getBOQStages(boq).map((stage, index) => {
                  const StageIcon = stage.icon;
                  const isLast = index === getBOQStages(boq).length - 1;

                  return (
                    <div key={stage.id} className="flex items-center flex-1">
                      <div className="flex flex-col items-center relative z-10">
                        {/* Stage Icon */}
                        <div className={`h-12 w-12 rounded-full flex items-center justify-center border-2 transition-all ${
                          stage.status === 'completed'
                            ? 'bg-green-500 border-green-600'
                            : stage.status === 'current'
                            ? 'bg-blue-500 border-blue-600 ring-4 ring-blue-200'
                            : 'bg-gray-200 border-gray-300'
                        }`}>
                          <StageIcon className={`h-6 w-6 ${
                            stage.status === 'completed' || stage.status === 'current'
                              ? 'text-white'
                              : 'text-gray-400'
                          }`} />
                        </div>

                        {/* Stage Name */}
                        <div className="mt-2 text-center">
                          <p className={`text-xs font-semibold ${
                            stage.status === 'current' ? 'text-blue-900' : 'text-gray-700'
                          }`}>
                            {stage.name}
                          </p>
                          {stage.date && (
                            <p className="text-xs text-gray-500 mt-0.5">{stage.date}</p>
                          )}
                        </div>
                      </div>

                      {/* Connector Line */}
                      {!isLast && (
                        <div className={`flex-1 h-1 mx-2 rounded ${
                          stage.status === 'completed' ? 'bg-green-500' : 'bg-gray-300'
                        }`}></div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-3">
        <div className="border-b border-gray-200 bg-white rounded-t-lg">
          <nav className="flex space-x-8 px-6">
            {tabs.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <TabIcon className="h-5 w-5" />
                  <span>{tab.name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Project Information */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                <Building2 className="h-5 w-5 mr-2 text-blue-600" />
                Project Information
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-3">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Project Name</p>
                  <p className="text-sm font-semibold text-gray-900">{boq.projectName}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Client</p>
                  <p className="text-sm font-semibold text-gray-900">{boq.clientName}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Location</p>
                  <p className="text-sm text-gray-900">{boq.projectLocation}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Duration</p>
                  <p className="text-sm text-gray-900">{boq.projectDuration}</p>
                </div>
              </div>
            </div>

            {/* BOQ Details */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                <FileText className="h-5 w-5 mr-2 text-blue-600" />
                BOQ Details
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-3">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">BOQ Number</p>
                  <p className="text-sm font-semibold text-gray-900">{boq.boqNumber}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Revision</p>
                  <p className="text-sm font-semibold text-gray-900">Revision {boq.revisionNumber}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Total Items</p>
                  <p className="text-sm text-gray-900">{boq.totalItems} items</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Linked Estimation</p>
                  <p className="text-sm text-blue-600 font-semibold">{boq.linkedEstimation || 'Not Linked'}</p>
                </div>
              </div>
            </div>

            {/* Financial Summary */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                <DollarSign className="h-5 w-5 mr-2 text-blue-600" />
                Financial Summary
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-3">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Estimated Value</p>
                  <p className="text-xl font-bold text-blue-900">₹{(boq.estimatedValue ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Currency</p>
                  <p className="text-sm font-semibold text-gray-900">{boq.currency}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Total Quantity</p>
                  <p className="text-sm text-gray-900">{(boq.totalQuantity ?? 0).toLocaleString()} units</p>
                </div>
              </div>
            </div>

            {/* Key Dates */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                <Clock className="h-5 w-5 mr-2 text-blue-600" />
                Key Dates
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-3">
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Created Date</p>
                  <p className="text-sm font-semibold text-gray-900">{boq.createdDate}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Created By</p>
                  <p className="text-sm text-gray-900">{boq.createdBy}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Approved Date</p>
                  <p className="text-sm font-semibold text-gray-900">{boq.approvedDate || 'Pending'}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase mb-1">Approved By</p>
                  <p className="text-sm text-gray-900">{boq.approvedBy || 'Pending'}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* BOQ Items Tab */}
        {activeTab === 'items' && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xl font-bold text-gray-900">BOQ Items Breakdown</h3>
              <button onClick={() => boq && exportReport(`BOQ ${boq.boqNumber} items`, boqItems)} className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                <Download className="h-4 w-4" />
                <span>Export Items</span>
              </button>
            </div>

            {/* Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gradient-to-r from-gray-50 to-gray-100 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Item No</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Description</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Category</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase">Unit</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase">Quantity</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase">Unit Rate</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700 uppercase">Total Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {boqItems.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">{item.itemNo}</td>
                      <td className="px-4 py-3">
                        <p className="text-sm font-medium text-gray-900">{item.description}</p>
                        <p className="text-xs text-gray-500">{item.specifications}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                          {item.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">{item.unit}</td>
                      <td className="px-4 py-3 text-sm text-right font-semibold text-gray-900">{(item.quantity ?? 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-sm text-right text-gray-900">₹{(item.unitRate ?? 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-sm text-right font-bold text-blue-900">₹{(item.totalAmount ?? 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                  <tr>
                    <td colSpan={6} className="px-4 py-3 text-right text-sm font-bold text-gray-900">Grand Total:</td>
                    <td className="px-4 py-3 text-right text-lg font-bold text-blue-900">
                      ₹{boqItems.reduce((sum, item) => sum + (Number(item.totalAmount) || 0), 0).toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* Activity Timeline Tab */}
        {activeTab === 'activity' && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xl font-bold text-gray-900">Activity Timeline</h3>
              <button onClick={handleAddNote} className="flex items-center space-x-2 px-4 py-2 bg-yellow-50 text-yellow-600 hover:bg-yellow-100 rounded-lg transition-colors">
                <FileText className="h-4 w-4" />
                <span>Add Note</span>
              </button>
            </div>

            {/* Activities List */}
            <div className="space-y-2">
              {notes && (
                <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-gray-800 whitespace-pre-line">{notes}</div>
              )}
              {activities.length === 0 && !notes && (
                <p className="text-sm text-gray-500">No activity recorded.</p>
              )}
              {activities
                .map((activity, index) => {
                  const ActivityIcon = lookup(activityIcons, activity.type);
                  const isLast = index === activities.length - 1;

                  return (
                    <div key={activity.id} className="relative">
                      {!isLast && (
                        <div className="absolute left-5 top-12 bottom-0 w-0.5 bg-gray-300"></div>
                      )}

                      <div className="flex items-start space-x-4">
                        <div className={`h-10 w-10 rounded-full flex items-center justify-center border-2 flex-shrink-0 ${activityColors[activity.type]}`}>
                          <ActivityIcon className="h-5 w-5" />
                        </div>

                        <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <h4 className="text-base font-bold text-gray-900">{activity.title}</h4>
                              <p className="text-sm text-gray-500 mt-1">
                                by {activity.performedBy} • {activity.timestamp}
                              </p>
                            </div>
                          </div>

                          <p className="text-sm text-gray-700 mb-3">{activity.description}</p>

                          {activity.metadata && (
                            <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                              {activity.metadata.revisionFrom && activity.metadata.revisionTo && (
                                <div className="flex items-center space-x-1">
                                  <Copy className="h-4 w-4" />
                                  <span>Rev {activity.metadata.revisionFrom} → Rev {activity.metadata.revisionTo}</span>
                                </div>
                              )}
                              {activity.metadata.attachmentCount && (
                                <div className="flex items-center space-x-1">
                                  <Package className="h-4 w-4" />
                                  <span>{activity.metadata.attachmentCount} files</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
}
