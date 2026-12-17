import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, ObjectLiteral, Repository } from 'typeorm';
import { advisoryTransactionLock } from '../../../common/numbering';
import { DispatchRecord, DispatchStatus } from '../entities/dispatch-record.entity';
import { SiteReadiness, ReadinessStatus } from '../entities/site-readiness.entity';
import { InstallationTask, InstallationStatus } from '../entities/installation-task.entity';
import { PackagingCrate, CrateStatus } from '../entities/packaging-crate.entity';
import { DailyInstallReport } from '../entities/daily-install-report.entity';
import { InstallationTeamAssignment } from '../entities/installation-team-assignment.entity';
import { HandoverChecklistStep, HandoverStepStatus } from '../entities/handover-checklist-step.entity';
import { ToolDeployment } from '../entities/tool-deployment.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';

/**
 * The 8 standard client-handover checklist steps (workflow items 8.13–8.20).
 * Seeded lazily on first read of a project's checklist.
 */
export const STANDARD_HANDOVER_STEPS: { stepNo: number; title: string }[] = [
    { stepNo: 1, title: 'Work Photos Uploaded' },
    { stepNo: 2, title: 'Client Daily Reviews Completed' },
    { stepNo: 3, title: 'Final Approval Obtained' },
    { stepNo: 4, title: 'Site Cleaning Complete' },
    { stepNo: 5, title: 'Tools Returned' },
    { stepNo: 6, title: 'Handover Ceremony Done' },
    { stepNo: 7, title: 'Client Signature Captured' },
    { stepNo: 8, title: 'Project Closed' },
];

/** Standard site-readiness checks seeded for every project (phase 7.7). */
export const STANDARD_READINESS_CHECKS: string[] = [
    'Civil Work & Flooring Complete',
    'Electrical Power Availability',
    'Plumbing & Drain Points Ready',
    'Gas Line & Exhaust Provision',
    'Site Access & Storage Area',
];

/** Standard installation stages seeded as field tasks (workflow 8.4–8.12). */
export const STANDARD_INSTALLATION_TASKS: string[] = [
    'Trial Wall Installation',
    'Cabinet Alignment',
    'Accessory Fixing',
    'Final Alignment',
    'Kitchen Cleaning',
    'Final Inspection',
];

/** workDone prefix of the report confirmAttendance records; it carries no measured progress. */
export const ATTENDANCE_REPORT_PREFIX = 'Site attendance confirmed';
const isAttendanceOnly = (r: DailyInstallReport) => (r.workDone ?? '').startsWith(ATTENDANCE_REPORT_PREFIX);

/**
 * Seeds a project's standard list once, even when two first requests race (the
 * field page loads from an effect, so a double mount is enough): a
 * transaction-scoped advisory lock on (list, project) serializes the
 * check-then-insert, and the loser sees the winner's rows.
 */
export async function seedProjectListOnce<T extends ObjectLiteral>(
    manager: EntityManager,
    entity: new () => T,
    projectId: string,
    order: Record<string, 'ASC' | 'DESC'>,
    build: () => Array<Partial<T>>,
): Promise<T[]> {
    const where = { projectId } as any;
    const existing = await manager.getRepository(entity).find({ where, order: order as any });
    if (existing.length > 0) return existing;
    return manager.transaction(async (m) => {
        const repo = m.getRepository(entity);
        await advisoryTransactionLock(m, `${repo.metadata.tableName}:seed:${projectId}`);
        const again = await repo.find({ where, order: order as any });
        if (again.length > 0) return again;
        // now() is fixed for the whole transaction, so give each row its own
        // createdAt to keep the list order on later reads.
        const base = Date.now();
        const hasCreatedAt = !!repo.metadata.findColumnWithPropertyName('createdAt');
        const rows = build().map((row, i) =>
            repo.create((hasCreatedAt ? { ...row, createdAt: new Date(base + i) } : row) as any),
        );
        return repo.save(rows as any) as Promise<T[]>;
    });
}

/** The project's handover checklist, seeding the 8 standard steps on first access. */
export function seedHandoverChecklist(manager: EntityManager, projectId: string): Promise<HandoverChecklistStep[]> {
    return seedProjectListOnce(manager, HandoverChecklistStep, projectId, { stepNo: 'ASC' }, () =>
        STANDARD_HANDOVER_STEPS.map((step) => ({
            projectId,
            stepNo: step.stepNo,
            title: step.title,
            status: HandoverStepStatus.PENDING,
        })),
    );
}

const currentUser = (): string | undefined => TenantContext.current()?.username ?? TenantContext.current()?.userId;

@Injectable()
export class LogisticsInstallationService {
    constructor(
        @InjectRepository(DispatchRecord)
        private dispatchRepository: Repository<DispatchRecord>,
        @InjectRepository(SiteReadiness)
        private readinessRepository: Repository<SiteReadiness>,
        @InjectRepository(InstallationTask)
        private installationRepository: Repository<InstallationTask>,
        @InjectRepository(PackagingCrate)
        private crateRepository: Repository<PackagingCrate>,
        @InjectRepository(DailyInstallReport)
        private dailyReportRepository: Repository<DailyInstallReport>,
        @InjectRepository(InstallationTeamAssignment)
        private teamRepository: Repository<InstallationTeamAssignment>,
        @InjectRepository(HandoverChecklistStep)
        private handoverRepository: Repository<HandoverChecklistStep>,
        @InjectRepository(ToolDeployment)
        private toolRepository: Repository<ToolDeployment>,
    ) { }

    // --- Site Readiness ---

    /** Read a project's site-readiness checks, seeding the standard list on first access. */
    async getReadiness(projectId: string): Promise<SiteReadiness[]> {
        return seedProjectListOnce(this.readinessRepository.manager, SiteReadiness, projectId, { createdAt: 'ASC' }, () =>
            STANDARD_READINESS_CHECKS.map((item) => ({ projectId, item, status: ReadinessStatus.WAITING })),
        );
    }

    async addReadinessCheck(projectId: string, data: { item: string; notes?: string }): Promise<SiteReadiness> {
        await this.getReadiness(projectId);
        return this.readinessRepository.save(
            this.readinessRepository.create({ projectId, item: data.item.trim(), notes: data.notes, status: ReadinessStatus.WAITING }),
        );
    }

    async updateReadiness(
        id: string,
        data: { status?: ReadinessStatus; notes?: string; photos?: string[] },
    ): Promise<SiteReadiness> {
        const check = await this.readinessRepository.findOne({ where: { id } });
        if (!check) throw new NotFoundException('Readiness check not found');
        if (data.status !== undefined) {
            check.status = data.status;
            check.verifiedBy = (data.status === ReadinessStatus.READY ? currentUser() : null) as any;
        }
        if (data.notes !== undefined) check.notes = data.notes;
        if (data.photos !== undefined) check.photos = data.photos;
        return this.readinessRepository.save(check);
    }

    /**
     * The installer team confirms it reached site. Only allowed once every
     * readiness check is READY; recorded as the day's install report.
     */
    async confirmAttendance(
        projectId: string,
        data: { manpowerCount?: number; notes?: string },
    ): Promise<DailyInstallReport> {
        const checks = await this.getReadiness(projectId);
        const pending = checks.filter((c) => c.status !== ReadinessStatus.READY);
        if (pending.length > 0) {
            throw new BadRequestException(
                `Site is not ready: ${pending.map((c) => c.item).join(', ')} still pending`,
            );
        }
        const team = await this.teamRepository.count({ where: { projectId, isActive: true } });
        const note = data.notes?.trim();
        return this.dailyReportRepository.save(
            this.dailyReportRepository.create({
                projectId,
                workDone: `${ATTENDANCE_REPORT_PREFIX} by ${currentUser() ?? 'installer team'}; all ${checks.length} readiness checks verified.${note ? ' ' + note : ''}`,
                manpowerCount: data.manpowerCount ?? team,
                // Informational only: getProgressSummary skips attendance
                // reports, so this never overrides measured progress.
                overallProgress: await this.latestProgress(projectId),
            }),
        );
    }

    /** The latest measured progress: the newest non-attendance report, else the task average. */
    private async latestProgress(projectId: string): Promise<number> {
        const [reports, tasks] = await Promise.all([
            this.dailyReportRepository.find({ where: { projectId }, order: { reportDate: 'DESC', createdAt: 'DESC' } }),
            this.installationRepository.find({ where: { projectId } }),
        ]);
        const last = reports.find((r) => !isAttendanceOnly(r));
        if (last) return Number(last.overallProgress || 0);
        if (!tasks.length) return 0;
        return Math.round((tasks.reduce((sum, t) => sum + Number(t.progress || 0), 0) / tasks.length) * 100) / 100;
    }

    // --- Dispatch Logic ---

    async checkReadinessForDispatch(projectId: string): Promise<boolean> {
        const checks = await this.readinessRepository.find({ where: { projectId } });
        return checks.every(c => c.status === ReadinessStatus.READY);
    }

    async createDispatch(data: Partial<DispatchRecord>): Promise<DispatchRecord> {
        if (!data.projectId) throw new BadRequestException('Project ID is required');
        const ready = await this.checkReadinessForDispatch(data.projectId);
        if (!ready) {
            throw new BadRequestException('HARD GATE: Site is not READY for dispatch. Please complete all readiness checks.');
        }

        const record = this.dispatchRepository.create(data);
        const saved = await this.dispatchRepository.save(record);

        // Transition project crates to In Transit
        await this.crateRepository.update({ projectId: data.projectId }, { status: CrateStatus.DISPATCHED });

        return saved;
    }

    // --- Field Installation ---

    /** A project's installation tasks, seeding the standard installation stages on first access. */
    async getInstallerTasks(projectId: string): Promise<InstallationTask[]> {
        return seedProjectListOnce(this.installationRepository.manager, InstallationTask, projectId, { createdAt: 'ASC' }, () =>
            STANDARD_INSTALLATION_TASKS.map((taskName) => ({ projectId, taskName, status: InstallationStatus.TODO, progress: 0 })),
        );
    }

    async addInstallerTask(projectId: string, data: { taskName: string; installerId?: string }): Promise<InstallationTask> {
        await this.getInstallerTasks(projectId);
        return this.installationRepository.save(
            this.installationRepository.create({
                projectId,
                taskName: data.taskName.trim(),
                installerId: data.installerId,
                status: InstallationStatus.TODO,
                progress: 0,
            }),
        );
    }

    /**
     * Update a task. Progress and status stay consistent: 100% means done,
     * any progress on a to-do task starts it, and done means 100%.
     */
    async updateInstallationProgress(
        id: string,
        data: { progress?: number; status?: InstallationStatus; completionPhotos?: string[]; snagNotes?: string },
    ): Promise<InstallationTask> {
        const task = await this.installationRepository.findOne({ where: { id } });
        if (!task) throw new NotFoundException('Task not found');
        if (data.progress !== undefined) {
            task.progress = data.progress;
            if (data.status === undefined) {
                if (data.progress >= 100) task.status = InstallationStatus.DONE;
                else if (data.progress > 0 && task.status !== InstallationStatus.BLOCKED) task.status = InstallationStatus.IN_PROGRESS;
                else if (data.progress === 0 && task.status === InstallationStatus.DONE) task.status = InstallationStatus.IN_PROGRESS;
            }
        }
        if (data.status !== undefined) {
            task.status = data.status;
            if (data.status === InstallationStatus.DONE) task.progress = 100;
        }
        if (data.completionPhotos !== undefined) task.completionPhotos = data.completionPhotos;
        if (data.snagNotes !== undefined) task.snagNotes = data.snagNotes;
        return this.installationRepository.save(task);
    }

    /**
     * Field supervisor declares site work complete: every task must be done.
     * Records a 100% daily report so progress, handover and closure see it.
     */
    async completeSite(projectId: string, data: { notes?: string }): Promise<DailyInstallReport> {
        const tasks = await this.getInstallerTasks(projectId);
        const open = tasks.filter((t) => t.status !== InstallationStatus.DONE);
        if (open.length > 0) {
            throw new BadRequestException(
                `${open.length} task(s) are not done yet: ${open.map((t) => t.taskName).join(', ')}`,
            );
        }
        const team = await this.teamRepository.count({ where: { projectId, isActive: true } });
        const note = data.notes?.trim();
        return this.dailyReportRepository.save(
            this.dailyReportRepository.create({
                projectId,
                overallProgress: 100,
                workDone: `Site installation completed (${tasks.length} tasks) by ${currentUser() ?? 'field team'}.${note ? ' ' + note : ''}`,
                manpowerCount: team,
                progressPhotos: tasks.flatMap((t) => t.completionPhotos ?? []),
            }),
        );
    }

    // --- Daily Progress & Cleaning ---

    async createDailyReport(data: Partial<DailyInstallReport>): Promise<DailyInstallReport> {
        const report = this.dailyReportRepository.create(data);
        const saved = await this.dailyReportRepository.save(report);

        if (data.isClientNotified) {
            await this.notifyClientOfProgress(saved.id);
        }

        return saved;
    }

    async getDailyReports(projectId: string): Promise<DailyInstallReport[]> {
        return this.dailyReportRepository.find({
            where: { projectId },
            order: { reportDate: 'DESC', createdAt: 'DESC' },
        });
    }

    async notifyClientOfProgress(reportId: string): Promise<void> {
        const report = await this.dailyReportRepository.findOne({
            where: { id: reportId },
            relations: ['project']
        });
        if (!report) throw new NotFoundException('Report not found');

        // Simulate notification (e.g., sending an email/portal update)
        console.log(`[SIMULATION] Sending daily digest to client ${report.project?.clientContactEmail} for project ${report.project?.name}`);

        report.isClientNotified = true;
        await this.dailyReportRepository.save(report);
    }

    // --- Team Assignment ---

    async getTeam(projectId: string): Promise<InstallationTeamAssignment[]> {
        return this.teamRepository.find({
            where: { projectId, isActive: true },
            order: { createdAt: 'ASC' },
        });
    }

    /**
     * Replace the active installation crew for a project with the supplied
     * members. Existing active members are soft-deactivated so the assignment
     * is idempotent and the latest call is authoritative.
     */
    async assignTeam(
        projectId: string,
        members: Array<{
            installerId?: string;
            installerName: string;
            role?: string;
            skills?: string[];
        }>,
        assignedBy?: string,
    ): Promise<InstallationTeamAssignment[]> {
        if (!Array.isArray(members) || members.length === 0) {
            throw new BadRequestException('At least one team member is required');
        }

        // Deactivate the current crew before recording the new assignment.
        await this.teamRepository.update(
            { projectId, isActive: true },
            { isActive: false },
        );

        const rows = members.map((m) =>
            this.teamRepository.create({
                projectId,
                installerId: m.installerId ?? undefined,
                installerName: m.installerName,
                role: m.role || 'member',
                skills: m.skills ?? undefined,
                assignedBy: assignedBy ?? undefined,
                isActive: true,
            }),
        );

        return this.teamRepository.save(rows);
    }

    // --- Handover Checklist ---

    /** Read the 8-step handover checklist for a project, seeding it on first access. */
    async getHandoverChecklist(projectId: string): Promise<HandoverChecklistStep[]> {
        return seedHandoverChecklist(this.handoverRepository.manager, projectId);
    }

    /** Update a single handover-checklist step's status and/or notes. */
    async updateHandoverStep(
        id: string,
        data: { status?: HandoverStepStatus; notes?: string },
    ): Promise<HandoverChecklistStep> {
        const step = await this.handoverRepository.findOne({ where: { id } });
        if (!step) throw new NotFoundException('Handover checklist step not found');

        if (data.status !== undefined) {
            step.status = data.status;
            step.completedAt =
                data.status === HandoverStepStatus.COMPLETED ? new Date() : (null as any);
        }
        if (data.notes !== undefined) {
            step.notes = data.notes;
        }
        return this.handoverRepository.save(step);
    }

    // --- Read-only aggregate summaries (no new tables) ---

    /**
     * Progress summary aggregated over the project's installation tasks and
     * daily reports. Read-only — computed live from existing records.
     */
    async getProgressSummary(projectId: string) {
        const [tasks, reports] = await Promise.all([
            this.installationRepository.find({ where: { projectId } }),
            this.dailyReportRepository.find({
                where: { projectId },
                order: { reportDate: 'DESC', createdAt: 'DESC' },
            }),
        ]);

        const totalTasks = tasks.length;
        const doneTasks = tasks.filter((t) => t.status === InstallationStatus.DONE).length;
        const inProgressTasks = tasks.filter((t) => t.status === InstallationStatus.IN_PROGRESS).length;
        const blockedTasks = tasks.filter((t) => t.status === InstallationStatus.BLOCKED).length;
        const todoTasks = tasks.filter((t) => t.status === InstallationStatus.TODO).length;

        // Overall progress: prefer the latest reported figure, else the mean of
        // task progress. Attendance confirmations carry no measured progress.
        const latestReport = reports[0];
        const latestMeasured = reports.find((r) => !isAttendanceOnly(r));
        const taskProgressAvg =
            totalTasks > 0
                ? tasks.reduce((sum, t) => sum + Number(t.progress || 0), 0) / totalTasks
                : 0;
        const overallProgress =
            latestMeasured && latestMeasured.overallProgress != null
                ? Number(latestMeasured.overallProgress)
                : Math.round(taskProgressAvg * 100) / 100;

        const photosUploaded = reports.reduce(
            (sum, r) => sum + (Array.isArray(r.progressPhotos) ? r.progressPhotos.length : 0),
            0,
        );
        const issuesLogged = reports.filter((r) => !!r.issuesEncountered).length;
        const siteCleaned = reports.some((r) => r.isSiteCleaned);

        const status =
            overallProgress >= 100
                ? 'complete'
                : overallProgress > 0
                    ? 'in_progress'
                    : 'review_pending';

        return {
            projectId,
            status,
            overallProgress,
            tasks: {
                total: totalTasks,
                done: doneTasks,
                inProgress: inProgressTasks,
                blocked: blockedTasks,
                todo: todoTasks,
            },
            dailyReviews: reports.length,
            photosUploaded,
            issuesLogged,
            siteCleaned,
            latestReportDate: latestReport?.reportDate ?? null,
            latestReportedBy: (latestReport as any)?.reportedBy ?? null,
            manpowerCount: latestReport?.manpowerCount ?? 0,
        };
    }

    /**
     * Management dashboard summary aggregated over tools, crew, readiness,
     * dispatch and daily reports. Read-only — computed live.
     */
    async getManagementSummary(projectId: string) {
        const [tools, team, readiness, crates, reports] = await Promise.all([
            this.toolRepository.find({ where: { projectId } }),
            this.teamRepository.find({ where: { projectId, isActive: true } }),
            this.readinessRepository.find({ where: { projectId } }),
            this.crateRepository.find({ where: { projectId } }),
            this.dailyReportRepository.find({
                where: { projectId },
                order: { reportDate: 'DESC', createdAt: 'DESC' },
            }),
        ]);

        const dispatched = crates.some((c) => c.status === CrateStatus.DISPATCHED);
        const onSite = reports.length > 0;
        const teamAssigned = team.length > 0;
        const readinessReady =
            readiness.length > 0 && readiness.every((r) => r.status === ReadinessStatus.READY);

        const status = onSite
            ? 'on_site'
            : dispatched
                ? 'dispatched'
                : teamAssigned
                    ? 'team_assigned'
                    : tools.length > 0
                        ? 'tools_ready'
                        : 'planning';

        const teamLead = team.find((t) => (t.role || '').toLowerCase() === 'lead');

        return {
            projectId,
            status,
            tools: {
                total: tools.length,
                prepared: tools.length > 0,
                packed: crates.length > 0,
                dispatched,
            },
            crates: {
                total: crates.length,
                dispatched: crates.filter((c) => c.status === CrateStatus.DISPATCHED).length,
            },
            team: {
                assigned: teamAssigned,
                members: team.length,
                teamLead: teamLead?.installerName ?? team[0]?.installerName ?? null,
                notified: reports.some((r) => r.isClientNotified),
            },
            readiness: {
                total: readiness.length,
                ready: readiness.filter((r) => r.status === ReadinessStatus.READY).length,
                allReady: readinessReady,
            },
            scheduledDate: reports[reports.length - 1]?.reportDate ?? null,
        };
    }
}
