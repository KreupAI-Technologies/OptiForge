'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
    AlertTriangle,
    CheckCircle2,
    ArrowRight,
    Split,
    Layout,
    Search,
    MessageSquare,
    Check,
    X,
    MoreHorizontal
} from 'lucide-react';
import { designVerificationService, Discrepancy } from '@/services/DesignVerificationService';
import { boqService, BOQ } from '@/services/BOQService';
import { apiErrorMessage, createDesignerQuery } from '@/services/pm-execution.service';

export default function ComparisonToolsPage() {
    const { id } = useParams() as { id: string };
    const [discrepancies, setDiscrepancies] = useState<Discrepancy[]>([]);
    const [selectedBOQ, setSelectedBOQ] = useState<BOQ | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadData();
    }, [id]);

    const loadData = async () => {
        setLoading(true);
        setError(null);
        try {
            const [issues, boqs] = await Promise.all([
                designVerificationService.getDiscrepancies(id),
                boqService.getProjectBOQs(id)
            ]);
            setDiscrepancies(issues);
            if (boqs.length > 0) setSelectedBOQ(boqs[0]);
        } catch (err) {
            console.error('Failed to load data:', err);
            setError(err instanceof Error ? err.message : 'Failed to load design verification data');
        } finally {
            setLoading(false);
        }
    };

    const handleDetect = async () => {
        setLoading(true);
        try {
            await designVerificationService.detect(id);
            await loadData();
        } catch (error) {
            console.error('Detection failed:', error);
        } finally {
            setLoading(false);
        }
    };

    const [notice, setNotice] = useState<string | null>(null);

    const handleResolve = async (issueId: string, notes = 'Resolved after BOQ / drawing review') => {
        try {
            await designVerificationService.resolveDiscrepancy(issueId, { resolvedBy: '', notes });
            await loadData();
        } catch (err) {
            setError(apiErrorMessage(err, 'Resolution failed'));
        }
    };

    /** Accept the difference as-is (with a recorded reason). */
    const handleWaive = (issueId: string) => {
        const reason = window.prompt('Why is this difference acceptable? (recorded on the discrepancy)');
        if (reason?.trim()) handleResolve(issueId, `Accepted as-is: ${reason.trim()}`);
    };

    /** Raise a designer task so the designer answers the discrepancy. */
    const handleQueryDesigner = async (issue: Discrepancy) => {
        const assignee = window.prompt('Designer to query (name)');
        if (assignee === null) return;
        try {
            const due = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
            await createDesignerQuery({ name: `Query: ${issue.description}`.slice(0, 250), project: id, assignee: assignee || undefined, targetDate: due });
            setNotice(`Designer query raised${assignee ? ` for ${assignee}` : ''}; it appears in the designer task list.`);
        } catch (err) {
            setError(apiErrorMessage(err, 'Could not raise the query'));
        }
    };
    const getSeverityBadge = (severity: string) => {
        switch (severity) {
            case 'CRITICAL': return 'bg-rose-100 text-rose-700 border-rose-200';
            case 'HIGH': return 'bg-orange-100 text-orange-700 border-orange-200';
            case 'MEDIUM': return 'bg-blue-100 text-blue-700 border-blue-200';
            default: return 'bg-slate-100 text-slate-700 border-slate-200';
        }
    };

    return (
        <div className="p-3 space-y-2">
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900 leading-none">Comparison Tools</h1>
                    <p className="text-xs text-gray-400 font-semibold mt-1">Phase 2.1-2.3 | Design Verification</p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={handleDetect}
                        disabled={loading}
                        className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 border-b-2 border-slate-950 disabled:opacity-50"
                    >
                        {loading ? <Split className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                        {loading ? 'Scanning...' : 'Run Auto-Scan'}
                    </button>
                </div>
            </div>

            {notice && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold px-3 py-2 rounded-lg">{notice}</div>
            )}
            {error && (
                <div className="bg-white rounded-lg border border-rose-200 p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-rose-700">
                        <AlertTriangle className="w-4 h-4" />
                        <span className="text-xs font-semibold">{error}</span>
                    </div>
                    <Button
                        variant="destructive"
                        size="sm"
                        onClick={loadData}
                        disabled={loading}
                    >
                        Retry
                    </Button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Comparison View (Conceptual) */}
                <div className="bg-white rounded-lg border border-gray-100 overflow-hidden flex flex-col h-[600px]">
                    <div className="p-3 bg-slate-50 border-b border-gray-100 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 capitalize">
                            <Layout className="w-3.5 h-3.5" />
                            Side-by-Side Verification (BOQ: {selectedBOQ?.name || 'N/A'})
                        </div>
                        <div className="flex gap-1">
                            <div className="w-2 h-2 rounded-full bg-slate-300"></div>
                            <div className="w-2 h-2 rounded-full bg-slate-300"></div>
                        </div>
                    </div>

                    <div className="flex-1 overflow-hidden flex divide-x divide-gray-100">
                        <div className="flex-1 p-3 bg-gray-50/30 overflow-y-auto">
                            <h3 className="text-xs font-semibold text-blue-600 mb-2">BOQ Data Source</h3>
                            <div className="space-y-2">
                                {selectedBOQ?.items.map(item => (
                                    <div key={item.id} className="p-3 bg-white rounded-lg border border-gray-100">
                                        <div className="text-xs font-semibold text-gray-900">{item.description}</div>
                                        <div className="text-xs text-gray-400 mt-1">QTY: {item.quantity} {item.unit} | Ref: {item.itemCode || 'N/A'}</div>
                                    </div>
                                ))}
                                {!selectedBOQ && <p className="text-xs text-gray-400 italic">No BOQ loaded</p>}
                            </div>
                        </div>
                        <div className="flex-1 p-3 bg-white overflow-y-auto relative">
                            <h3 className="text-xs font-semibold text-purple-600 mb-2">DWG Spec Data</h3>
                            <div className="space-y-2">
                                {discrepancies.filter(d => d.type === 'QUANTITY_MISMATCH').map(d => (
                                    <div key={d.id} className="p-3 rounded-lg border border-rose-400 bg-rose-50/50">
                                        <div className="text-xs font-semibold text-gray-900">Drawing Discrepancy</div>
                                        <div className="text-xs text-gray-400 mt-1 line-clamp-2">{d.description}</div>
                                        <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-600 capitalize">
                                            <AlertTriangle className="w-3 h-3" />
                                            {d.severity} Mismatch
                                        </div>
                                    </div>
                                ))}
                                {discrepancies.filter(d => d.type === 'QUANTITY_MISMATCH').length === 0 && (
                                    <p className="text-xs text-emerald-600 font-semibold">No quantity mismatches found</p>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="p-3 bg-white border-t border-gray-100 flex items-center justify-center gap-3">
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded bg-blue-500"></div>
                            <span className="text-xs font-semibold text-gray-400">Match</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded bg-rose-500"></div>
                            <span className="text-xs font-semibold text-gray-400">Mismatch</span>
                        </div>
                    </div>
                </div>

                {/* Discrepancy Action List */}
                <div className="space-y-2">
                    <div className="bg-white rounded-lg border border-gray-100 p-3">
                        <div className="flex items-center justify-between mb-2">
                            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2 capitalize">
                                <AlertTriangle className="w-4 h-4 text-rose-500" />
                                Flagged Discrepancies
                            </h2>
                            <span className="text-xs font-semibold bg-rose-50 text-rose-600 px-1.5 py-0.5 rounded border border-rose-100">
                                {discrepancies.filter(d => d.status === 'OPEN').length} Issues Open
                            </span>
                        </div>

                        <div className="space-y-2">
                            {discrepancies.filter(d => d.status === 'OPEN').map(issue => (
                                <div key={issue.id} className="p-3 rounded-lg border border-gray-50 bg-gray-50/30 hover:bg-white hover:border-blue-100 group">
                                    <div className="flex justify-between items-start mb-2">
                                        <div className={`px-2 py-0.5 rounded text-xs font-semibold uppercase border mb-2 inline-block ${getSeverityBadge(issue.severity)}`}>
                                            {issue.severity}
                                        </div>
                                        <button onClick={() => handleWaive(issue.id)} title="Accept difference as-is" className="text-gray-300 hover:text-blue-500"><MoreHorizontal className="w-4 h-4" /></button>
                                    </div>
                                    <h3 className="text-sm font-semibold text-gray-900 leading-relaxed mb-1">{issue.description}</h3>
                                    <div className="text-xs text-gray-400 font-semibold flex items-center gap-2">
                                        <Split className="w-3 h-3" />
                                        {issue.type} • {dateText(issue.createdAt)}
                                    </div>

                                    <div className="mt-3 pt-3 border-t border-gray-100 flex gap-2">
                                        <button
                                            onClick={() => handleResolve(issue.id)}
                                            className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 text-white py-2 rounded-lg text-xs font-semibold hover:bg-emerald-700 capitalize"
                                        >
                                            <Check className="w-3.5 h-3.5" />
                                            Mark Resolved
                                        </button>
                                        <button onClick={() => handleQueryDesigner(issue)} className="flex-1 flex items-center justify-center gap-2 bg-white text-slate-700 py-2 rounded-lg text-xs font-semibold border border-gray-200 hover:bg-gray-50 capitalize">
                                            <MessageSquare className="w-3.5 h-3.5" />
                                            Query Designer
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Progress Gate Warning */}
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-3">
                        <div className="flex-shrink-0 text-gray-400">
                            <Layout className="h-4 w-4" />
                        </div>
                        <div>
                            <h4 className="text-sm font-semibold text-amber-900">Verification Blocked</h4>
                            <p className="text-xs text-amber-700 font-semibold mt-1 leading-relaxed">
                                CRITICAL: Phase 3 (Procurement) cannot be unlocked until all "HIGH" and "CRITICAL" severity discrepancies are resolved and sign-off is completed.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
