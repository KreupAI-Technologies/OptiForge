'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CheckCircle,
  Clock,
  AlertTriangle,
  Lock,
  BarChart,
  History,
  ArrowRight,
  ChevronRight,
  RefreshCw,
  Download,
} from 'lucide-react';
import { FinanceService } from '@/services/finance.service';
import { FinanceBankingService } from '@/services/finance-banking.service';
import { exportToCsv } from '@/lib/export';

interface CloseTask {
    id: string;
    task: string;
    category: 'Reconciliation' | 'Accruals' | 'Review' | 'Reporting';
    status: 'pending' | 'in_progress' | 'completed' | 'blocked';
    assignedTo: string;
    dueDate: string;
}

interface CloseHistory {
    id: string;
    period: string;
    closedBy: string;
    closedDate: string;
    status: 'Closed' | 'Reopened';
    notes: string;
}

export default function PeriodClosePage() {
    const [taskFilter, setTaskFilter] = useState('all');
    const [activeTab, setActiveTab] = useState<'checklist' | 'overview' | 'history'>('checklist');
    const [tasks, setTasks] = useState<CloseTask[]>([]);
    const [history, setHistory] = useState<CloseHistory[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [currentPeriod, setCurrentPeriod] = useState<{ id: string; name: string; status: string } | null>(null);
    const [closing, setClosing] = useState(false);
    const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const periods = await FinanceService.getFinancialPeriods();
            const list = Array.isArray(periods) ? periods : [];
            // Current/most-recent-open period → checklist tasks
            const byStart = [...list].sort((a: any, b: any) => String(a?.startDate ?? '').localeCompare(String(b?.startDate ?? '')));
            // Periods close in order, so the one to work on is the earliest open one.
            const current =
                byStart.find((p: any) => String(p?.status).toLowerCase() === 'open') ||
                list.find((p: any) => p?.isCurrent) ||
                list[0];
            setCurrentPeriod(
                current
                    ? {
                        id: String(current.id),
                        name: current.periodName ?? current.periodCode ?? 'Current Period',
                        status: String(current.status ?? ''),
                    }
                    : null,
            );
            const checklist: any[] = Array.isArray(current?.closingChecklist)
                ? current.closingChecklist
                : [];
            const categories: CloseTask['category'][] = ['Reconciliation', 'Accruals', 'Review', 'Reporting'];
            const mappedTasks: CloseTask[] = checklist.map((c: any, i: number) => ({
                id: String(i + 1),
                task: c?.taskName ?? c?.task ?? `Task ${i + 1}`,
                category: categories[i % categories.length],
                status: c?.completed ? 'completed' : 'pending',
                assignedTo: c?.completedBy ?? 'Finance Team',
                dueDate: current?.endDate ?? new Date().toISOString().slice(0, 10),
            }));
            // Closed periods → close history
            const mappedHistory: CloseHistory[] = list
                .filter((p: any) => ['closed', 'locked'].includes(String(p?.status).toLowerCase()))
                .map((p: any, i: number) => ({
                    id: p?.id ?? String(i + 1),
                    period: p?.periodName ?? p?.periodCode ?? 'Period',
                    closedBy: p?.closedBy ?? '—',
                    closedDate: p?.closedAt ?? p?.endDate ?? '',
                    status: 'Closed' as const,
                    notes: p?.description ?? '',
                }));
            setTasks(mappedTasks);
            setHistory(mappedHistory);
        } catch (e: any) {
            setError(e?.message ?? 'Failed to load period close data');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        void load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleClosePeriod = async () => {
        if (!currentPeriod) {
            setActionMessage({ type: 'error', text: 'No open period available to close.' });
            return;
        }
        if (!confirm(`Close period "${currentPeriod.name}"? Posted transactions will be locked.`)) return;
        setClosing(true);
        setActionMessage(null);
        try {
            await FinanceBankingService.closePeriod(currentPeriod.id);
            setActionMessage({ type: 'success', text: `Period "${currentPeriod.name}" closed.` });
            await load();
        } catch (e: any) {
            setActionMessage({ type: 'error', text: e?.message ?? 'Failed to close period.' });
        } finally {
            setClosing(false);
        }
    };

    const toggleTask = async (task: CloseTask) => {
        if (!currentPeriod) return;
        setActionMessage(null);
        try {
            await FinanceBankingService.setChecklistTask(currentPeriod.id, Number(task.id) - 1, task.status !== 'completed');
            await load();
        } catch (e: any) {
            setActionMessage({ type: 'error', text: e?.message ?? 'Failed to update the task.' });
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'completed': return <CheckCircle className="h-4 w-4 text-green-600" />;
            case 'in_progress': return <Clock className="h-4 w-4 text-blue-600" />;
            case 'blocked': return <AlertTriangle className="h-4 w-4 text-red-600" />;
            default: return <Clock className="h-4 w-4 text-gray-400" />;
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'completed': return 'bg-green-100 text-green-700';
            case 'in_progress': return 'bg-blue-100 text-blue-700';
            case 'blocked': return 'bg-red-100 text-red-700';
            default: return 'bg-gray-100 text-gray-700';
        }
    };

    const completedTasks = tasks.filter(t => t.status === 'completed').length;
    const progress = tasks.length ? (completedTasks / tasks.length) * 100 : 0;

    return (
        <div className="h-screen flex flex-col overflow-hidden">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 z-10">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                        Period Close Operations
                    </h1>
                    <p className="text-sm text-gray-600 mt-1">Manage month-end closing procedures for <span className="font-semibold text-gray-900">October 2025</span></p>
                </div>
                <div className="flex items-center gap-3">
                    {actionMessage && (
                        <span className={`text-sm ${actionMessage.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
                            {actionMessage.text}
                        </span>
                    )}
                    <Button
                        onClick={handleClosePeriod}
                        disabled={closing || !currentPeriod}
                    >
                        <Lock />
                        {closing ? 'Closing…' : 'Close Period'}
                    </Button>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 overflow-hidden flex flex-col sm:flex-row">
                {/* Sidebar Tabs */}
                <div className="w-full sm:w-64 bg-white border-r border-gray-200 flex-shrink-0">
                    <nav className="p-3 space-y-1">
                        <button
                            onClick={() => setActiveTab('checklist')}
                            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeTab === 'checklist' ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                        >
                            <div className="flex items-center gap-3">
                                <CheckCircle className="w-4 h-4" />
                                Checklist
                            </div>
                            <ChevronRight className={`w-4 h-4 ${activeTab === 'checklist' ? 'rotate-90 text-blue-500' : 'text-gray-400'}`} />
                        </button>
                        <button
                            onClick={() => setActiveTab('overview')}
                            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeTab === 'overview' ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                        >
                            <div className="flex items-center gap-3">
                                <BarChart className="w-4 h-4" />
                                Financial Overview
                            </div>
                            <ChevronRight className={`w-4 h-4 ${activeTab === 'overview' ? 'rotate-90 text-blue-500' : 'text-gray-400'}`} />
                        </button>
                        <button
                            onClick={() => setActiveTab('history')}
                            className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeTab === 'history' ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                        >
                            <div className="flex items-center gap-3">
                                <History className="w-4 h-4" />
                                Close History
                            </div>
                            <ChevronRight className={`w-4 h-4 ${activeTab === 'history' ? 'rotate-90 text-blue-500' : 'text-gray-400'}`} />
                        </button>
                    </nav>

                    <div className="p-3 mt-auto border-t border-gray-100">
                        <div className="bg-blue-50 rounded-lg p-3">
                            <h4 className="text-sm font-semibold text-blue-900 mb-2">Overall Progress</h4>
                            <div className="w-full bg-blue-200 rounded-full h-2 mb-2">
                                <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${progress}%` }} />
                            </div>
                            <p className="text-xs text-blue-700 flex justify-between">
                                <span>{completedTasks} of {tasks.length} tasks</span>
                                <span>{progress.toFixed(0)}%</span>
                            </p>
                        </div>
                    </div>
                </div>

                {/* Tab Content */}
                <div className="flex-1 overflow-y-auto p-3">
                    {activeTab === 'checklist' && (
                        <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex items-center justify-between">
                                <h2 className="text-base font-semibold text-gray-900">Closing Checklist</h2>
                                <div className="flex gap-2">
                                    <select value={taskFilter} onChange={(e) => setTaskFilter(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
                                        <option value="all">All Tasks</option>
                                        <option value="pending">Pending</option>
                                        <option value="completed">Completed</option>
                                    </select>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => void load()}
                                        disabled={loading}
                                        title="Refresh"
                                    >
                                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                                    </Button>
                                </div>
                            </div>

                            <div className="space-y-2">
                                {tasks.filter((t) => taskFilter === 'all' || (t.status === 'completed') === (taskFilter === 'completed')).map((task) => (
                                    <div key={task.id} className="bg-white border border-gray-200 rounded-lg p-3 group">
                                        <div className="flex items-start sm:items-center justify-between gap-2">
                                            <div className="flex items-start gap-3">
                                                <div className="mt-0.5 sm:mt-0">{getStatusIcon(task.status)}</div>
                                                <div>
                                                    <h3 className="font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">{task.task}</h3>
                                                    <p className="text-sm text-gray-500 flex items-center gap-2 mt-1">
                                                        <span className="font-medium bg-gray-100 px-2 py-0.5 rounded text-xs">{task.category}</span>
                                                        <span>•</span>
                                                        <span>{task.assignedTo}</span>
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                                                <span className="text-sm text-gray-500">Due: {dateText(task.dueDate, 'en-US', { month: 'short', day: 'numeric' })}</span>
                                                <span className={`px-1.5 py-0.5 rounded text-xs font-medium uppercase ${getStatusColor(task.status)}`}>
                                                    {(task.status ?? '').replace('_', ' ')}
                                                </span>
                                                <button
                                                    onClick={() => toggleTask(task)}
                                                    className="text-gray-400 hover:text-blue-600"
                                                    title={task.status === 'completed' ? 'Mark as not done' : 'Mark as done'}
                                                    aria-label={task.status === 'completed' ? 'Mark as not done' : 'Mark as done'}
                                                >
                                                    {task.status === 'completed' ? <CheckCircle className="w-4 h-4 text-green-600" /> : <ArrowRight className="w-4 h-4" />}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'overview' && (
                        <div className="space-y-2 animate-in fade-in slide-in-from-right-4 duration-300">
                            <h2 className="text-base font-semibold text-gray-900">Period Financial Overview</h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                                <div className="bg-white p-3 rounded-lg border border-gray-200">
                                    <p className="text-sm font-medium text-gray-500">Total Revenue</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-2">$1,245,300</p>
                                    <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                                        <ArrowRight className="w-3 h-3 rotate-[-45deg]" /> +12.5% vs Last Period
                                    </p>
                                </div>
                                <div className="bg-white p-3 rounded-lg border border-gray-200">
                                    <p className="text-sm font-medium text-gray-500">Total Expenses</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-2">$845,120</p>
                                    <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                                        <ArrowRight className="w-3 h-3 rotate-[-45deg]" /> +5.2% vs Last Period
                                    </p>
                                </div>
                                <div className="bg-white p-3 rounded-lg border border-gray-200">
                                    <p className="text-sm font-medium text-gray-500">Net Income</p>
                                    <p className="text-xl font-semibold text-blue-600 mt-2">$400,180</p>
                                    <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                                        <ArrowRight className="w-3 h-3 rotate-[-45deg]" /> +22.1% vs Last Period
                                    </p>
                                </div>
                                <div className="bg-white p-3 rounded-lg border border-gray-200">
                                    <p className="text-sm font-medium text-gray-500">Open Variances</p>
                                    <p className="text-xl font-semibold text-orange-600 mt-2">14</p>
                                    <p className="text-xs text-gray-500 mt-1">Requires reconciliation</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                                <div className="bg-white p-3 rounded-lg border border-gray-200 h-64 flex items-center justify-center">
                                    <p className="text-gray-400">Revenue Trend Chart Placeholder</p>
                                </div>
                                <div className="bg-white p-3 rounded-lg border border-gray-200 h-64 flex items-center justify-center">
                                    <p className="text-gray-400">Expense Breakdown Chart Placeholder</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'history' && (
                        <div className="space-y-2 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex items-center justify-between">
                                <h2 className="text-base font-semibold text-gray-900">Close History</h2>
                                <Button
                                    variant="ghost"
                                    onClick={() => exportToCsv('period-close-history', history as unknown as Record<string, unknown>[])}
                                    disabled={history.length === 0}
                                >
                                    <Download /> Export Log
                                </Button>
                            </div>

                            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                                <DataGrid>
                                    <thead>
                                        <tr>
                                            <th>Period</th>
                                            <th>Closed By</th>
                                            <th>Date</th>
                                            <th>Status</th>
                                            <th>Notes</th>
                                            <th className="text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {history.map((record) => (
                                            <tr key={record.id}>
                                                <td className="font-medium text-gray-900">{record.period}</td>
                                                <td className="text-gray-600">{record.closedBy}</td>
                                                <td className="text-gray-600">{record.closedDate}</td>
                                                <td>
                                                    <span className="px-1.5 inline-flex text-xs leading-5 font-semibold rounded bg-green-100 text-green-800">
                                                        {record.status}
                                                    </span>
                                                </td>
                                                <td className="text-gray-500">{record.notes || '-'}</td>
                                                <td className="text-right font-medium">
                                                    <Link href={`/finance/accounting/trial-balance?periodId=${record.id}`} className="text-blue-600 hover:text-blue-900">View Report</Link>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </DataGrid>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
