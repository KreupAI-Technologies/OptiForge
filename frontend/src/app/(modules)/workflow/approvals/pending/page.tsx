'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { workflowPendingApprovalService } from '@/services/workflow-pending-approval.service';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  ChevronRight,
  FileText,
  ShoppingCart,
  Banknote,
  Users,
  Package,
  Truck,
  AlertTriangle,
  Calendar,
  User,
  ArrowUpRight,
  CheckSquare,
} from 'lucide-react';
import Link from 'next/link';
import { currencySign } from '@/lib/currency';

interface PendingApproval {
    id: string;
    referenceNo: string;
    title: string;
    description: string;
    module: string;
    moduleIcon: React.ElementType;
    moduleUrl: string;
    requestedBy: string;
    requestedAt: string;
    amount?: number;
    priority: 'low' | 'medium' | 'high' | 'critical';
    dueDate?: string;
    slaStatus: 'on-track' | 'warning' | 'overdue';
    step: string;
    totalSteps: number;
    currentStep: number;
}

const COMPANY_ID = 'company-001';

// Map a module name (string from the API) to its lucide icon.
const moduleIconFor = (module?: string): React.ElementType => {
    switch ((module || '').toLowerCase()) {
        case 'procurement': return ShoppingCart;
        case 'sales': return FileText;
        case 'finance': return Banknote;
        case 'hr': return Users;
        case 'logistics': return Truck;
        case 'inventory': return Package;
        default: return FileText;
    }
};

export default function PendingApprovalsPage() {
    const [approvals, setApprovals] = useState<PendingApproval[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [filter, setFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [selected, setSelected] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setIsLoading(true);
                setLoadError(null);
                const rows = await workflowPendingApprovalService.findAll(COMPANY_ID, { status: 'pending' });
                if (!active) return;
                const mapped: PendingApproval[] = rows.map((r) => ({
                    id: r.id,
                    referenceNo: r.referenceNo ?? '',
                    title: r.title ?? '',
                    description: r.description ?? '',
                    module: r.module ?? '',
                    moduleIcon: moduleIconFor(r.module),
                    moduleUrl: r.moduleUrl ?? '#',
                    requestedBy: r.requestedBy ?? '',
                    requestedAt: r.requestedAt ?? '',
                    amount: r.amount != null ? Number(r.amount) : undefined,
                    priority: (r.priority ?? 'medium') as PendingApproval['priority'],
                    dueDate: r.dueDate ?? undefined,
                    slaStatus: (r.slaStatus ?? 'on-track') as PendingApproval['slaStatus'],
                    step: r.step ?? '',
                    totalSteps: Number(r.totalSteps ?? 1),
                    currentStep: Number(r.currentStep ?? 1),
                }));
                setApprovals(mapped);
            } catch (err) {
                if (!active) return;
                setLoadError(
                    err instanceof Error ? err.message : 'Failed to load approvals',
                );
            } finally {
                if (active) setIsLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, [reloadKey]);

    const decide = async (ids: string[], decision: 'approve' | 'reject') => {
        let comments: string | undefined;
        if (decision === 'reject') {
            const reason = window.prompt(ids.length > 1 ? `Reason for rejecting ${ids.length} approvals` : 'Reason for rejecting');
            if (!reason || !reason.trim()) return;
            comments = reason.trim();
        }
        setBusy(true);
        setActionError(null);
        const failures: string[] = [];
        for (const id of ids) {
            try {
                await workflowPendingApprovalService.decide(id, decision, comments);
            } catch (e) {
                const a = approvals.find((x) => x.id === id);
                failures.push(`${a?.referenceNo || a?.title || id}: ${e instanceof Error ? e.message : 'failed'}`);
            }
        }
        setBusy(false);
        setSelected([]);
        if (failures.length) setActionError(failures.join(' · '));
        setReloadKey((k) => k + 1);
    };

    const toggleSelected = (id: string) =>
        setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

    const stats = {
        total: approvals.length,
        onTrack: approvals.filter((a) => a.slaStatus === 'on-track').length,
        warning: approvals.filter((a) => a.slaStatus === 'warning').length,
        overdue: approvals.filter((a) => a.slaStatus === 'overdue').length,
        critical: approvals.filter((a) => a.priority === 'critical').length,
    };

    const getPriorityStyles = (priority: string) => {
        switch (priority) {
            case 'critical': return 'bg-red-100 text-red-700 border-red-200';
            case 'high': return 'bg-orange-100 text-orange-700 border-orange-200';
            case 'medium': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
            case 'low': return 'bg-blue-100 text-blue-700 border-blue-200';
            default: return 'bg-gray-100 text-gray-700 border-gray-200';
        }
    };

    const getSLAIndicator = (slaStatus: string) => {
        switch (slaStatus) {
            case 'on-track':
                return <span className="flex items-center gap-1 text-xs font-semibold text-green-600"><CheckCircle2 className="w-3 h-3" /> On Track</span>;
            case 'warning':
                return <span className="flex items-center gap-1 text-xs font-semibold text-yellow-600"><Clock className="w-3 h-3" /> Due Soon</span>;
            case 'overdue':
                return <span className="flex items-center gap-1 text-xs font-semibold text-red-600"><AlertTriangle className="w-3 h-3" /> Overdue</span>;
            default:
                return null;
        }
    };

    const filteredApprovals = approvals.filter(approval => {
        if (filter === 'critical') return approval.priority === 'critical';
        if (filter === 'overdue') return approval.slaStatus === 'overdue';
        if (filter === 'warning') return approval.slaStatus === 'warning';
        return true;
    });

    return (
        <div className="h-[calc(100vh-64px)] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-3 py-2 bg-white border-b border-gray-200 flex-shrink-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                        <div>
                            <h1 className="text-xl font-semibold text-gray-900">Pending Approvals</h1>
                            <p className="text-gray-500 text-xs font-semibold leading-none">
                                Review and process approval requests
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button
                            onClick={() => decide(selected, 'approve')}
                            disabled={busy || selected.length === 0}
                        >
                            <CheckSquare /> Approve Selected{selected.length ? ` (${selected.length})` : ''}
                        </Button>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {isLoading && (
                    <div className="bg-white p-3 rounded-lg border border-gray-100 text-sm text-gray-500">
                        Loading pending approvals...
                    </div>
                )}
                {loadError && !isLoading && (
                    <div className="bg-red-50 p-3 rounded-lg border border-red-100 text-sm text-red-700">
                        {loadError}
                    </div>
                )}
                {actionError && (
                    <div className="bg-red-50 p-3 rounded-lg border border-red-100 text-sm text-red-700">{actionError}</div>
                )}
                {/* Stats Cards */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                    <div className="bg-white p-3 rounded-lg border border-gray-100">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs font-semibold text-gray-400">Total Pending</p>
                                <p className="text-xl font-semibold text-gray-900 mt-1 italic">{stats.total}</p>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <Clock className="h-4 w-4" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-gray-200">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs font-semibold text-green-600">On Track</p>
                                <p className="text-xl font-semibold text-green-600 mt-1 italic">{stats.onTrack}</p>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <CheckCircle2 className="h-4 w-4" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-gray-200">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs font-semibold text-yellow-600">Due Soon</p>
                                <p className="text-xl font-semibold text-yellow-600 mt-1 italic">{stats.warning}</p>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <AlertTriangle className="h-4 w-4" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-gray-200">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs font-semibold text-red-600">Overdue</p>
                                <p className="text-xl font-semibold text-red-600 mt-1 italic">{stats.overdue}</p>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <XCircle className="h-4 w-4" />
                            </div>
                        </div>
                    </div>

                    <div className="p-3 rounded-lg border border-gray-200 bg-white">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-xs font-semibold text-gray-400">Critical</p>
                                <p className="text-xl font-semibold text-gray-900 mt-1 italic">{stats.critical}</p>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <AlertTriangle className="h-4 w-4" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Filters & Search */}
                <div className="bg-white rounded-lg border border-gray-100 p-3">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                            {[
                                { id: 'all', label: 'All', count: stats.total },
                                { id: 'critical', label: 'Critical', count: stats.critical },
                                { id: 'overdue', label: 'Overdue', count: stats.overdue },
                                { id: 'warning', label: 'Due Soon', count: stats.warning }
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setFilter(tab.id)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition-colors flex items-center gap-2 ${filter === tab.id
                                            ? 'bg-orange-600 text-white'
                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                        }`}
                                >
                                    {tab.label}
                                    <span className={`px-1.5 py-0.5 rounded text-xs ${filter === tab.id ? 'bg-orange-500' : 'bg-gray-200'}`}>
                                        {tab.count}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search approvals..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                    </div>
                </div>

                {/* Approvals List */}
                <div className="space-y-3">
                    {filteredApprovals.map((approval) => {
                        const ModuleIcon = approval.moduleIcon;
                        return (
                            <Link key={approval.id} href={approval.moduleUrl} className="block">
                                <div className={`bg-white rounded-lg border cursor-pointer group ${approval.slaStatus === 'overdue' ? 'border-red-200 bg-red-50/30' :
                                        approval.priority === 'critical' ? 'border-orange-200' : 'border-gray-100'
                                    }`}>
                                    <div className="p-3">
                                        <div className="flex items-start gap-2">
                                            {/* Checkbox */}
                                            <div className="pt-1">
                                                <input
                                                    type="checkbox"
                                                    className="w-4 h-4 rounded border-gray-300 text-orange-600"
                                                    checked={selected.includes(approval.id)}
                                                    onChange={() => toggleSelected(approval.id)}
                                                    onClick={(e) => e.stopPropagation()}
                                                />
                                            </div>

                                            {/* Module Icon */}
                                            <div className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${approval.priority === 'critical' ? 'bg-red-100 text-red-600' :
                                                    approval.priority === 'high' ? 'bg-orange-100 text-orange-600' :
                                                        'bg-gray-100 text-gray-600'
                                                }`}>
                                                <ModuleIcon className="w-4 h-4" />
                                            </div>

                                            {/* Content */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold uppercase border ${getPriorityStyles(approval.priority)}`}>
                                                        {approval.priority}
                                                    </span>
                                                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-600">
                                                        {approval.module}
                                                    </span>
                                                    {getSLAIndicator(approval.slaStatus)}
                                                </div>

                                                <h3 className="font-semibold text-gray-900 text-sm group-hover:text-orange-600 transition-colors">
                                                    {approval.title}
                                                </h3>
                                                <p className="text-gray-500 text-xs mt-0.5 line-clamp-1">{approval.description}</p>

                                                <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                                                    <span className="flex items-center gap-1">
                                                        <FileText className="w-3 h-3" /> {approval.referenceNo}
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <User className="w-3 h-3" /> {approval.requestedBy}
                                                    </span>
                                                    {approval.dueDate && (
                                                        <span className={`flex items-center gap-1 ${approval.slaStatus === 'overdue' ? 'text-red-500 font-semibold' : ''}`}>
                                                            <Calendar className="w-3 h-3" /> Due: {approval.dueDate}
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Approval Progress */}
                                                <div className="mt-3 flex items-center gap-3">
                                                    <div className="flex-1 bg-gray-100 h-1.5 rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full bg-orange-500 rounded-full"
                                                            style={{ width: `${(approval.currentStep / (approval.totalSteps || 1)) * 100}%` }}
                                                        ></div>
                                                    </div>
                                                    <span className="text-xs font-semibold text-gray-500">
                                                        Step {approval.currentStep}/{approval.totalSteps}: {approval.step}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Amount & Actions */}
                                            <div className="text-right flex-shrink-0">
                                                {approval.amount && (
                                                    <p className="text-base font-semibold text-gray-900 italic">
                                                        {currencySign()}{(approval.amount ?? 0).toLocaleString()}
                                                    </p>
                                                )}
                                                <div className="flex items-center gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        title="Approve"
                                                        disabled={busy}
                                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); decide([approval.id], 'approve'); }}
                                                    >
                                                        <CheckCircle2 />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="text-red-700"
                                                        title="Reject"
                                                        disabled={busy}
                                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); decide([approval.id], 'reject'); }}
                                                    >
                                                        <XCircle />
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Chevron */}
                                            <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-orange-500 transition-colors flex-shrink-0" />
                                        </div>
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="bg-red-50 p-3 rounded-lg border border-red-100">
                        <h4 className="text-sm font-semibold text-red-800 mb-2 flex items-center gap-2 capitalize">
                            <AlertTriangle className="w-4 h-4" /> Requires Immediate Action
                        </h4>
                        <p className="text-xs text-red-700">
                            {stats.overdue} approval{stats.overdue === 1 ? ' is' : 's are'} overdue and {stats.critical} marked as critical priority.
                        </p>
                        <button onClick={() => setFilter('critical')} className="mt-3 text-xs font-semibold text-red-800 flex items-center gap-1 hover:text-red-900 capitalize">
                            View Critical Items <ArrowUpRight className="w-3 h-3" />
                        </button>
                    </div>

                    <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
                        <h4 className="text-sm font-semibold text-blue-800 mb-2 flex items-center gap-2 capitalize">
                            <Clock className="w-4 h-4" /> SLA Compliance
                        </h4>
                        <p className="text-xs text-blue-700">
                            {stats.onTrack} on track, {stats.warning} approaching their SLA deadline, {stats.overdue} overdue.
                        </p>
                        <button onClick={() => setFilter(stats.overdue ? 'overdue' : 'warning')} className="mt-3 text-xs font-semibold text-blue-800 flex items-center gap-1 hover:text-blue-900 capitalize">
                            View SLA Risks <ArrowUpRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
