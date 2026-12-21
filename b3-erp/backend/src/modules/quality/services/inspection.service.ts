import { qualityDashboard, DashInspection, DashResult } from './quality-dashboard';
import { InspectionResult } from '../entities/inspection-result.entity';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Inspection, InspectionStatus, InspectionResultEnum } from '../entities/inspection.entity';
import { CreateInspectionDto, UpdateInspectionDto, InspectionResponseDto } from '../dto';
import { EventBusService } from '../../workflow/services/event-bus.service';
import { RecordInspectionResultDto } from '../dto/record-inspection-result.dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';

export interface InspectionStatistics {
  totalInspections: number;
  /** Draft, scheduled, in progress or on hold. */
  pending: number;
  /** Completed and waiting for QC approval. */
  awaitingApproval: number;
  passRate: number;
  failRate: number;
  avgDefectsPerInspection: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byResult: Record<string, number>;
  defectsByType: { critical: number; major: number; minor: number };
}

@Injectable()
export class InspectionService {
  constructor(
    @InjectRepository(Inspection)
    private readonly inspectionRepository: Repository<Inspection>,
    private readonly eventBus: EventBusService,
  ) {}

  /** Quality control dashboard over the last `hours` (see quality-dashboard.ts). */
  async dashboard(hours: number, parameter?: string) {
    const since = new Date(Date.now() - 2 * Math.max(1, hours) * 3_600_000);
    const inspections = await this.inspectionRepository
      .createQueryBuilder('i')
      .where('COALESCE(i.completedAt, i.actualEndTime, i.createdAt) >= :since', { since })
      .andWhere('i.status != :cancelled', { cancelled: InspectionStatus.CANCELLED })
      .getMany();
    const ids = inspections.map((i) => i.id);
    const results = ids.length
      ? await this.inspectionRepository.manager
          .getRepository(InspectionResult)
          .find({ where: { inspectionId: In(ids) } })
      : [];
    return qualityDashboard(
      inspections as unknown as DashInspection[],
      results as unknown as DashResult[],
      hours,
      parameter,
    );
  }

  async create(createDto: CreateInspectionDto): Promise<InspectionResponseDto> {
    if (createDto.inspectionNumber) {
      const existing = await this.inspectionRepository.findOne({
        where: { inspectionNumber: createDto.inspectionNumber },
      });
      if (existing) {
        throw new BadRequestException(`Inspection ${createDto.inspectionNumber} already exists`);
      }
    }
    const inspectionNumber =
      createDto.inspectionNumber ||
      (await nextDocumentNumber(this.inspectionRepository, 'inspectionNumber', {
        format: (next) => `INS-${new Date().getFullYear()}-${next.toString().padStart(4, '0')}`,
      }));

    const inspection = this.inspectionRepository.create({
      ...createDto,
      inspectionNumber,
      itemId: createDto.itemId || createDto.itemCode,
      status: InspectionStatus.DRAFT,
      result: InspectionResultEnum.PENDING,
      createdBy: createDto.createdBy || TenantContext.current()?.username,
    } as unknown as Partial<Inspection>);

    const savedInspection = await this.inspectionRepository.save(inspection);
    return this.mapToResponseDto(savedInspection);
  }

  async findAll(filters?: {
    status?: InspectionStatus;
    inspectionType?: string;
    itemId?: string;
  }): Promise<InspectionResponseDto[]> {
    const query = this.inspectionRepository.createQueryBuilder('i');

    if (filters?.status) {
      query.andWhere('i.status = :status', { status: filters.status });
    }

    if (filters?.inspectionType) {
      query.andWhere('i.inspectionType = :inspectionType', {
        inspectionType: filters.inspectionType,
      });
    }

    if (filters?.itemId) {
      query.andWhere('i.itemId = :itemId', { itemId: filters.itemId });
    }

    query.orderBy('i.createdAt', 'DESC');

    const inspections = await query.getMany();
    return inspections.map((i) => this.mapToResponseDto(i));
  }

  async findOne(id: string): Promise<InspectionResponseDto> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
      relations: ['results'],
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    return this.mapToResponseDto(inspection);
  }

  async update(id: string, updateDto: UpdateInspectionDto): Promise<InspectionResponseDto> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    Object.assign(inspection, updateDto);
    const updatedInspection = await this.inspectionRepository.save(inspection);
    return this.mapToResponseDto(updatedInspection);
  }

  async remove(id: string): Promise<void> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    if (inspection.status !== InspectionStatus.DRAFT) {
      throw new BadRequestException('Only draft inspections can be deleted');
    }

    await this.inspectionRepository.remove(inspection);
  }

  async start(
    id: string,
    inspectedById: string,
    inspectedByName: string,
  ): Promise<InspectionResponseDto> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    if (
      inspection.status !== InspectionStatus.SCHEDULED &&
      inspection.status !== InspectionStatus.DRAFT
    ) {
      throw new BadRequestException('Only scheduled or draft inspections can be started');
    }

    inspection.status = InspectionStatus.IN_PROGRESS;
    inspection.inspectedById = inspectedById;
    inspection.inspectedByName = inspectedByName;
    inspection.actualStartTime = new Date();

    const updatedInspection = await this.inspectionRepository.save(inspection);
    return this.mapToResponseDto(updatedInspection);
  }

  async submit(id: string): Promise<InspectionResponseDto> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    // A draft is submitted to the schedule; an inspection under way is
    // submitted as completed for QC approval.
    if (inspection.status === InspectionStatus.DRAFT) {
      inspection.status = InspectionStatus.SCHEDULED;
      return this.mapToResponseDto(await this.inspectionRepository.save(inspection));
    }
    if (inspection.status !== InspectionStatus.IN_PROGRESS) {
      throw new BadRequestException('Only draft or in-progress inspections can be submitted');
    }

    inspection.status = InspectionStatus.COMPLETED;
    inspection.actualEndTime = new Date();

    const startTime = inspection.actualStartTime
      ? new Date(inspection.actualStartTime).getTime()
      : 0;
    const endTime = inspection.actualEndTime.getTime();
    inspection.durationMinutes = Math.floor((endTime - startTime) / 60000);

    const updatedInspection = await this.inspectionRepository.save(inspection);
    return this.mapToResponseDto(updatedInspection);
  }

  async approve(id: string, approvedBy: string): Promise<InspectionResponseDto> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    if (inspection.status !== InspectionStatus.COMPLETED) {
      throw new BadRequestException('Only completed inspections can be approved');
    }

    approvedBy = approvedBy || TenantContext.current()?.username || 'system';
    inspection.status = InspectionStatus.APPROVED;
    inspection.approvedBy = approvedBy;
    if (!inspection.result || inspection.result === InspectionResultEnum.PENDING) {
      inspection.result = InspectionResultEnum.PASSED;
    }
    inspection.approvedAt = new Date();

    const updatedInspection = await this.inspectionRepository.save(inspection);

    // Emit inspection passed event
    await this.eventBus.emitInspectionPassed({
      inspectionId: updatedInspection.id,
      inspectionNumber: updatedInspection.inspectionNumber,
      referenceType: (updatedInspection.referenceType as any) || 'goods_receipt',
      referenceId: updatedInspection.referenceId || '',
      itemId: updatedInspection.itemId,
      itemName: updatedInspection.itemName,
      quantity:
        Number(updatedInspection.acceptedQuantity) || Number(updatedInspection.lotQuantity) || 0,
      unit: updatedInspection.uom || 'units',
      result: 'passed',
      userId: approvedBy,
    });

    return this.mapToResponseDto(updatedInspection);
  }

  async reject(id: string, rejectedBy: string, reason: string): Promise<InspectionResponseDto> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    if (
      [InspectionStatus.APPROVED, InspectionStatus.REJECTED, InspectionStatus.CANCELLED].includes(
        inspection.status,
      )
    ) {
      throw new BadRequestException(
        `Inspection ${inspection.inspectionNumber} is already ${inspection.status}`,
      );
    }
    rejectedBy = rejectedBy || TenantContext.current()?.username || 'system';
    inspection.status = InspectionStatus.REJECTED;
    inspection.result = InspectionResultEnum.FAILED;
    inspection.rejectedBy = rejectedBy;
    inspection.rejectedAt = new Date();
    inspection.rejectionReason = reason;

    const updatedInspection = await this.inspectionRepository.save(inspection);

    // Emit inspection failed event
    await this.eventBus.emitInspectionFailed({
      inspectionId: updatedInspection.id,
      inspectionNumber: updatedInspection.inspectionNumber,
      referenceType: (updatedInspection.referenceType as any) || 'goods_receipt',
      referenceId: updatedInspection.referenceId || '',
      itemId: updatedInspection.itemId,
      itemName: updatedInspection.itemName,
      // Decimal columns arrive as strings ('0.0000' is truthy).
      quantity:
        Number(updatedInspection.rejectedQuantity) || Number(updatedInspection.lotQuantity) || 0,
      unit: updatedInspection.uom || 'units',
      result: 'failed',
      reason,
      defects: updatedInspection.totalDefects
        ? [
            {
              type: 'critical',
              quantity: updatedInspection.criticalDefects || 0,
              severity: 'critical' as const,
            },
            {
              type: 'major',
              quantity: updatedInspection.majorDefects || 0,
              severity: 'major' as const,
            },
            {
              type: 'minor',
              quantity: updatedInspection.minorDefects || 0,
              severity: 'minor' as const,
            },
          ]
        : undefined,
      userId: rejectedBy,
    });

    return this.mapToResponseDto(updatedInspection);
  }

  /** Counts across all inspections for the quality dashboard. */
  async statistics(): Promise<InspectionStatistics> {
    const rows = await this.inspectionRepository.find();
    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byResult: Record<string, number> = {};
    const defectsByType = { critical: 0, major: 0, minor: 0 };
    let defects = 0;
    for (const i of rows) {
      byStatus[i.status] = (byStatus[i.status] ?? 0) + 1;
      byType[i.inspectionType] = (byType[i.inspectionType] ?? 0) + 1;
      const result = i.result ?? InspectionResultEnum.PENDING;
      byResult[result] = (byResult[result] ?? 0) + 1;
      defectsByType.critical += i.criticalDefects || 0;
      defectsByType.major += i.majorDefects || 0;
      defectsByType.minor += i.minorDefects || 0;
      defects += i.totalDefects || 0;
    }
    const passed =
      (byResult[InspectionResultEnum.PASSED] ?? 0) +
      (byResult[InspectionResultEnum.CONDITIONALLY_ACCEPTED] ?? 0);
    const failed = byResult[InspectionResultEnum.FAILED] ?? 0;
    const decided = passed + failed;
    return {
      totalInspections: rows.length,
      pending:
        (byStatus[InspectionStatus.DRAFT] ?? 0) +
        (byStatus[InspectionStatus.SCHEDULED] ?? 0) +
        (byStatus[InspectionStatus.IN_PROGRESS] ?? 0) +
        (byStatus[InspectionStatus.ON_HOLD] ?? 0),
      awaitingApproval: byStatus[InspectionStatus.COMPLETED] ?? 0,
      passRate: decided ? Number(((passed / decided) * 100).toFixed(1)) : 0,
      failRate: decided ? Number(((failed / decided) * 100).toFixed(1)) : 0,
      avgDefectsPerInspection: rows.length ? Number((defects / rows.length).toFixed(2)) : 0,
      byStatus,
      byType,
      byResult,
      defectsByType,
    };
  }

  /**
   * Records the outcome of an inspection: result, accepted / rejected
   * quantities and defect counts. A draft or scheduled inspection is started
   * first; the inspection is then completed and waits for QC approval.
   */
  async recordResult(id: string, dto: RecordInspectionResultDto): Promise<InspectionResponseDto> {
    const inspection = await this.inspectionRepository.findOne({ where: { id } });
    if (!inspection) throw new NotFoundException(`Inspection with ID ${id} not found`);
    const open = [
      InspectionStatus.DRAFT,
      InspectionStatus.SCHEDULED,
      InspectionStatus.IN_PROGRESS,
      InspectionStatus.ON_HOLD,
    ];
    if (!open.includes(inspection.status)) {
      throw new BadRequestException(
        `Inspection ${inspection.inspectionNumber} is ${inspection.status}; results can no longer be recorded`,
      );
    }
    const accepted = dto.acceptedQuantity ?? 0;
    const rejected = dto.rejectedQuantity ?? 0;
    const lot = Number(inspection.lotQuantity) || 0;
    if (accepted < 0 || rejected < 0)
      throw new BadRequestException('Quantities cannot be negative');
    if (lot > 0 && accepted + rejected > lot) {
      throw new BadRequestException(
        `Accepted plus rejected (${accepted + rejected}) exceeds the lot quantity (${lot})`,
      );
    }
    const who = dto.inspectedByName || TenantContext.current()?.username || 'system';
    const now = new Date();
    if (!inspection.actualStartTime) inspection.actualStartTime = now;
    inspection.inspectedByName = inspection.inspectedByName || who;
    inspection.inspectedById =
      inspection.inspectedById || TenantContext.current()?.userId || (null as any);
    inspection.result = dto.result;
    inspection.acceptedQuantity = accepted;
    inspection.rejectedQuantity = rejected;
    inspection.reworkQuantity = dto.reworkQuantity ?? 0;
    inspection.scrapQuantity = dto.scrapQuantity ?? 0;
    inspection.criticalDefects = dto.criticalDefects ?? 0;
    inspection.majorDefects = dto.majorDefects ?? 0;
    inspection.minorDefects = dto.minorDefects ?? 0;
    inspection.totalDefects =
      inspection.criticalDefects + inspection.majorDefects + inspection.minorDefects;
    const checked = accepted + rejected;
    inspection.rejectionRate = checked ? Number(((rejected / checked) * 100).toFixed(2)) : 0;
    inspection.defectRate = checked
      ? Number(((inspection.totalDefects / checked) * 100).toFixed(2))
      : 0;
    if (dto.notes?.trim()) inspection.notes = dto.notes.trim();
    inspection.status = InspectionStatus.COMPLETED;
    inspection.actualEndTime = now;
    inspection.durationMinutes = Math.floor(
      (now.getTime() - new Date(inspection.actualStartTime).getTime()) / 60000,
    );
    return this.mapToResponseDto(await this.inspectionRepository.save(inspection));
  }

  async calculateStatistics(id: string): Promise<any> {
    const inspection = await this.inspectionRepository.findOne({
      where: { id },
      relations: ['results'],
    });

    if (!inspection) {
      throw new NotFoundException(`Inspection with ID ${id} not found`);
    }

    const total = inspection.parametersChecked;
    const passed = inspection.parametersPassed;
    const failed = inspection.parametersFailed;

    const passRate = total > 0 ? (passed / total) * 100 : 0;
    const failRate = total > 0 ? (failed / total) * 100 : 0;

    return {
      totalParameters: total,
      parametersPassed: passed,
      parametersFailed: failed,
      passRate: Number(passRate.toFixed(2)),
      failRate: Number(failRate.toFixed(2)),
      defectRate: inspection.defectRate,
      rejectionRate: inspection.rejectionRate,
      totalDefects: inspection.totalDefects,
      criticalDefects: inspection.criticalDefects,
      majorDefects: inspection.majorDefects,
      minorDefects: inspection.minorDefects,
    };
  }

  async export(filters?: {
    status?: InspectionStatus;
    inspectionType?: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<{ url: string; message: string }> {
    // Mock export functionality
    return {
      url: 'https://example.com/reports/inspection-report.pdf',
      message: 'Export generated successfully',
    };
  }

  private mapToResponseDto(inspection: Inspection): InspectionResponseDto {
    return {
      id: inspection.id,
      inspectionNumber: inspection.inspectionNumber,
      inspectionName: inspection.inspectionName,
      inspectionType: inspection.inspectionType,
      status: inspection.status,
      result: inspection.result,
      priority: inspection.priority,
      itemCode: inspection.itemCode,
      itemName: inspection.itemName,
      lotQuantity: inspection.lotQuantity,
      sampleSize: inspection.sampleSize,
      acceptedQuantity: inspection.acceptedQuantity,
      rejectedQuantity: inspection.rejectedQuantity,
      scheduledDate: inspection.scheduledDate,
      assignedToName: inspection.assignedToName,
      inspectedByName: inspection.inspectedByName,
      defectRate: inspection.defectRate,
      totalDefects: inspection.totalDefects,
      criticalDefects: inspection.criticalDefects,
      majorDefects: inspection.majorDefects,
      minorDefects: inspection.minorDefects,
      itemId: inspection.itemId,
      batchNumber: inspection.batchNumber,
      lotNumber: inspection.lotNumber,
      workOrderId: inspection.workOrderId,
      workOrderNumber: inspection.workOrderNumber,
      inspectionLocation: inspection.inspectionLocation,
      actualStartTime: inspection.actualStartTime,
      actualEndTime: inspection.actualEndTime,
      approvedBy: inspection.approvedBy,
      approvedAt: inspection.approvedAt,
      rejectedBy: inspection.rejectedBy,
      rejectedAt: inspection.rejectedAt,
      rejectionReason: inspection.rejectionReason,
      notes: inspection.notes,
      createdAt: inspection.createdAt,
      updatedAt: inspection.updatedAt,
    };
  }
}
