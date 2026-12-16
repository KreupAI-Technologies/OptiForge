import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Not, Repository } from 'typeorm';
import { HandoverCertificate, HandoverStatus } from '../entities/handover-certificate.entity';
import { InstallationTask, InstallationStatus } from '../entities/installation-task.entity';
import { SiteIssueEntity } from '../entities/site-issue.entity';
import { ProjectTask } from '../entities/project-task.entity';
import { Project, ProjectStatus } from '../../project/entities/project.entity';
import { Invoice, InvoiceStatus } from '../../finance/entities/invoice.entity';

export interface ClosureOpenItem {
    key: 'installation' | 'snags' | 'tasks' | 'billing';
    label: string;
    open: number;
}

const CLOSED_ISSUE = ['Resolved', 'Closed', 'resolved', 'closed', 'Cancelled', 'cancelled'];
const CLOSED_TASK = ['completed', 'Completed', 'done', 'Done', 'cancelled', 'Cancelled'];
const NOT_BILLED = [InvoiceStatus.DRAFT, InvoiceStatus.CANCELLED, InvoiceStatus.VOID, InvoiceStatus.PAID];

/**
 * Project closure: the project can only be handed over and closed when nothing
 * is left open (installation tasks, site snags, project tasks, unpaid invoices).
 * Signing the handover certificate closes the project.
 */
@Injectable()
export class ProjectClosureService {
    constructor(
        @InjectRepository(HandoverCertificate)
        private certificateRepository: Repository<HandoverCertificate>,
        @InjectRepository(InstallationTask)
        private installationRepository: Repository<InstallationTask>,
        @InjectRepository(Project)
        private projectRepository: Repository<Project>,
        @InjectRepository(SiteIssueEntity)
        private siteIssueRepository: Repository<SiteIssueEntity>,
        @InjectRepository(ProjectTask)
        private taskRepository: Repository<ProjectTask>,
        @InjectRepository(Invoice)
        private invoiceRepository: Repository<Invoice>,
    ) { }

    async openItems(projectId: string): Promise<ClosureOpenItem[]> {
        const [installation, snags, tasks, unpaid] = await Promise.all([
            this.installationRepository.count({ where: { projectId, status: Not(InstallationStatus.DONE) } }),
            this.siteIssueRepository.count({ where: { projectId, status: Not(In(CLOSED_ISSUE)) } }),
            this.taskRepository.count({ where: { projectId, status: Not(In(CLOSED_TASK)) } }),
            this.invoiceRepository.count({
                where: { projectId, status: Not(In(NOT_BILLED)), balanceAmount: MoreThan(0) },
            }),
        ]);
        return [
            { key: 'installation', label: 'Installation tasks not done', open: installation },
            { key: 'snags', label: 'Open site issues / snags', open: snags },
            { key: 'tasks', label: 'Open project tasks', open: tasks },
            { key: 'billing', label: 'Invoices with a balance due', open: unpaid },
        ];
    }

    async getProjectClosureStatus(projectId: string) {
        const project = await this.projectRepository.findOne({ where: { id: projectId } });
        if (!project) throw new NotFoundException('Project not found');
        const items = await this.openItems(projectId);
        const open = (k: ClosureOpenItem['key']) => items.find((i) => i.key === k)!.open;
        const certificate = await this.getCertificate(projectId);
        return {
            projectStatus: project.status,
            snagClearance: open('installation') === 0 && open('snags') === 0,
            tasksComplete: open('tasks') === 0,
            billingCleared: open('billing') === 0,
            handoverReady: items.every((i) => i.open === 0),
            openItems: items,
            certificate,
        };
    }

    async initiateHandover(projectId: string, feedback?: { rating?: number; feedback?: string }): Promise<HandoverCertificate> {
        const stats = await this.getProjectClosureStatus(projectId);
        if (!stats.handoverReady) {
            const open = stats.openItems.filter((i) => i.open > 0).map((i) => `${i.open} ${i.label.toLowerCase()}`);
            throw new BadRequestException(`Project is not ready for closure: ${open.join(', ')}.`);
        }
        const existing = await this.certificateRepository.findOne({ where: { projectId, status: HandoverStatus.PENDING } });
        if (existing) return existing;

        const cert = this.certificateRepository.create({
            projectId,
            status: HandoverStatus.PENDING,
            closureRating: feedback?.rating ?? undefined,
            closureFeedback: feedback?.feedback ?? undefined,
        });
        return this.certificateRepository.save(cert);
    }

    /** Client signs the handover: the certificate is signed and the project is closed. */
    async signHandover(certId: string, signatory: string, title: string): Promise<HandoverCertificate> {
        if (!signatory?.trim() || !title?.trim()) throw new BadRequestException('Signatory name and title are required.');
        const cert = await this.certificateRepository.findOne({ where: { id: certId } });
        if (!cert) throw new NotFoundException('Certificate not found');
        if (cert.status === HandoverStatus.SIGNED) throw new ConflictException('Certificate is already signed.');

        const stats = await this.getProjectClosureStatus(cert.projectId);
        if (!stats.handoverReady) {
            throw new BadRequestException('Items were re-opened since the handover started; clear them before signing.');
        }

        cert.clientSignatory = signatory.trim();
        cert.signatoryTitle = title.trim();
        cert.signedAt = new Date();
        cert.status = HandoverStatus.SIGNED;
        const saved = await this.certificateRepository.save(cert);

        const project = await this.projectRepository.findOne({ where: { id: cert.projectId } });
        if (project) {
            project.status = ProjectStatus.COMPLETED;
            project.progress = 100;
            if (!project.endDate) project.endDate = new Date();
            await this.projectRepository.save(project);
        }
        return saved;
    }

    async getCertificate(projectId: string): Promise<HandoverCertificate | null> {
        return this.certificateRepository.findOne({ where: { projectId }, order: { createdAt: 'DESC' } });
    }
}
