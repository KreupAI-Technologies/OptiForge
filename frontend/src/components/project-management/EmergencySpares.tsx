import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { projectManagementService, EmergencySpareRequest } from '@/services/ProjectManagementService';

interface EmergencySparesProps {
    projectId: string;
}

const EmergencySpares: React.FC<EmergencySparesProps> = ({ projectId }) => {
    const { toast } = useToast();
    const [requests, setRequests] = useState<EmergencySpareRequest[]>([]);
    const [partId, setPartId] = useState('');
    const [quantity, setQuantity] = useState('');
    const [urgency, setUrgency] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('Medium');
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);
    const [rejectingId, setRejectingId] = useState<string | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [busyId, setBusyId] = useState<string | null>(null);

    useEffect(() => {
        loadRequests();
    }, [projectId]);

    const loadRequests = async () => {
        try {
            const data = await projectManagementService.getSpareRequests(projectId);
            setRequests(data);
        } catch (error) {
            toast({
                variant: "destructive",
                title: "Error",
                description: "Failed to load spare requests.",
            });
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const newRequest = await projectManagementService.createSpareRequest({
                partId,
                quantity: Number(quantity),
                urgency,
                reason,
                projectId,
            });
            setRequests([newRequest, ...requests]);
            setPartId('');
            setQuantity('');
            setReason('');
            toast({
                title: "Request Submitted",
                description: `${newRequest.requestNumber ?? 'Request'} is waiting for approval.`,
            });
        } catch (error: any) {
            toast({
                variant: "destructive",
                title: "Error",
                description: error?.message || "Failed to submit request.",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleAction = async (id: string, status: EmergencySpareRequest['status'], reasonText?: string) => {
        setBusyId(id);
        try {
            const updated = await projectManagementService.updateSpareRequestStatus(id, status, reasonText);
            setRequests(prev => prev.map(r => r.id === id ? updated : r));
            setRejectingId(null);
            setRejectReason('');
            toast({
                title: `Request ${updated.status}`,
                description: updated.purchaseRequisitionNumber
                    ? `Emergency purchase requisition ${updated.purchaseRequisitionNumber} raised.`
                    : `Request has been ${(updated.status ?? '').toLowerCase()}.`,
            });
        } catch (error: any) {
            toast({
                variant: "destructive",
                title: "Error",
                description: error?.message || "Failed to update status.",
            });
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="space-y-3">
            <Card>
                <CardHeader>
                    <CardTitle>Request Emergency Spare</CardTitle>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-2">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <div className="space-y-2">
                                <Label htmlFor="partId">Part / item code</Label>
                                <Input
                                    id="partId"
                                    value={partId}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPartId(e.target.value)}
                                    placeholder="Item code from the item master"
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="quantity">Quantity</Label>
                                <Input
                                    id="quantity"
                                    type="number"
                                    value={quantity}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQuantity(e.target.value)}
                                    placeholder="Enter quantity"
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="urgency">Urgency</Label>
                                <Select
                                    value={urgency}
                                    onValueChange={(value: any) => setUrgency(value)}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select urgency" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Low">Low</SelectItem>
                                        <SelectItem value="Medium">Medium</SelectItem>
                                        <SelectItem value="High">High</SelectItem>
                                        <SelectItem value="Critical">Critical</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="reason">Reason</Label>
                                <Textarea
                                    id="reason"
                                    value={reason}
                                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setReason(e.target.value)}
                                    placeholder="Enter reason for emergency request"
                                    required
                                />
                            </div>
                        </div>
                        <Button type="submit" disabled={loading}>
                            {loading ? 'Submitting...' : 'Submit Request'}
                        </Button>
                    </form>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Request History</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Request ID</TableHead>
                                <TableHead>Part</TableHead>
                                <TableHead>Quantity</TableHead>
                                <TableHead>Urgency</TableHead>
                                <TableHead>Requested By</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Purchase requisition</TableHead>
                                <TableHead>Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {requests.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center text-muted-foreground">
                                        No requests found.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                requests.map((request) => (
                                    <TableRow key={request.id}>
                                        <TableCell>{request.requestNumber ?? request.id}</TableCell>
                                        <TableCell>{request.partId}{request.partName ? ` - ${request.partName}` : ''}</TableCell>
                                        <TableCell>{request.quantity}</TableCell>
                                        <TableCell>
                                            <Badge variant={request.urgency === 'Critical' || request.urgency === 'High' ? 'destructive' : 'secondary'}>
                                                {request.urgency}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>{request.requestedBy}</TableCell>
                                        <TableCell>
                                            <Badge variant={request.status === 'Approved' ? 'default' : 'secondary'}>
                                                {request.status}
                                            </Badge>
                                            {request.rejectionReason && (
                                                <div className="text-xs text-muted-foreground mt-1">{request.rejectionReason}</div>
                                            )}
                                        </TableCell>
                                        <TableCell>{request.purchaseRequisitionNumber ?? '-'}</TableCell>
                                        <TableCell>
                                            {request.status === 'Pending Approval' && rejectingId !== request.id && (
                                                <div className="flex gap-2">
                                                    <Button size="sm" variant="outline" disabled={busyId === request.id} onClick={() => handleAction(request.id, 'Approved')}>Approve</Button>
                                                    <Button size="sm" className="bg-red-500 hover:bg-red-600 text-white" disabled={busyId === request.id} onClick={() => { setRejectingId(request.id); setRejectReason(''); }}>Reject</Button>
                                                </div>
                                            )}
                                            {rejectingId === request.id && (
                                                <div className="flex gap-2 items-center">
                                                    <Input
                                                        value={rejectReason}
                                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRejectReason(e.target.value)}
                                                        placeholder="Reason"
                                                        className="h-8 w-40"
                                                    />
                                                    <Button size="sm" className="bg-red-500 hover:bg-red-600 text-white" disabled={!rejectReason.trim() || busyId === request.id} onClick={() => handleAction(request.id, 'Rejected', rejectReason.trim())}>Confirm</Button>
                                                    <Button size="sm" variant="outline" onClick={() => setRejectingId(null)}>Cancel</Button>
                                                </div>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
};

export default EmergencySpares;
