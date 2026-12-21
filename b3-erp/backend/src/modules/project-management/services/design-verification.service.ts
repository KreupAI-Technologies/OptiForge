import * as crypto from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BOQItem } from '../../project/entities/boq-item.entity';
import {
  DiscrepancyLog,
  DiscrepancyStatus,
  DiscrepancySeverity,
  DiscrepancyType,
} from '../../project/entities/discrepancy-log.entity';
import { ExternalApproval, ApprovalStatus } from '../../project/entities/external-approval.entity';
import { Project } from '../../project/entities/project.entity';
import { SiteSurvey } from '../../project/entities/site-survey.entity';
import { DrawingVerification } from '../entities/drawing-verification.entity';
import { PmDesignAssetEntity } from '../entities/pm-design-asset.entity';

@Injectable()
export class DesignVerificationService {
  constructor(
    @InjectRepository(DiscrepancyLog)
    private discrepancyRepository: Repository<DiscrepancyLog>,
    @InjectRepository(SiteSurvey)
    private surveyRepository: Repository<SiteSurvey>,
    @InjectRepository(ExternalApproval)
    private approvalRepository: Repository<ExternalApproval>,
    @InjectRepository(Project)
    private projectRepository: Repository<Project>,
    @InjectRepository(BOQItem)
    private boqItemRepository: Repository<BOQItem>,
    @InjectRepository(DrawingVerification)
    private drawingVerificationRepository: Repository<DrawingVerification>,
    @InjectRepository(PmDesignAssetEntity)
    private designAssetRepository: Repository<PmDesignAssetEntity>,
  ) {}

  /**
   * Record (upsert) a verify/reject decision for a drawing. Returns the saved
   * row so the client can reflect persisted status.
   */
  async verifyDrawing(
    drawingId: string,
    data: { status?: string; notes?: string; projectId?: string },
  ): Promise<DrawingVerification> {
    const status = data.status ?? 'Verified';
    if (!['Verified', 'Rejected', 'Pending'].includes(status)) {
      throw new BadRequestException('Status must be Verified, Rejected or Pending');
    }
    if (status === 'Rejected' && !data.notes?.trim()) {
      throw new BadRequestException('Say why the drawing is rejected');
    }
    const asset = await this.designAssetRepository.findOne({ where: { id: drawingId } });
    let row = await this.drawingVerificationRepository.findOne({ where: { drawingId } });
    if (!row) {
      row = this.drawingVerificationRepository.create({ drawingId });
    }
    row.status = status;
    if (data.notes !== undefined) {
      row.notes = data.notes;
    }
    row.verifiedBy = this.actor();
    row.projectId = asset?.projectId ?? data.projectId ?? row.projectId;
    return this.drawingVerificationRepository.save(row);
  }

  /**
   * The project's drawings (latest version of each design asset) with their
   * verification status.
   */
  async getProjectDrawings(projectId: string) {
    const [assets, checks] = await Promise.all([
      this.designAssetRepository.find({ where: { projectId }, order: { uploadDate: 'DESC' } }),
      this.drawingVerificationRepository.find({ where: { projectId } }),
    ]);
    const byDrawing = new Map(checks.map((c) => [c.drawingId, c]));
    return assets
      .filter((a) => a.isLatest !== false)
      .map((a) => ({
        id: a.id,
        projectId: a.projectId,
        name: a.fileName,
        category: a.category,
        version: a.version,
        uploadDate: a.uploadDate,
        fileUrl: a.fileUrl,
        status: byDrawing.get(a.id)?.status ?? 'Pending',
        notes: byDrawing.get(a.id)?.notes ?? null,
        verifiedBy: byDrawing.get(a.id)?.verifiedBy ?? null,
      }));
  }

  async getDrawingVerifications(projectId: string): Promise<DrawingVerification[]> {
    return this.drawingVerificationRepository.find({
      where: { projectId },
      order: { updatedAt: 'DESC' },
    });
  }

  // --- Discrepancy Log Methods ---

  async getDiscrepancies(projectId: string): Promise<DiscrepancyLog[]> {
    return this.discrepancyRepository.find({
      where: { projectId },
      order: { createdAt: 'DESC' },
    });
  }

  async createDiscrepancy(
    data: Partial<DiscrepancyLog>,
    automatic = false,
  ): Promise<DiscrepancyLog> {
    if (!data.projectId) throw new BadRequestException('projectId is required');
    if (!data.description?.trim()) throw new BadRequestException('Describe the discrepancy');
    const log = this.discrepancyRepository.create({
      ...data,
      type: data.type ?? DiscrepancyType.SPEC_MISMATCH,
      status: DiscrepancyStatus.OPEN,
      reportedBy: automatic ? null : this.actor(),
    });
    return this.discrepancyRepository.save(log);
  }

  async resolveDiscrepancy(id: string, resolvedBy: string, notes: string): Promise<DiscrepancyLog> {
    const log = await this.discrepancyRepository.findOne({ where: { id } });
    if (!log) {
      throw new NotFoundException('Discrepancy log not found');
    }

    log.status = DiscrepancyStatus.RESOLVED;
    log.resolvedBy = this.actor() !== 'system' ? this.actor() : resolvedBy || 'system';
    log.resolvedAt = new Date();
    log.resolutionNotes = notes;

    return this.discrepancyRepository.save(log);
  }

  // --- Site Survey Methods ---

  async getSurveys(projectId: string): Promise<SiteSurvey[]> {
    return this.surveyRepository.find({
      where: { projectId },
      order: { date: 'DESC' },
    });
  }

  async createSurvey(data: Partial<SiteSurvey>): Promise<SiteSurvey> {
    const survey = this.surveyRepository.create({
      ...data,
      measurements: data.measurements ?? {},
      date: data.date ?? new Date(),
      performedBy: data.performedBy || this.actor(),
      status: data.status === 'draft' ? 'draft' : 'submitted',
    });
    return this.surveyRepository.save(survey);
  }

  private actor(): string {
    const c = TenantContext.current();
    return c?.username ?? c?.userId ?? 'system';
  }

  /** Save a draft survey (measurements, MEP points, photo ids, notes). */
  async updateSurvey(id: string, data: Partial<SiteSurvey>): Promise<SiteSurvey> {
    const survey = await this.surveyRepository.findOne({ where: { id } });
    if (!survey) throw new NotFoundException(`Survey ${id} not found`);
    if (survey.status === 'submitted') {
      throw new ConflictException('This survey was submitted and can no longer be changed.');
    }
    for (const k of ['measurements', 'notes', 'photoIds', 'performedBy', 'date'] as const) {
      if (data[k] !== undefined) (survey as any)[k] = data[k];
    }
    return this.surveyRepository.save(survey);
  }

  /** Submit: the survey becomes read-only and feeds discrepancy detection. */
  async submitSurvey(id: string): Promise<SiteSurvey> {
    const survey = await this.surveyRepository.findOne({ where: { id } });
    if (!survey) throw new NotFoundException(`Survey ${id} not found`);
    if (survey.status === 'submitted') throw new ConflictException('Survey already submitted.');
    const dims = (survey.measurements?.dimensions ?? []) as Array<{ value?: unknown }>;
    if (!dims.some((d) => d.value !== '' && d.value !== null && d.value !== undefined)) {
      throw new BadRequestException('Enter at least one measurement before submitting.');
    }
    survey.status = 'submitted';
    return this.surveyRepository.save(survey);
  }

  // --- External Approval Methods ---

  async createApprovalRequest(
    projectId: string,
    attachmentId: string,
    clientEmail: string,
  ): Promise<ExternalApproval> {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 48); // 48 hour expiry

    const approval = this.approvalRepository.create({
      projectId,
      attachmentId,
      clientEmail,
      magicToken: token, // Changed from 'token' to 'magicToken' to match entity property
      expiresAt,
      status: ApprovalStatus.SENT,
    });

    const savedApproval = await this.approvalRepository.save(approval);

    // Simulate sending email
    console.log(`[EMAIL SIMULATION] Sending magic link to ${clientEmail}`);
    console.log(`URL: http://localhost:3000/public/approval/${token}`);

    return savedApproval;
  }

  async getApprovalByToken(token: string): Promise<ExternalApproval> {
    const approval = await this.approvalRepository.findOne({
      where: { magicToken: token },
      relations: ['project'],
    });

    if (!approval) {
      throw new NotFoundException('Invalid or expired approval token');
    }

    if (approval.status === ApprovalStatus.SENT) {
      approval.status = ApprovalStatus.VIEWED;
      await this.approvalRepository.save(approval);
    }

    return approval;
  }

  async submitApproval(
    token: string,
    status: ApprovalStatus,
    signatureUrl?: string,
    comments?: string,
  ): Promise<ExternalApproval> {
    const approval = await this.approvalRepository.findOne({ where: { magicToken: token } });
    if (!approval) {
      throw new NotFoundException('Invalid token');
    }

    approval.status = status;
    approval.signatureUrl = signatureUrl;
    approval.comments = comments;

    return this.approvalRepository.save(approval);
  }

  // --- Automated Detection ---

  /**
   * Compares the project's BOQ with the quantities read off a drawing and
   * logs a BOQ-vs-drawing discrepancy for each line that differs, each BOQ
   * line the drawing doesn't show, and each drawing line the BOQ doesn't
   * have. Lines match on BOQ item id, else item code, else description.
   *
   * It used to invent a drawing quantity (the BOQ quantity ±2 at random) and
   * log fake mismatches; and its type value wasn't a valid enum, so on
   * PostgreSQL it failed. There is no drawing-takeoff source in the system,
   * so the caller supplies the drawing quantities. Running it again for the
   * same drawing doesn't duplicate open discrepancies.
   */
  async detectDiscrepancies(
    projectId: string,
    input: { drawingRef?: string; lines?: DrawingLine[] } = {},
  ): Promise<{ checked: number; found: number; created: number; discrepancies: DiscrepancyLog[] }> {
    const lines = Array.isArray(input.lines) ? input.lines : [];
    if (!lines.length) {
      throw new BadRequestException(
        'Send the drawing quantities to compare: { drawingRef, lines: [{ boqItemId | itemCode | description, quantity }] }',
      );
    }
    for (const l of lines) {
      const q = Number(l?.quantity);
      if (!Number.isFinite(q) || q < 0) {
        throw new BadRequestException('Each drawing line needs a quantity of zero or more');
      }
      if (!l.boqItemId && !l.itemCode && !l.description) {
        throw new BadRequestException(
          'Each drawing line needs a boqItemId, itemCode or description',
        );
      }
    }
    const project = await this.projectRepository.findOne({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const boqItems = await this.boqItemRepository.find({ where: { boq: { projectId } } });
    if (!boqItems.length) {
      throw new BadRequestException('The project has no BOQ to compare against');
    }

    const ref = input.drawingRef ? `Drawing ${input.drawingRef}` : 'Drawing';
    const norm = (v?: string | null) => (v ?? '').trim().toLowerCase();
    const used = new Set<number>();
    const findLine = (b: BOQItem) => {
      const i = lines.findIndex(
        (l, k) =>
          !used.has(k) &&
          ((l.boqItemId && l.boqItemId === b.id) ||
            (!l.boqItemId && l.itemCode && b.itemCode && norm(l.itemCode) === norm(b.itemCode)) ||
            (!l.boqItemId && !l.itemCode && norm(l.description) === norm(b.description))),
      );
      if (i >= 0) {
        used.add(i);
      }
      return i >= 0 ? lines[i] : null;
    };

    const findings: string[] = [];
    const severities: DiscrepancySeverity[] = [];
    const checkedLines: BOQItem[] = [];
    for (const b of boqItems) {
      const label = b.itemCode ? `${b.itemCode} ${b.description}` : b.description;
      const line = findLine(b);
      const boqQty = Number(b.quantity);
      if (!line) {
        findings.push(`BOQ item ${label}: BOQ qty ${boqQty}, not on ${ref}.`);
        severities.push(DiscrepancySeverity.HIGH);
        continue;
      }
      const dwgQty = Number(line.quantity);
      b.drawingQty = dwgQty;
      b.drawingCheckNotes = line.notes?.trim() || null;
      b.drawingCheckedAt = new Date();
      b.drawingCheckedBy = this.actor();
      checkedLines.push(b);
      if (dwgQty !== boqQty) {
        findings.push(`BOQ item ${label}: BOQ qty ${boqQty}, ${ref} qty ${dwgQty}.`);
        // More on the drawing than quoted is under-quoted scope.
        severities.push(
          dwgQty > boqQty ? DiscrepancySeverity.CRITICAL : DiscrepancySeverity.MEDIUM,
        );
      }
    }
    lines.forEach((l, k) => {
      if (used.has(k)) {
        return;
      }
      const label = l.itemCode ?? l.description ?? l.boqItemId;
      findings.push(`${ref} item ${label}: qty ${Number(l.quantity)}, not in the BOQ.`);
      severities.push(DiscrepancySeverity.CRITICAL);
    });

    if (checkedLines.length) {
      await this.boqItemRepository.save(checkedLines);
    }

    const open = await this.discrepancyRepository.find({
      where: { projectId, type: DiscrepancyType.BOQ_VS_DWG, status: DiscrepancyStatus.OPEN },
    });
    const already = new Set(open.map((d) => d.description));
    const created: DiscrepancyLog[] = [];
    for (let i = 0; i < findings.length; i++) {
      if (already.has(findings[i])) {
        continue;
      }
      created.push(
        await this.createDiscrepancy(
          {
            projectId,
            type: DiscrepancyType.BOQ_VS_DWG,
            description: findings[i],
            severity: severities[i],
          },
          true,
        ),
      );
    }
    return {
      checked: boqItems.length,
      found: findings.length,
      created: created.length,
      discrepancies: created,
    };
  }
}

export interface DrawingLine {
  boqItemId?: string;
  itemCode?: string;
  description?: string;
  quantity: number;
  /** Why the drawing differs; kept on the BOQ line. */
  notes?: string;
}
