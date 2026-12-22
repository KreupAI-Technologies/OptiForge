'use client';

import React, { useState, useEffect } from 'react';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface DieTool {
    id: string;
    code: string;
    name: string;
    type: string;
    status: string;
    lifeUsed: number;
    maxLife: number;
    location?: string;
    currentWorkOrder?: string;
}

export default function DiesToolsManagerPage() {
    const [tools, setTools] = useState<DieTool[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [createOpen, setCreateOpen] = useState(false);
    const [form, setForm] = useState({ assetCode: '', name: '', type: 'Tool', maxLife: '', location: '' });
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const createTool = async () => {
        setSaving(true);
        setActionError(null);
        try {
            await ProductionPlanningWiring.dieTools.create({
                assetCode: (form.assetCode ?? '').trim(),
                name: (form.name ?? '').trim(),
                type: (form.type ?? '').trim() || 'Tool',
                maxLife: Number(form.maxLife || 0),
                location: (form.location ?? '').trim() || null,
                status: 'Available',
            });
            setForm({ assetCode: '', name: '', type: 'Tool', maxLife: '', location: '' });
            setCreateOpen(false);
            setReloadKey((k) => k + 1);
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Could not create tool');
        } finally {
            setSaving(false);
        }
    };

    const issueTool = async (tool: DieTool) => {
        const workOrder = window.prompt(`Issue ${tool.code} to which work order?`);
        if (!workOrder) return;
        try {
            await ProductionPlanningWiring.dieTools.issue(tool.id, { workOrder: workOrder.trim() });
            setReloadKey((k) => k + 1);
        } catch (err) {
            window.alert(err instanceof Error ? err.message : 'Issue failed');
        }
    };

    const returnTool = async (tool: DieTool) => {
        const cycles = window.prompt(`Cycles run by ${tool.code} since it was issued?`, '0');
        if (cycles === null) return;
        const condition = window.confirm('Is the tool in good condition? (Cancel sends it to maintenance)') ? 'Good' : 'Damaged';
        try {
            await ProductionPlanningWiring.dieTools.returnTool(tool.id, { cyclesUsed: Number(cycles) || 0, condition });
            setReloadKey((k) => k + 1);
        } catch (err) {
            window.alert(err instanceof Error ? err.message : 'Return failed');
        }
    };

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const raw = (await ProductionOrphanService.getDieToolAssets()) as any[];
                const mapped: DieTool[] = (Array.isArray(raw) ? raw : []).map((d: any, i: number) => ({
                    id: String(d?.id ?? i),
                    code: d?.assetCode ?? '',
                    name: d?.name ?? '',
                    type: d?.type ?? 'Tool',
                    status: d?.status ?? 'Available',
                    lifeUsed: Number(d?.lifeUsed ?? 0),
                    maxLife: Number(d?.maxLife ?? 0),
                    location: d?.location ?? undefined,
                    currentWorkOrder: d?.currentWorkOrder ?? undefined,
                }));
                if (!cancelled) setTools(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load dies & tools');
                    setTools([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [reloadKey]);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Available': return 'default';
            case 'Issued': return 'secondary';
            case 'Maintenance': return 'destructive';
            default: return 'outline';
        }
    };

    return (
        <div className="w-full py-2 space-y-3">
            <div className="flex justify-between items-center">
                <h1 className="text-3xl font-bold">Dies & Tools Management</h1>
                <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                    <DialogTrigger asChild>
                        <Button>Add New Tool</Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Add New Tool/Die</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-2">
                            <div className="space-y-2">
                                <Label>Tool ID</Label>
                                <Input placeholder="Enter tool ID" value={form.assetCode} onChange={(e) => setForm({ ...form, assetCode: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>Name</Label>
                                <Input placeholder="Enter tool name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>Type</Label>
                                <Input placeholder="Die/Tool" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>Max Life</Label>
                                <Input type="number" placeholder="Enter max life cycles" value={form.maxLife} onChange={(e) => setForm({ ...form, maxLife: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>Location</Label>
                                <Input placeholder="Tool crib / rack" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                            </div>
                            {actionError && <p className="text-sm text-red-600">{actionError}</p>}
                            <Button className="w-full" onClick={createTool} disabled={saving || !form.assetCode.trim() || !form.name.trim()}>
                                {saving ? 'Creating...' : 'Create Tool'}
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Tool Inventory</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tool ID</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Life Used</TableHead>
                                <TableHead>Location/WO</TableHead>
                                <TableHead>Actions </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading && (
                                <TableRow><TableCell colSpan={7} className="text-center text-sm text-gray-500 py-6">Loading dies &amp; tools...</TableCell></TableRow>
                            )}
                            {!isLoading && loadError && (
                                <TableRow><TableCell colSpan={7} className="text-center text-sm text-red-600 py-6">{loadError}</TableCell></TableRow>
                            )}
                            {!isLoading && !loadError && tools.length === 0 && (
                                <TableRow><TableCell colSpan={7} className="text-center text-sm text-gray-500 py-6">No dies or tools found.</TableCell></TableRow>
                            )}
                            {!isLoading && !loadError && tools.map((tool) => (
                                <TableRow key={tool.id}>
                                    <TableCell className="font-medium">{tool.code}</TableCell>
                                    <TableCell>{tool.name}</TableCell>
                                    <TableCell>{tool.type}</TableCell>
                                    <TableCell>
                                        <Badge variant={getStatusColor(tool.status)}>{tool.status}</Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="space-y-1">
                                            <div className="text-sm">{tool.lifeUsed} / {tool.maxLife}</div>
                                            <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full ${tool.lifeUsed / tool.maxLife > 0.8 ? 'bg-red-500' : 'bg-green-500'}`}
                                                    style={{ width: `${(tool.lifeUsed / tool.maxLife) * 100}%` }}
                                                />
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>{tool.currentWorkOrder || tool.location}</TableCell>
                                    <TableCell>
                                        <div className="flex gap-2">
                                            {tool.status === 'Available' && (
                                                <Button size="sm" variant="outline" onClick={() => issueTool(tool)}>Issue</Button>
                                            )}
                                            {tool.status === 'Issued' && (
                                                <Button size="sm" variant="outline" onClick={() => returnTool(tool)}>Return</Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
