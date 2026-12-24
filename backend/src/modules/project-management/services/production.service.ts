import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { ProductionLog, OperationType } from '../entities/production-log.entity';
import { NestingAsset, NestingStatus } from '../entities/nesting-asset.entity';
import { TrialReport } from '../entities/trial-report.entity';

/** Percentages for one machine; null where the logs cannot tell. */
export interface MachineOee {
  availability: number | null;
  performance: number | null;
  quality: number | null;
  oee: number | null;
}

@Injectable()
export class ProductionService {
  constructor(
    @InjectRepository(ProductionLog)
    private logRepository: Repository<ProductionLog>,
    @InjectRepository(NestingAsset)
    private nestingRepository: Repository<NestingAsset>,
    @InjectRepository(TrialReport)
    private trialRepository: Repository<TrialReport>,
  ) {}

  // --- Production Logging & Governance ---

  async logOperation(data: Partial<ProductionLog>): Promise<ProductionLog> {
    // Governance: Rule 5.6 & 5.7
    // If bending (5.7) is requested, check if etching (5.6) is completed
    if (data.operationType === OperationType.BENDING) {
      const etchingComplete = await this.logRepository.findOne({
        where: {
          projectId: data.projectId,
          operationType: OperationType.ETCHING,
        },
      });

      if (!etchingComplete) {
        throw new BadRequestException(
          'HARD GATE: Logo Etching (Operation 5.6) must be verified before Bending.',
        );
      }
    }

    if (!Object.values(OperationType).includes(data.operationType as OperationType)) {
      throw new BadRequestException(`Unknown operation ${data.operationType}`);
    }
    const log = this.logRepository.create({
      ...data,
      startTime: data.startTime ? new Date(data.startTime) : new Date(),
      endTime: data.endTime ? new Date(data.endTime) : undefined,
      yieldCount: data.yieldCount ?? 0,
      rejectCount: data.rejectCount ?? 0,
    });
    return this.logRepository.save(log);
  }

  /** Latest operations logged against a project. */
  async getLogs(projectId: string): Promise<ProductionLog[]> {
    return this.logRepository.find({
      where: { projectId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  // --- OEE Calculation Logic ---

  async calculateMachineOEE(
    machineId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<MachineOee> {
    const logs = await this.logRepository.find({
      where: { machineId, startTime: Between(startDate, endDate) },
    });

    const totalYield = logs.reduce((sum, log) => sum + log.yieldCount, 0);
    const totalRejects = logs.reduce((sum, log) => sum + log.rejectCount, 0);

    const pieces = totalYield + totalRejects;
    const minutes = (rows: ProductionLog[]) =>
      rows.reduce(
        (sum, log) =>
          sum +
          Math.max(0, (log.endTime ?? new Date()).getTime() - log.startTime.getTime()) / 60000,
        0,
      );
    const logged = minutes(logs);
    const idle = minutes(logs.filter((log) => log.idleReason));

    // The logs hold no standard speed, so performance and a full OEE cannot be worked out here.
    return {
      availability: logged > 0 ? ((logged - idle) / logged) * 100 : null,
      performance: null,
      quality: pieces > 0 ? (totalYield / pieces) * 100 : null,
      oee: null,
    };
  }

  // --- Nesting & Drawings ---

  async getNestingAssets(projectId: string): Promise<NestingAsset[]> {
    return this.nestingRepository.find({ where: { projectId }, order: { revision: 'DESC' } });
  }

  /** New file, or the next revision of a file with the same name (older revisions become obsolete). */
  async addNestingAsset(
    projectId: string,
    dto: { fileName: string; fileType: string; attachmentId: string },
  ): Promise<NestingAsset> {
    const previous = await this.nestingRepository.find({
      where: { projectId, fileName: dto.fileName },
    });
    const revision = previous.length ? Math.max(...previous.map((p) => p.revision ?? 1)) + 1 : 1;
    for (const p of previous) {
      if (p.status !== NestingStatus.OBSOLETE) {
        p.status = NestingStatus.OBSOLETE;
        await this.nestingRepository.save(p);
      }
    }
    return this.nestingRepository.save(
      this.nestingRepository.create({
        projectId,
        fileName: dto.fileName,
        fileType: dto.fileType,
        revision,
        status: NestingStatus.PENDING,
        metadata: { attachmentId: dto.attachmentId },
      }),
    );
  }

  async setNestingStatus(id: string, status: string): Promise<NestingAsset> {
    if (!Object.values(NestingStatus).includes(status as NestingStatus)) {
      throw new BadRequestException(`Unknown status ${status}`);
    }
    const asset = await this.nestingRepository.findOne({ where: { id } });
    if (!asset) throw new NotFoundException('Nesting asset not found');
    asset.status = status as NestingStatus;
    return this.nestingRepository.save(asset);
  }

  // --- Trial Reports ---

  async createTrialReport(projectId: string, inspectedBy: string): Promise<TrialReport> {
    const report = this.trialRepository.create({ projectId, inspectedBy });
    return this.trialRepository.save(report);
  }

  async updateTrialResult(id: string, result: string, notes: string): Promise<TrialReport> {
    const report = await this.trialRepository.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Trial report not found');
    report.result = result;
    report.notes = notes;
    return this.trialRepository.save(report);
  }
}
