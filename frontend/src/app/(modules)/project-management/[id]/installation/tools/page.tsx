'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
    Wrench,
    ArrowLeft,
    Plus,
    History,
    AlertCircle,
    CheckCircle2,
    Clock,
    Trash2,
    Search,
    Filter,
    ArrowUpRight,
    ClipboardCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { toolDeploymentService, ToolDeployment, InstallationTool, TOOL_CONDITIONS, toolErrorMessage } from '@/services/ToolDeploymentService';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

export default function ToolManagementPage() {
    const params = useParams();
    const projectId = params.id as string;
    const { toast } = useToast();
    const router = useRouter();

    const [deployments, setDeployments] = useState<ToolDeployment[]>([]);
    const [loading, setLoading] = useState(true);
    const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
    const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
    const [selectedDeployment, setSelectedDeployment] = useState<ToolDeployment | null>(null);
    const [availableTools, setAvailableTools] = useState<InstallationTool[]>([]);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | ToolDeployment['status']>('all');
    const [historyTool, setHistoryTool] = useState<string | null>(null);
    const [history, setHistory] = useState<ToolDeployment[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const [issueForm, setIssueForm] = useState({ toolId: '', condition: '' });

    const [returnForm, setReturnForm] = useState<{
        outcome: 'RETURNED' | 'DAMAGED' | 'LOST';
        condition: string;
        depreciation: number;
    }>({ outcome: 'RETURNED', condition: 'Good', depreciation: 0 });

    useEffect(() => {
        loadDeployments();
    }, [projectId]);

    const loadDeployments = async () => {
        setLoading(true);
        try {
            const [data, tools] = await Promise.all([
                toolDeploymentService.getDeployedTools(projectId),
                toolDeploymentService.listTools({ status: 'available' }),
            ]);
            setDeployments(data);
            setAvailableTools(tools);
        } catch (error) {
            toast({
                variant: "destructive",
                title: "Error",
                description: "Failed to load tool deployments.",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleIssueTool = async () => {
        if (!issueForm.toolId) return;
        setSaving(true);
        try {
            await toolDeploymentService.issueTool({
                toolId: issueForm.toolId,
                condition: issueForm.condition || undefined,
                projectId
            });
            toast({ title: "Tool Issued", description: `Tool ${issueForm.toolId} has been deployed to site.` });
            setIsIssueModalOpen(false);
            setIssueForm({ toolId: '', condition: '' });
            loadDeployments();
        } catch (error) {
            toast({ variant: "destructive", title: "Error", description: toolErrorMessage(error, "Failed to issue tool.") });
        } finally {
            setSaving(false);
        }
    };

    const handleReturnTool = async () => {
        if (!selectedDeployment) return;
        setSaving(true);
        try {
            await toolDeploymentService.returnTool({
                deploymentId: selectedDeployment.id,
                outcome: returnForm.outcome,
                condition: returnForm.outcome === 'LOST' ? 'Lost' : returnForm.condition,
                depreciation: Number.isFinite(returnForm.depreciation) ? returnForm.depreciation : 0,
            });
            const what = returnForm.outcome === 'LOST' ? 'reported lost' : returnForm.outcome === 'DAMAGED' ? 'returned damaged (sent to maintenance)' : 'returned to stores';
            toast({ title: "Tool Checked In", description: `Tool ${selectedDeployment.toolId} ${what}.` });
            setIsReturnModalOpen(false);
            setSelectedDeployment(null);
            setReturnForm({ outcome: 'RETURNED', condition: 'Good', depreciation: 0 });
            loadDeployments();
        } catch (error) {
            toast({ variant: "destructive", title: "Error", description: toolErrorMessage(error, "Failed to return tool.") });
        } finally {
            setSaving(false);
        }
    };

    const openHistory = async (toolId: string) => {
        setHistoryTool(toolId);
        setHistory([]);
        setHistoryLoading(true);
        try {
            setHistory(await toolDeploymentService.getToolHistory(toolId));
        } catch (error) {
            toast({ variant: "destructive", title: "Error", description: toolErrorMessage(error, "Failed to load tool history.") });
        } finally {
            setHistoryLoading(false);
        }
    };

    const OVERDUE_DAYS = 14;
    const isOverdue = (d: ToolDeployment) =>
        d.status === 'ISSUED' && Date.now() - new Date(d.issuedAt).getTime() > OVERDUE_DAYS * 24 * 3600 * 1000;
    const visible = deployments.filter((d) => {
        if (statusFilter !== 'all' && d.status !== statusFilter) return false;
        const q = search.trim().toLowerCase();
        return !q || (d.toolId ?? '').toLowerCase().includes(q) || (d.toolName ?? '').toLowerCase().includes(q);
    });

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'ISSUED': return <Badge className="bg-blue-100 text-blue-700 border-blue-200">On Site</Badge>;
            case 'RETURNED': return <Badge className="bg-green-100 text-green-700 border-green-200">Returned</Badge>;
            case 'DAMAGED': return <Badge className="bg-red-100 text-red-700 border-red-200">Damaged</Badge>;
            case 'LOST': return <Badge className="bg-gray-100 text-gray-700 border-gray-200">Lost</Badge>;
            default: return <Badge variant="outline">{status}</Badge>;
        }
    };

    return (
        <div className="w-full py-2 space-y-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" onClick={() => router.back()}>
                        <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold flex items-center gap-2">
                            <Wrench className="h-6 w-6 text-blue-600" />
                            Site Tool Management
                        </h1>
                        <p className="text-sm text-gray-500">Track asset deployment and condition for project installation</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Dialog open={isIssueModalOpen} onOpenChange={setIsIssueModalOpen}>
                        <DialogTrigger asChild>
                            <Button className="bg-blue-600 hover:bg-blue-700">
                                <Plus className="h-4 w-4 mr-2" />
                                Deploy New Tool
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Deploy Tool to Site</DialogTitle>
                                <DialogDescription>Register a tool issuance for the current project site.</DialogDescription>
                            </DialogHeader>
                            <div className="grid gap-4 py-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="toolId">Tool (available in stores)</Label>
                                    <select
                                        id="toolId"
                                        className="h-10 rounded-md border px-3 text-sm"
                                        value={issueForm.toolId}
                                        onChange={(e) => setIssueForm({ ...issueForm, toolId: e.target.value })}
                                    >
                                        <option value="">Select a tool…</option>
                                        {availableTools.map((t) => (
                                            <option key={t.id} value={t.code}>{t.code} · {t.name} ({t.condition})</option>
                                        ))}
                                    </select>
                                    {availableTools.length === 0 && (
                                        <p className="text-xs text-gray-500">No tools available. Register tools in Installation → Tool Prep.</p>
                                    )}
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="condition">Condition at Issue</Label>
                                    <select
                                        id="condition"
                                        className="h-10 rounded-md border px-3 text-sm"
                                        value={issueForm.condition}
                                        onChange={(e) => setIssueForm({ ...issueForm, condition: e.target.value })}
                                    >
                                        <option value="">As recorded in register</option>
                                        {TOOL_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setIsIssueModalOpen(false)}>Cancel</Button>
                                <Button onClick={handleIssueTool} disabled={!issueForm.toolId || saving}>Deploy Asset</Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="md:col-span-1">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium">Site Inventory Stats</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-600">Active Deployments</span>
                            <span className="text-2xl font-bold">{deployments.filter(d => d.status === 'ISSUED').length}</span>
                        </div>
                        <div className="flex items-center justify-between text-blue-600">
                            <div className="flex items-center gap-2">
                                <Clock className="h-4 w-4" />
                                <span className="text-sm font-medium text-gray-900">Overdue Returns ({OVERDUE_DAYS}d+)</span>
                            </div>
                            <span className="text-lg font-bold">{deployments.filter(isOverdue).length}</span>
                        </div>
                        <div className="flex items-center justify-between text-red-600">
                            <div className="flex items-center gap-2">
                                <AlertCircle className="h-4 w-4" />
                                <span className="text-sm font-medium text-gray-900">Reported Damaged</span>
                            </div>
                            <span className="text-lg font-bold">{deployments.filter(d => d.status === 'DAMAGED').length}</span>
                        </div>
                    </CardContent>
                </Card>

                <Card className="md:col-span-3">
                    <CardHeader className="pb-3 border-b">
                        <div className="flex items-center justify-between">
                            <CardTitle>Deployed Assets</CardTitle>
                            <div className="flex gap-2">
                                <div className="relative">
                                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
                                    <Input
                                        placeholder="Search tools..."
                                        className="pl-8 h-9 w-64 bg-gray-50 border-none"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                    />
                                </div>
                                <div className="relative">
                                    <Filter className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
                                    <select
                                        aria-label="Filter by status"
                                        className="h-9 pl-8 pr-3 rounded-md border text-sm bg-white"
                                        value={statusFilter}
                                        onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                                    >
                                        <option value="all">All statuses</option>
                                        <option value="ISSUED">On Site</option>
                                        <option value="RETURNED">Returned</option>
                                        <option value="DAMAGED">Damaged</option>
                                        <option value="LOST">Lost</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {loading ? (
                            <div className="p-12 text-center text-gray-500">Loading tools...</div>
                        ) : visible.length === 0 ? (
                            <div className="p-12 text-center text-gray-500">
                                {deployments.length === 0 ? 'No tools deployed to this site yet.' : 'No tools match the search or filter.'}
                            </div>
                        ) : (
                            <table className="w-full text-sm text-left">
                                <thead className="text-xs text-gray-700 uppercase bg-gray-50 border-b">
                                    <tr>
                                        <th className="px-6 py-3">Asset ID</th>
                                        <th className="px-6 py-3">Status</th>
                                        <th className="px-6 py-3">Issued Date</th>
                                        <th className="px-6 py-3">Condition (Issue)</th>
                                        <th className="px-6 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visible.map((d) => (
                                        <tr key={d.id} className="bg-white border-b hover:bg-gray-50 transition-colors">
                                            <td className="px-6 py-3 font-medium text-gray-900">
                                                {d.toolId}
                                                {d.toolName && <div className="text-xs text-gray-500 font-normal">{d.toolName}</div>}
                                            </td>
                                            <td className="px-6 py-3">{getStatusBadge(d.status)}</td>
                                            <td className={`px-6 py-3 ${isOverdue(d) ? 'text-red-600 font-medium' : 'text-gray-600'}`}>{new Date(d.issuedAt).toLocaleDateString()}</td>
                                            <td className="px-6 py-3 text-gray-600">{d.conditionAtIssue || 'N/A'}</td>
                                            <td className="px-6 py-3 text-right">
                                                {d.status === 'ISSUED' && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => {
                                                            setSelectedDeployment(d);
                                                            setIsReturnModalOpen(true);
                                                        }}
                                                    >
                                                        <ArrowUpRight className="h-3 w-3 mr-1" />
                                                        Return
                                                    </Button>
                                                )}
                                                <Button variant="ghost" size="sm" className="ml-1" aria-label="Tool history" onClick={() => openHistory(d.toolId)}>
                                                    <History className="h-3.5 w-3.5" />
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Return Modal */}
            <Dialog open={isReturnModalOpen} onOpenChange={setIsReturnModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Return Tool to Stores</DialogTitle>
                        <DialogDescription>
                            Assess the condition of <strong>{selectedDeployment?.toolId}</strong> before check-in.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label htmlFor="retOutcome">Outcome</Label>
                            <select
                                id="retOutcome"
                                className="h-10 rounded-md border px-3 text-sm"
                                value={returnForm.outcome}
                                onChange={(e) => setReturnForm({ ...returnForm, outcome: e.target.value as typeof returnForm.outcome })}
                            >
                                <option value="RETURNED">Returned to stores</option>
                                <option value="DAMAGED">Returned damaged (to maintenance)</option>
                                <option value="LOST">Lost on site</option>
                            </select>
                        </div>
                        {returnForm.outcome !== 'LOST' && (
                            <div className="grid gap-2">
                                <Label htmlFor="retCondition">Condition at Return</Label>
                                <select
                                    id="retCondition"
                                    className="h-10 rounded-md border px-3 text-sm"
                                    value={returnForm.condition}
                                    onChange={(e) => setReturnForm({ ...returnForm, condition: e.target.value })}
                                >
                                    {TOOL_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                        )}
                        <div className="grid gap-2">
                            <Label htmlFor="depreciation">Asset Depreciation (%)</Label>
                            <Input
                                id="depreciation"
                                type="number"
                                min={0}
                                max={100}
                                value={returnForm.depreciation}
                                onChange={(e) => setReturnForm({ ...returnForm, depreciation: Number(e.target.value) })}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsReturnModalOpen(false)}>Cancel</Button>
                        <Button onClick={handleReturnTool} disabled={saving} className="bg-green-600 hover:bg-green-700">Confirm Return</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* History Modal */}
            <Dialog open={historyTool !== null} onOpenChange={(open) => !open && setHistoryTool(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Deployment history · {historyTool}</DialogTitle>
                        <DialogDescription>Every site this tool was issued to, newest first.</DialogDescription>
                    </DialogHeader>
                    {historyLoading ? (
                        <div className="py-6 text-center text-gray-500 text-sm">Loading history…</div>
                    ) : history.length === 0 ? (
                        <div className="py-6 text-center text-gray-500 text-sm">No deployments recorded.</div>
                    ) : (
                        <ul className="divide-y text-sm max-h-80 overflow-y-auto">
                            {history.map((h) => (
                                <li key={h.id} className="py-2 flex items-start justify-between gap-3">
                                    <div>
                                        <div className="font-medium">
                                            {h.projectId === projectId ? 'This project' : `Project ${h.projectId.slice(0, 8)}`}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                            Issued {new Date(h.issuedAt).toLocaleDateString()}{h.issuedBy ? ` by ${h.issuedBy}` : ''} · {h.conditionAtIssue || 'N/A'}
                                            {h.returnedAt && ` → back ${new Date(h.returnedAt).toLocaleDateString()} (${h.conditionAtReturn || 'N/A'})`}
                                        </div>
                                    </div>
                                    {getStatusBadge(h.status)}
                                </li>
                            ))}
                        </ul>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
