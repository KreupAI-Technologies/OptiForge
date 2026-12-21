import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PmDocumentApprovalEntity } from '../entities/pm-document-approval.entity';
import { PmDocumentEntity } from '../entities/pm-document.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { EmailService } from '../../notifications/services/email.service';
import {
  DecideDocumentApprovalDto,
  RequestDocumentApprovalDto,
} from '../dto/pm-document-approval.dto';

const today = () => new Date().toISOString().slice(0, 10);
const actor = () => {
  const c = TenantContext.current();
  return c?.userId ?? c?.username ?? 'system';
};
const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

@Injectable()
export class PmDocumentApprovalsService {
  private readonly logger = new Logger(PmDocumentApprovalsService.name);

  constructor(
    @InjectRepository(PmDocumentApprovalEntity)
    private readonly repo: Repository<PmDocumentApprovalEntity>,
    @InjectRepository(PmDocumentEntity)
    private readonly documents: Repository<PmDocumentEntity>,
    @Optional() private readonly email?: EmailService,
  ) {}

  /**
   * Send a document for approval. The request remembers who raised it so that
   * person cannot also approve it; the linked document moves to Under Review.
   */
  async request(
    dto: RequestDocumentApprovalDto,
  ): Promise<PmDocumentApprovalEntity & { emailSent: boolean }> {
    let doc: PmDocumentEntity | null = null;
    if (dto.documentId) {
      doc = await this.documents.findOne({ where: { id: dto.documentId } });
      if (!doc) throw new NotFoundException(`Document ${dto.documentId} not found`);
      const open = await this.repo.findOne({ where: { documentId: doc.id, status: 'Pending' } });
      if (open)
        throw new ConflictException('This document already has a pending approval request.');
    }
    if (!doc && !dto.documentName) {
      throw new BadRequestException('Choose a document or give its name.');
    }
    const row = this.repo.create({
      companyId: companyOr(undefined, 'default'),
      documentId: doc?.id ?? null,
      documentNumber: dto.documentNumber ?? doc?.documentNumber,
      documentName: dto.documentName ?? doc?.documentName,
      version: dto.version ?? doc?.version,
      documentType: dto.documentType ?? doc?.documentType,
      projectName: dto.projectName ?? doc?.projectName,
      sentToClient: dto.sentToClient,
      clientEmail: dto.clientEmail,
      sentDate: today(),
      dueDate: dto.dueDate,
      comments: dto.comments,
      status: 'Pending',
      remindersSent: 0,
      requestedBy: actor(),
    });
    const saved = await this.repo.save(row);
    if (doc) {
      doc.status = 'Under Review';
      await this.documents.save(doc);
    }
    // Tell the caller whether the approver was actually e-mailed, so a failed
    // delivery can be retried with a reminder instead of looking successful.
    const emailSent = await this.mail(
      saved,
      `Approval requested: ${saved.documentName}`,
      'has been sent to you for approval',
    );
    return Object.assign(saved, { emailSent });
  }

  /** Record an approval. Separation of duties: the requester cannot approve. */
  async approve(id: string, dto: DecideDocumentApprovalDto): Promise<PmDocumentApprovalEntity> {
    return this.decide(id, 'Approved', dto);
  }

  /** Record a rejection; a reason is required. */
  async reject(id: string, dto: DecideDocumentApprovalDto): Promise<PmDocumentApprovalEntity> {
    if (!dto.comments?.trim()) throw new BadRequestException('A rejection needs a reason.');
    return this.decide(id, 'Rejected', dto);
  }

  private async decide(
    id: string,
    status: 'Approved' | 'Rejected',
    dto: DecideDocumentApprovalDto,
  ): Promise<PmDocumentApprovalEntity> {
    const row = await this.findOne(id);
    if (row.status !== 'Pending') {
      throw new ConflictException(`Request is already ${row.status}.`);
    }
    assertNotOwnRecord(row as unknown as Record<string, unknown>);
    const by = actor();
    row.status = status;
    row.approvedBy = dto.approverName?.trim() || by;
    row.approvalDate = today();
    row.decidedBy = by;
    row.decidedAt = new Date();
    if (dto.comments) row.comments = dto.comments;
    const saved = await this.repo.save(row);
    if (row.documentId) {
      const doc = await this.documents.findOne({ where: { id: row.documentId } });
      if (doc) {
        doc.status = status === 'Approved' ? 'Approved' : 'Draft';
        doc.reviewedBy = row.approvedBy;
        if (status === 'Approved') {
          doc.approvedBy = row.approvedBy;
          doc.approvalDate = row.approvalDate;
        }
        await this.documents.save(doc);
      }
    }
    return saved;
  }

  /** Send the approver a reminder e-mail and count it. */
  async remind(id: string): Promise<PmDocumentApprovalEntity> {
    const row = await this.findOne(id);
    if (row.status !== 'Pending') {
      throw new ConflictException(`Request is already ${row.status}.`);
    }
    const sent = await this.mail(
      row,
      `Reminder: approval pending for ${row.documentName}`,
      'is still waiting for your approval',
    );
    // Someone may have decided the request while the mail was in flight: touch
    // only the reminder fields (atomic increment) instead of saving the
    // snapshot read before sending, which would put the status back to Pending.
    await this.repo
      .createQueryBuilder()
      .update(PmDocumentApprovalEntity)
      .set({ remindersSent: () => 'reminders_sent + 1', lastReminderAt: new Date() })
      .where('id = :id', { id })
      .execute();
    const saved = await this.findOne(id);
    return Object.assign(saved, { emailSent: sent });
  }

  private async mail(
    row: PmDocumentApprovalEntity,
    subject: string,
    what: string,
  ): Promise<boolean> {
    if (!this.email || !row.clientEmail) return false;
    const name = escapeHtml(row.documentName ?? 'A document');
    const due = row.dueDate ? ` Please respond by ${escapeHtml(row.dueDate)}.` : '';
    try {
      return await this.email.sendMail(
        row.clientEmail,
        subject,
        `<p>Dear ${escapeHtml(row.sentToClient ?? 'Sir/Madam')},</p><p>${name} (${escapeHtml(row.documentNumber ?? '')}, version ${escapeHtml(row.version ?? '-')}) for ${escapeHtml(row.projectName ?? 'your project')} ${what}.${due}</p>`,
      );
    } catch (err) {
      this.logger.warn(`Approval e-mail for ${row.id} failed: ${(err as Error).message}`);
      return false;
    }
  }

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
  ): Promise<PmDocumentApprovalEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmDocumentApprovalEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Document approval ${id} not found`);
    return row;
  }

  async create(data: Partial<PmDocumentApprovalEntity>): Promise<PmDocumentApprovalEntity> {
    const row = this.repo.create({
      companyId: companyOr(undefined, 'default'),
      ...data,
      status: 'Pending',
      requestedBy: actor(),
    });
    return this.repo.save(row);
  }

  async update(
    id: string,
    data: Partial<PmDocumentApprovalEntity>,
  ): Promise<PmDocumentApprovalEntity> {
    const row = await this.findOne(id);
    const { id: _id, createdAt, updatedAt, ...rest } = data as any;
    Object.assign(row, rest);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Document approval ${id} not found`);
  }
}
