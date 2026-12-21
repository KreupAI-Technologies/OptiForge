import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CAPA, CAPAStatus } from '../entities/capa.entity';
import { CreateCAPADto, UpdateCAPADto, CAPAResponseDto } from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Statuses after which a CAPA is no longer open work. */
export const CAPA_FINAL_STATUSES: CAPAStatus[] = [
  CAPAStatus.CLOSED,
  CAPAStatus.REJECTED,
  CAPAStatus.CANCELLED,
];

export interface CAPAStatistics {
  total: number;
  open: number;
  closed: number;
  overdue: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byPriority: Record<string, number>;
  avgCompletionDays: number;
  /** Share of verified CAPAs judged effective, in percent. */
  effectivenessRate: number;
}

const isoDay = (d: Date | string) => (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);

const actor = (given?: string) =>
  (given && given.trim()) || TenantContext.current()?.username || 'system';

/**
 * CAPA lifecycle: Draft -> Submitted (initiate) -> Approved | Rejected ->
 * In Progress (start) -> Implemented -> Pending Verification -> Verified ->
 * Closed. A CAPA verified as not effective goes back to In Progress.
 */
@Injectable()
export class CAPAService {
  constructor(
    @InjectRepository(CAPA)
    private readonly capaRepository: Repository<CAPA>,
  ) {}

  async create(createDto: CreateCAPADto): Promise<CAPAResponseDto> {
    const capaNumber =
      createDto.capaNumber?.trim() ||
      (await nextDocumentNumber(this.capaRepository, 'capaNumber', {
        format: (next) => `CAPA-${new Date().getFullYear()}-${next.toString().padStart(3, '0')}`,
      }));
    const capa = this.capaRepository.create({
      ...createDto,
      capaNumber,
      status: CAPAStatus.DRAFT,
      createdBy: createDto.createdBy || TenantContext.current()?.username,
    } as unknown as Partial<CAPA>);
    const saved = await this.capaRepository.save(capa);
    return this.mapToResponseDto(saved);
  }

  async findAll(filters?: {
    status?: CAPAStatus;
    ownerName?: string;
    ncrId?: string;
  }): Promise<CAPAResponseDto[]> {
    const query = this.capaRepository.createQueryBuilder('capa');
    if (filters?.status) query.andWhere('capa.status = :status', { status: filters.status });
    if (filters?.ownerName)
      query.andWhere('capa.ownerName = :ownerName', { ownerName: filters.ownerName });
    if (filters?.ncrId) query.andWhere('capa.ncrId = :ncrId', { ncrId: filters.ncrId });
    query.orderBy('capa.createdAt', 'DESC');
    const results = await query.getMany();
    return results.map((r) => this.mapToResponseDto(r));
  }

  /** By id, or by CAPA number (report links and bookmarks carry the number). */
  async findOne(id: string): Promise<CAPAResponseDto> {
    if (UUID_RE.test(id)) return this.mapToResponseDto(await this.load(id));
    const capa = await this.capaRepository.findOne({ where: { capaNumber: id } });
    if (!capa) throw new NotFoundException(`CAPA ${id} not found`);
    return this.mapToResponseDto(capa);
  }

  async update(id: string, updateDto: UpdateCAPADto): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    Object.assign(capa, updateDto);
    const updated = await this.capaRepository.save(capa);
    return this.mapToResponseDto(updated);
  }

  async remove(id: string): Promise<void> {
    const capa = await this.load(id);
    if (capa.status !== CAPAStatus.DRAFT) {
      throw new BadRequestException('Only draft CAPAs can be deleted');
    }
    await this.capaRepository.remove(capa);
  }

  /** Submit a draft (or a rejected CAPA, after rework) for approval. */
  async initiate(id: string, initiatedBy?: string): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(capa, [CAPAStatus.DRAFT, CAPAStatus.REJECTED], 'submitted for approval');
    capa.status = CAPAStatus.SUBMITTED;
    capa.initiatedBy = capa.initiatedBy || actor(initiatedBy);
    capa.initiatedAt = capa.initiatedAt || new Date();
    capa.submittedBy = actor(initiatedBy);
    capa.submittedAt = new Date();
    return this.save(capa);
  }

  async approve(id: string, approvedBy?: string): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(capa, [CAPAStatus.SUBMITTED], 'approved');
    capa.status = CAPAStatus.APPROVED;
    capa.approvedBy = actor(approvedBy);
    capa.approvedAt = new Date();
    capa.rejectedBy = null as any;
    capa.rejectedAt = null as any;
    capa.rejectionReason = null as any;
    return this.save(capa);
  }

  async reject(id: string, reason: string, rejectedBy?: string): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(capa, [CAPAStatus.SUBMITTED], 'rejected');
    if (!reason?.trim()) throw new BadRequestException('A reason is required to reject a CAPA');
    capa.status = CAPAStatus.REJECTED;
    capa.rejectedBy = actor(rejectedBy);
    capa.rejectedAt = new Date();
    capa.rejectionReason = reason.trim();
    return this.save(capa);
  }

  /** The owner starts work on an approved CAPA. */
  async start(id: string, startedBy?: string): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(capa, [CAPAStatus.APPROVED], 'started');
    capa.status = CAPAStatus.IN_PROGRESS;
    capa.actualStartDate = new Date();
    if (!capa.ownerName) capa.ownerName = actor(startedBy);
    return this.save(capa);
  }

  async implement(id: string, implementedBy?: string): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(capa, [CAPAStatus.APPROVED, CAPAStatus.IN_PROGRESS], 'marked implemented');
    capa.status = CAPAStatus.IMPLEMENTED;
    capa.implementedBy = actor(implementedBy);
    capa.implementedAt = new Date();
    capa.implementationDate = new Date();
    capa.isImplemented = true;
    capa.progressPercentage = Math.max(Number(capa.progressPercentage) || 0, 75);
    return this.save(capa);
  }

  /** Actions are done: hand the CAPA to quality for verification. */
  async submitForVerification(id: string, submittedBy?: string): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(
      capa,
      [CAPAStatus.IN_PROGRESS, CAPAStatus.IMPLEMENTED],
      'submitted for verification',
    );
    if (!capa.isImplemented) {
      capa.isImplemented = true;
      capa.implementedBy = actor(submittedBy);
      capa.implementedAt = new Date();
      capa.implementationDate = new Date();
    }
    capa.status = CAPAStatus.PENDING_VERIFICATION;
    capa.progressPercentage = Math.max(Number(capa.progressPercentage) || 0, 90);
    return this.save(capa);
  }

  async verify(
    id: string,
    verifiedBy?: string,
    isEffective = true,
    results?: string,
  ): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(capa, [CAPAStatus.IMPLEMENTED, CAPAStatus.PENDING_VERIFICATION], 'verified');
    capa.verifiedBy = actor(verifiedBy);
    capa.verifiedAt = new Date();
    capa.verificationDate = new Date();
    if (results?.trim()) capa.verificationResults = results.trim();
    capa.isEffective = isEffective !== false;
    if (capa.isEffective) {
      capa.status = CAPAStatus.VERIFIED;
      capa.isVerified = true;
    } else {
      // Not effective: the owner has to rework the actions.
      capa.status = CAPAStatus.IN_PROGRESS;
      capa.isVerified = false;
      capa.isImplemented = false;
    }
    return this.save(capa);
  }

  async close(id: string, closedBy?: string): Promise<CAPAResponseDto> {
    const capa = await this.load(id);
    this.expect(capa, [CAPAStatus.VERIFIED], 'closed');
    capa.status = CAPAStatus.CLOSED;
    capa.closedBy = actor(closedBy);
    capa.closedAt = new Date();
    capa.actualCompletionDate = new Date();
    capa.progressPercentage = 100;
    return this.save(capa);
  }

  async statistics(now = new Date()): Promise<CAPAStatistics> {
    const rows = await this.capaRepository.find();
    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    let overdue = 0;
    let completedDays = 0;
    let completed = 0;
    let verified = 0;
    let effective = 0;
    const today = now.toISOString().slice(0, 10);
    for (const c of rows) {
      byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
      byType[c.capaType] = (byType[c.capaType] ?? 0) + 1;
      byPriority[c.priority] = (byPriority[c.priority] ?? 0) + 1;
      const open = !CAPA_FINAL_STATUSES.includes(c.status);
      if (open && c.targetDate && isoDay(c.targetDate) < today) overdue++;
      if (c.status === CAPAStatus.CLOSED && c.closedAt) {
        const from = c.initiatedAt ?? c.createdAt;
        completedDays += Math.max(
          0,
          (new Date(c.closedAt).getTime() - new Date(from).getTime()) / 86_400_000,
        );
        completed++;
      }
      if (c.verifiedAt) {
        verified++;
        if (c.isEffective) effective++;
      }
    }
    const closed = byStatus[CAPAStatus.CLOSED] ?? 0;
    const finished = CAPA_FINAL_STATUSES.reduce((n, s) => n + (byStatus[s] ?? 0), 0);
    return {
      total: rows.length,
      open: rows.length - finished,
      closed,
      overdue,
      byStatus,
      byType,
      byPriority,
      avgCompletionDays: completed ? Math.round(completedDays / completed) : 0,
      effectivenessRate: verified ? Math.round((effective / verified) * 100) : 0,
    };
  }

  private expect(capa: CAPA, allowed: CAPAStatus[], action: string): void {
    if (!allowed.includes(capa.status)) {
      throw new BadRequestException(
        `CAPA ${capa.capaNumber} is ${capa.status}; only ${allowed.join(' or ')} CAPAs can be ${action}`,
      );
    }
  }

  private async load(id: string): Promise<CAPA> {
    const capa = await this.capaRepository.findOne({ where: { id } });
    if (!capa) throw new NotFoundException(`CAPA with ID ${id} not found`);
    return capa;
  }

  private async save(capa: CAPA): Promise<CAPAResponseDto> {
    return this.mapToResponseDto(await this.capaRepository.save(capa));
  }

  private mapToResponseDto(capa: CAPA): CAPAResponseDto {
    return {
      id: capa.id,
      capaNumber: capa.capaNumber,
      title: capa.title,
      description: capa.description,
      status: capa.status,
      priority: capa.priority,
      capaType: capa.capaType,
      sourceType: capa.sourceType,
      ncrId: capa.ncrId,
      ncrNumber: capa.ncrNumber,
      problemStatement: capa.problemStatement,
      rootCauseAnalysis: capa.rootCauseAnalysis,
      actionPlan: capa.actionPlan,
      ownerId: capa.ownerId,
      ownerName: capa.ownerName,
      targetDate: capa.targetDate,
      initiatedBy: capa.initiatedBy,
      initiatedAt: capa.initiatedAt,
      approvedBy: capa.approvedBy,
      approvedAt: capa.approvedAt,
      rejectedBy: capa.rejectedBy,
      rejectedAt: capa.rejectedAt,
      rejectionReason: capa.rejectionReason,
      actualStartDate: capa.actualStartDate,
      implementedAt: capa.implementedAt,
      verifiedBy: capa.verifiedBy,
      verifiedAt: capa.verifiedAt,
      closedBy: capa.closedBy,
      closedAt: capa.closedAt,
      actualCompletionDate: capa.actualCompletionDate,
      isImplemented: capa.isImplemented,
      isVerified: capa.isVerified,
      isEffective: capa.isEffective,
      progressPercentage: Number(capa.progressPercentage) || 0,
      notes: capa.notes,
      createdBy: capa.createdBy,
      createdAt: capa.createdAt,
      updatedAt: capa.updatedAt,
    };
  }
}
