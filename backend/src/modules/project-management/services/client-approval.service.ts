import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { runAsCompany } from '../../../common/tenancy';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { escapeHtml } from '../../../common/utils/html-escape';
import { AttachmentsService } from '../../attachments/services/attachments.service';
import { Company } from '../../core/entities/company.entity';
import { EmailService } from '../../notifications/services/email.service';
import { NotificationService } from '../../notifications/services/notification.service';
import { ApprovalStatus, ExternalApproval } from '../../project/entities/external-approval.entity';
import { Project } from '../../project/entities/project.entity';
import { AnswerClientApprovalDto, SignHandoverDto } from '../dto/pm-execution.dto';
import { HandoverCertificate } from '../entities/handover-certificate.entity';
import { PmDesignAssetEntity } from '../entities/pm-design-asset.entity';
import { ProjectClosureService } from './project-closure.service';

/** How long a client can answer. */
const VALID_DAYS = 14;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPEN = [ApprovalStatus.SENT, ApprovalStatus.VIEWED];

/**
 * What a client signs without an account: drawings sent for approval and the
 * handover certificate. The client only holds the link; its token (or the
 * certificate's id) finds the record, and everything after runs as the
 * company that owns it.
 */
@Injectable()
export class ClientApprovalService {
  private readonly logger = new Logger(ClientApprovalService.name);

  constructor(
    @InjectRepository(ExternalApproval)
    private readonly approvals: Repository<ExternalApproval>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(PmDesignAssetEntity)
    private readonly assets: Repository<PmDesignAssetEntity>,
    @InjectRepository(HandoverCertificate)
    private readonly certificates: Repository<HandoverCertificate>,
    private readonly closure: ProjectClosureService,
    private readonly files: AttachmentsService,
    private readonly email: EmailService,
    private readonly notifications: NotificationService,
  ) {}

  // ---- staff ----

  async request(projectId: string, drawingId: string, clientEmail: string) {
    const project = await this.projects.findOne({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');
    const drawing = await this.assets.findOne({ where: { id: drawingId, projectId } });
    if (!drawing) throw new NotFoundException('Drawing not found in this project');

    const approval = await this.approvals.save(
      this.approvals.create({
        projectId,
        attachmentId: drawingId,
        clientEmail: clientEmail.trim(),
        magicToken: randomBytes(32).toString('hex'),
        expiresAt: new Date(Date.now() + VALID_DAYS * 24 * 3600_000),
        status: ApprovalStatus.SENT,
        requestedById: TenantContext.current()?.userId ?? null,
      }),
    );
    const link = `${(process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '')}/public/approval/${approval.magicToken}`;
    const from = await this.companyName();
    const emailSent = await this.email.sendMail(
      approval.clientEmail,
      `Please approve: ${drawing.fileName} (${project.name})`,
      `<p>Hello,</p><p>${escapeHtml(from)} asks you to review <strong>${escapeHtml(drawing.fileName)}</strong> for the project <strong>${escapeHtml(project.name)}</strong>.</p>` +
        `<p><a href="${escapeHtml(link)}">Open the drawing and answer</a></p>` +
        `<p>The link works for ${VALID_DAYS} days.</p>`,
      `${from} asks you to review ${drawing.fileName} for the project ${project.name}.\n\n${link}\n\nThe link works for ${VALID_DAYS} days.`,
    );
    return { ...this.view(approval), link, emailSent };
  }

  async listForProject(projectId: string) {
    const rows = await this.approvals.find({ where: { projectId }, order: { createdAt: 'DESC' } });
    return rows.map((r) => this.view(r));
  }

  /** Without the token: whoever holds it can answer for the client. */
  private view(a: ExternalApproval) {
    return {
      id: a.id,
      projectId: a.projectId,
      attachmentId: a.attachmentId,
      clientEmail: a.clientEmail,
      status: a.status,
      comments: a.comments ?? null,
      answeredBy: a.answeredBy ?? null,
      answeredAt: a.answeredAt ?? null,
      expiresAt: a.expiresAt,
      createdAt: a.createdAt,
    };
  }

  // ---- client, by link ----

  async open(token: string) {
    return this.withApproval(token, async (a) => {
      const answered = !OPEN.includes(a.status);
      const expired = !answered && this.expired(a);
      if (a.status === ApprovalStatus.SENT && !expired) {
        await this.approvals.update(
          { id: a.id, status: ApprovalStatus.SENT },
          { status: ApprovalStatus.VIEWED },
        );
      }
      const [project, drawing, company] = await Promise.all([
        this.projects.findOne({ where: { id: a.projectId } }),
        this.drawing(a),
        this.companyName(),
      ]);
      return {
        reference: a.id.slice(0, 8).toUpperCase(),
        company,
        projectName: project?.name ?? null,
        fileName: drawing?.fileName ?? null,
        category: drawing?.category ?? null,
        version: drawing?.version ?? null,
        hasFile: Boolean(this.attachmentIdOf(drawing)),
        sentAt: a.createdAt,
        expiresAt: a.expiresAt,
        expired,
        status: a.status,
        answeredBy: a.answeredBy ?? null,
        answeredAt: a.answeredAt ?? null,
        comments: a.comments ?? null,
      };
    });
  }

  async file(token: string) {
    return this.withApproval(token, async (a) => {
      if (OPEN.includes(a.status) && this.expired(a)) throw new GoneException('This link expired');
      const id = this.attachmentIdOf(await this.drawing(a));
      if (!id) throw new NotFoundException('The file of this drawing is not available');
      return this.files.getDownloadTarget(id);
    });
  }

  async answer(token: string, input: AnswerClientApprovalDto) {
    const name = input.signatory?.trim();
    if (!name) throw new BadRequestException('Enter your name');
    if (input.status === 'REJECTED' && !input.comments?.trim()) {
      throw new BadRequestException('Say what should change');
    }
    return this.withApproval(token, async (a) => {
      if (!OPEN.includes(a.status))
        throw new ConflictException('This request was already answered');
      if (this.expired(a)) {
        throw new GoneException('This link expired; ask the project team for a new one');
      }
      const answeredBy = [name, input.title?.trim()].filter(Boolean).join(', ');
      const done = await this.approvals.update(
        { id: a.id, status: In(OPEN) },
        {
          status: input.status as ApprovalStatus,
          answeredBy,
          answeredAt: new Date(),
          comments: input.comments?.trim() || (null as any),
          signatureUrl: input.signatureData || (null as any),
        },
      );
      if (!done.affected) throw new ConflictException('This request was already answered');
      await this.tellRequester(a, answeredBy, input);
      return { status: input.status, answeredBy };
    });
  }

  async openHandover(certificateId: string) {
    return this.withCertificate(certificateId, async (c) => {
      const [project, company, open] = await Promise.all([
        this.projects.findOne({ where: { id: c.projectId } }),
        this.companyName(),
        this.closure.openItems(c.projectId),
      ]);
      return {
        reference: c.id.slice(0, 8).toUpperCase(),
        company,
        projectName: project?.name ?? null,
        status: c.status,
        createdAt: c.createdAt,
        signedAt: c.signedAt ?? null,
        signedBy: [c.clientSignatory, c.signatoryTitle].filter(Boolean).join(', ') || null,
        checks: open
          .filter((i) => i.key !== 'billing')
          .map((i) => ({ label: i.label, open: i.open })),
      };
    });
  }

  async signHandover(certificateId: string, input: SignHandoverDto) {
    return this.withCertificate(certificateId, async (c) => {
      const signed = await this.closure.signHandover(
        c.id,
        input.signatory,
        input.title,
        input.signatureData,
      );
      return { status: signed.status, signedAt: signed.signedAt };
    });
  }

  // ---- helpers ----

  private async withApproval<T>(token: string, fn: (a: ExternalApproval) => Promise<T>) {
    const a = token ? await this.approvals.findOne({ where: { magicToken: token } }) : null;
    if (!a?.companyId) throw new NotFoundException('This approval link is not valid');
    return runAsCompany(a.companyId, 'client', () => fn(a));
  }

  private async withCertificate<T>(id: string, fn: (c: HandoverCertificate) => Promise<T>) {
    const c = UUID.test(id) ? await this.certificates.findOne({ where: { id } }) : null;
    if (!c?.companyId) throw new NotFoundException('This handover link is not valid');
    return runAsCompany(c.companyId, 'client', () => fn(c));
  }

  private expired(a: ExternalApproval): boolean {
    return Boolean(a.expiresAt) && new Date(a.expiresAt).getTime() < Date.now();
  }

  private drawing(a: ExternalApproval): Promise<PmDesignAssetEntity | null> {
    return UUID.test(a.attachmentId)
      ? this.assets.findOne({ where: { id: a.attachmentId } })
      : Promise.resolve(null);
  }

  /** The stored file behind a drawing (its fileUrl is the attachment's download path). */
  private attachmentIdOf(drawing: PmDesignAssetEntity | null): string | null {
    return /\/attachments\/([0-9a-f-]{36})\/download/i.exec(drawing?.fileUrl ?? '')?.[1] ?? null;
  }

  private async companyName(): Promise<string> {
    const id = TenantContext.companyId();
    const company = id
      ? await this.projects.manager.getRepository(Company).findOne({ where: { id } })
      : null;
    return company?.legalName || company?.name || 'The project team';
  }

  private async tellRequester(a: ExternalApproval, by: string, input: AnswerClientApprovalDto) {
    if (!a.requestedById) return;
    try {
      const drawing = await this.drawing(a);
      await this.notifications.createNotification({
        userId: a.requestedById,
        type: input.status === 'APPROVED' ? 'success' : 'warning',
        title:
          input.status === 'APPROVED'
            ? 'The client approved a drawing'
            : 'The client asked for changes to a drawing',
        message: `${by}: ${drawing?.fileName ?? 'drawing'}${input.comments?.trim() ? ` - ${input.comments.trim()}` : ''}`,
        actionUrl: `/project-management/documents/verification?projectId=${a.projectId}`,
      });
    } catch (err) {
      this.logger.warn(`Could not notify the requester: ${(err as Error).message}`);
    }
  }
}
