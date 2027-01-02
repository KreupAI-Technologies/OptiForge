'use client';

import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import {
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Plus,
  Send,
  History,
  Users,
  Trash2,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { AttachmentsService } from '@/services/attachments.service';
import { DailyProgressService, DailyInstallReport } from '@/services/DailyProgressService';

export default function DailyProgressPage() {
    const { id: projectId } = useParams();
    const { toast } = useToast();
    const [reports, setReports] = useState<DailyInstallReport[]>([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    // Form state
    const [reportDate, setReportDate] = useState(new Date().toISOString().split('T')[0]);
    const [workDone, setWorkDone] = useState('');
    const [plannedForTomorrow, setPlannedForTomorrow] = useState('');
    const [issuesEncountered, setIssuesEncountered] = useState('');
    const [overallProgress, setOverallProgress] = useState(0);
    const [manpowerCount, setManpowerCount] = useState(0);
    const [isSiteCleaned, setIsSiteCleaned] = useState(false);
    const [progressPhotos, setProgressPhotos] = useState<string[]>([]);
    const [cleaningPhotos, setCleaningPhotos] = useState<string[]>([]);

    useEffect(() => {
        loadReports();
    }, [projectId]);

    const loadReports = async () => {
        setLoading(true);
        try {
            const data = await DailyProgressService.getReports(projectId as string);
            setReports(data);
        } catch (error) {
            console.error('Failed to load reports:', error);
            toast({
                title: 'Error',
                description: 'Failed to load progress reports',
                variant: 'destructive',
            });
        } finally {
            setLoading(false);
        }
    };

    const [notifyClient, setNotifyClient] = useState(true);
    const [uploading, setUploading] = useState(false);

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'progress' | 'cleaning') => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setUploading(true);
        try {
            const saved = await AttachmentsService.upload(file, 'project', String(projectId));
            const url = AttachmentsService.downloadUrl(saved.id);
            if (type === 'progress') setProgressPhotos((photos) => [...photos, url]);
            else setCleaningPhotos((photos) => [...photos, url]);
        } catch (error) {
            toast({
                title: 'Photo not uploaded',
                description: error instanceof Error ? error.message : 'Please try again.',
                variant: 'destructive',
            });
        } finally {
            setUploading(false);
        }
    };

    const handleSubmitReport = async () => {
        if (!workDone) {
            toast({
                title: 'Missing Information',
                description: 'Please describe the work completed today.',
                variant: 'destructive',
            });
            return;
        }

        setSubmitting(true);
        try {
            const saved = await DailyProgressService.createReport({
                projectId: projectId as string,
                reportDate: new Date(reportDate).toISOString(),
                workDone,
                plannedForTomorrow,
                issuesEncountered,
                overallProgress,
                manpowerCount,
                isSiteCleaned,
                progressPhotos,
                cleaningPhotos,
                isClientNotified: notifyClient,
            });

            toast({
                title: 'Success',
                description: !notifyClient
                    ? 'Daily report saved.'
                    : saved.isClientNotified
                        ? 'Daily report saved and mailed to the client.'
                        : `Daily report saved. The client was not mailed: ${saved.clientNotice ?? 'the e-mail could not be sent'}.`,
            });

            // Reset form
            setWorkDone('');
            setPlannedForTomorrow('');
            setIssuesEncountered('');
            setProgressPhotos([]);
            setCleaningPhotos([]);
            setIsSiteCleaned(false);

            loadReports();
        } catch (error) {
            console.error('Failed to submit report:', error);
            toast({
                title: 'Submission Failed',
                description: 'There was an error saving the daily report.',
                variant: 'destructive',
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex-1 space-y-2 p-3 pt-3">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">Daily Progress & Cleaning</h1>
                    <p className="text-muted-foreground">
                        Record the day's work on site and mail the report to the client.
                    </p>
                </div>
                <div className="flex items-center space-x-2">
                    <Badge variant="outline" className="h-8">
                        <Calendar className="mr-2 h-4 w-4" />
                        {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </Badge>
                </div>
            </div>

            <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-7">
                {/* Submission Form */}
                <Card className="col-span-4 border-2 border-blue-100">
                    <CardHeader className="bg-blue-50/50 rounded-t-lg">
                        <CardTitle className="flex items-center gap-2">
                            <Plus className="h-4 w-4 text-blue-600" />
                            Submit Daily Report
                        </CardTitle>
                        <CardDescription>
                            Complete this report at the end of each shift.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Report Date</label>
                                <input
                                    type="date"
                                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                    value={reportDate}
                                    onChange={(e) => setReportDate(e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Manpower Count</label>
                                <div className="relative">
                                    <Users className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                                    <input
                                        type="number"
                                        placeholder="0"
                                        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                                        value={manpowerCount}
                                        onChange={(e) => setManpowerCount(Number(e.target.value))}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Work Completed Today</label>
                            <textarea
                                placeholder="Describe the main tasks finished today..."
                                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                                value={workDone}
                                onChange={(e) => setWorkDone(e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Planned for Tomorrow</label>
                            <textarea
                                placeholder="What is the focus for the next shift?"
                                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                                value={plannedForTomorrow}
                                onChange={(e) => setPlannedForTomorrow(e.target.value)}
                            />
                        </div>

                        <div className="flex items-center space-x-2 bg-green-50 p-3 rounded-lg border border-green-200">
                            <input
                                type="checkbox"
                                id="cleaning"
                                className="h-5 w-5 rounded border-green-300 text-green-600"
                                checked={isSiteCleaned}
                                onChange={(e) => setIsSiteCleaned(e.target.checked)}
                            />
                            <label htmlFor="cleaning" className="flex items-center gap-2 text-sm font-semibold text-green-800">
                                <Sparkles className="h-4 w-4" />
                                Daily Site Cleaning Completed
                            </label>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Progress Photos</label>
                                <div className="flex flex-wrap gap-2">
                                    {progressPhotos.map((p, i) => (
                                        <div key={i} className="relative h-16 w-16 bg-gray-100 rounded border overflow-hidden">
                                            <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-400">Photo</div>
                                            <button onClick={() => setProgressPhotos(progressPhotos.filter((_, idx) => idx !== i))} className="absolute top-1 right-1 bg-white rounded-full p-0.5 hover:bg-white text-destructive">
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    ))}
                                    <label className="h-16 w-16 flex flex-col items-center justify-center border-2 border-dashed rounded-lg cursor-pointer hover:bg-gray-50 border-gray-300">
                                        <Camera className="h-4 w-4 text-gray-400" />
                                        <span className="text-xs text-gray-400">Add</span>
                                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoUpload(e, 'progress')} />
                                    </label>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Cleaning Proof</label>
                                <div className="flex flex-wrap gap-2">
                                    {cleaningPhotos.map((p, i) => (
                                        <div key={i} className="relative h-16 w-16 bg-gray-100 rounded border overflow-hidden text-green-600 border-green-200">
                                            <div className="absolute inset-0 flex items-center justify-center text-xs text-green-400">Proof</div>
                                            <button onClick={() => setCleaningPhotos(cleaningPhotos.filter((_, idx) => idx !== i))} className="absolute top-1 right-1 bg-white rounded-full p-0.5 hover:bg-white text-destructive">
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        </div>
                                    ))}
                                    <label className="h-16 w-16 flex flex-col items-center justify-center border-2 border-dashed rounded-lg cursor-pointer hover:bg-green-50 border-green-300">
                                        <Camera className="h-4 w-4 text-green-400" />
                                        <span className="text-xs text-green-400">Add</span>
                                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoUpload(e, 'cleaning')} />
                                    </label>
                                </div>
                            </div>
                        </div>

                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={notifyClient} onChange={(e) => setNotifyClient(e.target.checked)} />
                            Mail this report to the client
                        </label>

                        <Button
                            className="w-full"
                            disabled={submitting || uploading}
                            onClick={handleSubmitReport}
                        >
                            {submitting ? (
                                <>
                                    <Clock className="mr-2 h-4 w-4 animate-spin" />
                                    Submitting...
                                </>
                            ) : (
                                <>
                                    <Send className="mr-2 h-4 w-4" />
                                    {notifyClient ? 'Submit and mail the client' : 'Submit report'}
                                </>
                            )}
                        </Button>
                    </CardContent>
                </Card>

                {/* History Sidebar */}
                <Card className="col-span-3 bg-gray-50/50">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <History className="h-4 w-4 text-muted-foreground" />
                            Recent reports
                        </CardTitle>
                        <CardDescription>
                            The latest daily reports of this project.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        <div className="divide-y divide-gray-100 max-h-[600px] overflow-y-auto">
                            {loading ? (
                                <div className="p-3 text-center text-muted-foreground flex flex-col items-center gap-2">
                                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                                    Loading history...
                                </div>
                            ) : reports.length === 0 ? (
                                <div className="p-3 text-center text-muted-foreground">
                                    No reports submitted yet.
                                </div>
                            ) : reports.map((report) => (
                                <div key={report.id} className="p-3 hover:bg-white transition-colors group cursor-pointer">
                                    <div className="flex items-start justify-between">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <p className="font-semibold text-blue-900">
                                                    {dateText(report.reportDate, 'en-GB', {
                                                        weekday: 'short',
                                                        month: 'short',
                                                        day: 'numeric'
                                                    })}
                                                </p>
                                                {report.isSiteCleaned && (
                                                    <Badge className="bg-green-100 text-green-700 border-green-200">
                                                        <Sparkles className="h-3 w-3 mr-1" />
                                                        Clean
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="text-sm line-clamp-2 text-gray-600">
                                                {report.workDone}
                                            </p>
                                            <div className="flex items-center gap-3 text-xs text-muted-foreground pt-1">
                                                <span className="flex items-center gap-1">
                                                    <Camera className="h-3 w-3" />
                                                    {(report.progressPhotos ?? []).length + (report.cleaningPhotos ?? []).length} Photos
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <Users className="h-3 w-3" />
                                                    {report.manpowerCount} Workers
                                                </span>
                                                {report.isClientNotified && (
                                                    <span className="flex items-center gap-1 text-green-600">
                                                        <CheckCircle2 className="h-3 w-3" />
                                                        Sent
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <ChevronRight className="h-4 w-4 text-gray-300 group-hover:text-blue-500 transition-colors" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
