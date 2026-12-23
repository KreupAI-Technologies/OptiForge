'use client';

import { dateText } from '@/lib/date-text';
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, Phone, Plus, Send, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
    LogisticsService,
    type DeliveryCoordinationDto,
    type NotificationLogDto,
    type NotifyRecipientDto,
} from '@/services/logistics.service';
import { deliverySummary, notifyMessage, type NotifyShipment } from './project-notify';

export interface NotifyProject {
    id: string;
    name: string;
    clientName: string;
    projectCode?: string;
}

interface Row extends NotifyRecipientDto {
    key: string;
    selected: boolean;
}

interface Result extends NotifyRecipientDto {
    delivered: boolean;
    reason?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

/**
 * Tells a project's transporter or site team about a delivery by email:
 * recipients come from the project's shipments, carriers, drivers, installers
 * and site contact (more can be added by hand), the message from its
 * shipments and delivery coordination. Shows who the email reached.
 */
export default function ProjectNotifyPanel({
    project,
    audience,
    coordination,
    onSent,
}: {
    project: NotifyProject;
    audience: 'transporter' | 'site';
    coordination: DeliveryCoordinationDto | null;
    onSent: (log: NotificationLogDto, recipients: NotifyRecipientDto[]) => Promise<void> | void;
}) {
    const woNumber = project.projectCode || project.id;
    const [rows, setRows] = useState<Row[]>([]);
    const [shipments, setShipments] = useState<NotifyShipment[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [extraName, setExtraName] = useState('');
    const [extraEmail, setExtraEmail] = useState('');
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const [results, setResults] = useState<{ status: string; list: Result[] } | null>(null);

    useEffect(() => {
        let active = true;
        setLoading(true);
        Promise.all([
            LogisticsService.getNotifyRecipients(project.id, audience, woNumber),
            LogisticsService.getProjectShipments(project.id),
        ])
            .then(([recipients, ships]) => {
                if (!active) return;
                setRows(recipients.map((r, i) => ({ ...r, key: `${r.source ?? 'r'}-${i}`, selected: !!r.email })));
                setShipments(Array.isArray(ships) ? ships : []);
                setLoadError(null);
            })
            .catch((e) => active && setLoadError(e instanceof Error ? e.message : 'Failed to load recipients'))
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [project.id, audience, woNumber]);

    const summary = useMemo(() => deliverySummary(shipments, coordination), [shipments, coordination]);

    // Draft the message once the data is in; the user can edit it after.
    useEffect(() => {
        if (loading) return;
        const m = notifyMessage(audience, project, summary, '');
        setSubject(m.subject);
        setMessage(m.message);
    }, [loading, audience, project, summary]);

    const selected = rows.filter((r) => r.selected && r.email);

    const addRecipient = () => {
        const email = extraEmail.trim();
        if (!EMAIL.test(email)) return;
        setRows((prev) => [
            ...prev,
            { key: `manual-${Date.now()}`, name: extraName.trim() || email, email, role: 'Added by hand', source: 'manual', selected: true },
        ]);
        setExtraName('');
        setExtraEmail('');
    };

    const send = async () => {
        setSending(true);
        setSendError(null);
        try {
            const recipients = selected.map(({ name, role, phone, email, source }) => ({ name, role, phone, email, source }));
            const log = await LogisticsService.notify({
                audience,
                channel: 'email',
                projectId: project.id,
                woNumber,
                coordinationId: coordination?.id,
                subject,
                message,
                recipients,
            });
            let list: Result[] = [];
            try {
                list = JSON.parse(log.recipients ?? '[]');
            } catch {
                list = [];
            }
            setResults({ status: log.status, list });
            if (log.status !== 'failed') await onSent(log, recipients);
        } catch (e) {
            setSendError(e instanceof Error ? e.message : 'Failed to send');
        } finally {
            setSending(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center gap-2 text-gray-500 py-6">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading recipients and shipments…
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {loadError && <p className="text-sm text-red-600">{loadError}</p>}

            <Card>
                <CardHeader>
                    <CardTitle>Delivery</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                    <div>
                        <div className="text-muted-foreground">Shipments</div>
                        <div className="font-medium">{(summary.shipments ?? []).join(', ') || 'None yet'}</div>
                    </div>
                    <div>
                        <div className="text-muted-foreground">Destination</div>
                        <div className="font-medium">{summary.destination || '—'}</div>
                    </div>
                    <div>
                        <div className="text-muted-foreground">{audience === 'transporter' ? 'Pickup date' : 'Delivery date'}</div>
                        <div className="font-medium">
                            {(() => {
                                const d = audience === 'transporter' ? summary.pickupDate : summary.deliveryDate;
                                return d ? dateText(d) : '—';
                            })()}
                        </div>
                    </div>
                    <div>
                        <div className="text-muted-foreground">Packages / weight</div>
                        <div className="font-medium">
                            {summary.packages || '—'} / {summary.weightKg ? `${summary.weightKg} kg` : '—'}
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Recipients</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    {rows.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                            {audience === 'transporter'
                                ? 'No carrier or driver is assigned to this project\'s shipments yet. Add an email below.'
                                : 'No installation team or site contact is recorded for this project yet. Add an email below.'}
                        </p>
                    )}
                    {rows.map((r) => (
                        <label
                            key={r.key}
                            className={`flex items-start gap-3 p-3 rounded-lg border ${r.selected ? 'border-orange-600 bg-orange-50' : ''} ${r.email ? 'cursor-pointer' : 'opacity-60'}`}
                        >
                            <input
                                type="checkbox"
                                className="h-4 w-4 mt-1"
                                checked={r.selected}
                                disabled={!r.email}
                                onChange={() => setRows((prev) => prev.map((x) => (x.key === r.key ? { ...x, selected: !x.selected } : x)))}
                            />
                            <div className="text-sm">
                                <div className="font-medium">{r.name}</div>
                                {r.role && <Badge variant="outline" className="mt-1">{r.role}</Badge>}
                                <div className="mt-1 text-muted-foreground flex flex-wrap gap-3">
                                    <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{r.email || 'no email on record'}</span>
                                    {r.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{r.phone}</span>}
                                </div>
                            </div>
                        </label>
                    ))}
                    <div className="flex flex-wrap gap-2 pt-2">
                        <input
                            value={extraName}
                            onChange={(e) => setExtraName(e.target.value)}
                            placeholder="Name"
                            className="h-8 flex-1 min-w-[8rem] rounded border border-gray-300 px-2 text-sm"
                        />
                        <input
                            value={extraEmail}
                            onChange={(e) => setExtraEmail(e.target.value)}
                            placeholder="Email"
                            type="email"
                            className="h-8 flex-1 min-w-[12rem] rounded border border-gray-300 px-2 text-sm"
                        />
                        <Button type="button" variant="outline" onClick={addRecipient} disabled={!EMAIL.test(extraEmail.trim())}>
                            <Plus className="h-4 w-4 mr-1" /> Add
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Email</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    <input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                    <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        rows={12}
                        className="py-1.5 w-full font-mono rounded border border-gray-300 px-2 text-sm"
                    />
                </CardContent>
            </Card>

            {sendError && <p className="text-sm text-red-600">{sendError}</p>}
            {results && (
                <Card className={results.status === 'sent' ? 'border-green-300' : 'border-yellow-300'}>
                    <CardContent className="pt-3 space-y-1 text-sm">
                        {(results.list ?? []).map((r, i) => (
                            <div key={i} className="flex items-center gap-2">
                                {r.delivered ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-red-600" />}
                                <span>{r.name} ({r.email || 'no email'})</span>
                                {!r.delivered && r.reason && <span className="text-red-600">: {r.reason}</span>}
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}

            <div className="flex justify-end">
                <Button onClick={send} disabled={sending || selected.length === 0 || !subject.trim() || !message.trim()} size="lg">
                    {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                    Send email ({selected.length})
                </Button>
            </div>
        </div>
    );
}
