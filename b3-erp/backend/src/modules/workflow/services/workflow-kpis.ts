/**
 * Per-type KPIs over approval workflow runs. Pure: the analytics service feeds
 * it the runs it already derived from workflow_approvals + approval_steps.
 */
export interface WorkflowRun {
    workflowType: string;
    startTime: Date;
    endTime?: Date;
    totalDuration?: number; // hours
    rejected: boolean;
    slaStatus: 'met' | 'breached';
}

export interface WorkflowTypeKpi {
    workflowType: string;
    total: number;
    completed: number;
    approved: number;
    rejected: number;
    pending: number;
    /** approved / decided, null when nothing has been decided. */
    approvalRate: number | null;
    slaComplianceRate: number | null;
    averageHours: number | null;
    minHours: number | null;
    maxHours: number | null;
    lastStartedAt: string | null;
    /** Runs started in the last 7 days vs the 7 days before. */
    startedLast7Days: number;
    startedPrior7Days: number;
}

export interface WorkflowDayKpi {
    startedToday: number;
    completedToday: number;
    rejectedToday: number;
    busiestHour: number | null; // 0-23, local server time, by runs started today
}

const DAY_MS = 24 * 60 * 60 * 1000;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function workflowTypeKpis(runs: WorkflowRun[], now: Date): WorkflowTypeKpi[] {
    const groups = new Map<string, WorkflowRun[]>();
    for (const run of runs) {
        const key = run.workflowType || 'Unspecified';
        const list = groups.get(key) ?? [];
        list.push(run);
        groups.set(key, list);
    }
    const weekAgo = now.getTime() - 7 * DAY_MS;
    const twoWeeksAgo = now.getTime() - 14 * DAY_MS;
    return [...groups.entries()].map(([workflowType, list]) => {
        const completed = list.filter(r => r.endTime);
        const rejected = completed.filter(r => r.rejected).length;
        const approved = completed.length - rejected;
        const durations = completed.map(r => r.totalDuration).filter((d): d is number => typeof d === 'number');
        const met = list.filter(r => r.slaStatus === 'met').length;
        const last = list.reduce<Date | null>((acc, r) => (!acc || r.startTime > acc ? r.startTime : acc), null);
        return {
            workflowType,
            total: list.length,
            completed: completed.length,
            approved,
            rejected,
            pending: list.length - completed.length,
            approvalRate: completed.length ? round1((approved / completed.length) * 100) : null,
            slaComplianceRate: list.length ? round1((met / list.length) * 100) : null,
            averageHours: durations.length ? round1(durations.reduce((s, d) => s + d, 0) / durations.length) : null,
            minHours: durations.length ? round1(Math.min(...durations)) : null,
            maxHours: durations.length ? round1(Math.max(...durations)) : null,
            lastStartedAt: last ? last.toISOString() : null,
            startedLast7Days: list.filter(r => r.startTime.getTime() >= weekAgo).length,
            startedPrior7Days: list.filter(r => r.startTime.getTime() >= twoWeeksAgo && r.startTime.getTime() < weekAgo).length,
        };
    }).sort((a, b) => b.total - a.total || a.workflowType.localeCompare(b.workflowType));
}

export function workflowDayKpi(runs: WorkflowRun[], now: Date): WorkflowDayKpi {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const today = (d?: Date) => !!d && d >= start && d <= now;
    const started = runs.filter(r => today(r.startTime));
    const hours = new Map<number, number>();
    for (const r of started) hours.set(r.startTime.getHours(), (hours.get(r.startTime.getHours()) ?? 0) + 1);
    let busiestHour: number | null = null;
    hours.forEach((count, hour) => {
        if (busiestHour === null || count > (hours.get(busiestHour) ?? 0)) busiestHour = hour;
    });
    const ended = runs.filter(r => today(r.endTime));
    return {
        startedToday: started.length,
        completedToday: ended.length,
        rejectedToday: ended.filter(r => r.rejected).length,
        busiestHour,
    };
}
