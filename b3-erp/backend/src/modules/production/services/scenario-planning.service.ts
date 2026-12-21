import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ScenarioPlanning,
  DisruptionType,
  ScenarioStatus,
} from '../entities/scenario-planning.entity';
import { assessScenario } from './scenario-impact-model';

@Injectable()
export class ScenarioPlanningService {
  constructor(
    @InjectRepository(ScenarioPlanning)
    private readonly scenarioPlanningRepository: Repository<ScenarioPlanning>,
  ) {}

  async create(createDto: Partial<ScenarioPlanning>): Promise<ScenarioPlanning> {
    const record = this.scenarioPlanningRepository.create(createDto);
    record.status = 'draft';
    return this.scenarioPlanningRepository.save(record);
  }

  async findAll(filters?: {
    companyId?: string;
    disruptionType?: DisruptionType;
    status?: ScenarioStatus;
  }): Promise<ScenarioPlanning[]> {
    const query = this.scenarioPlanningRepository.createQueryBuilder('scenario');

    if (filters?.companyId) {
      query.andWhere('scenario.companyId = :companyId', { companyId: filters.companyId });
    }
    if (filters?.disruptionType) {
      query.andWhere('scenario.disruptionType = :disruptionType', {
        disruptionType: filters.disruptionType,
      });
    }
    if (filters?.status) {
      query.andWhere('scenario.status = :status', { status: filters.status });
    }

    query.orderBy('scenario.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<ScenarioPlanning> {
    const record = await this.scenarioPlanningRepository.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException(`Scenario Planning with ID ${id} not found`);
    }
    return record;
  }

  async update(id: string, updateDto: Partial<ScenarioPlanning>): Promise<ScenarioPlanning> {
    const record = await this.findOne(id);
    if (record.status === 'approved') {
      throw new BadRequestException('Cannot modify approved scenarios');
    }
    Object.assign(record, updateDto);
    return this.scenarioPlanningRepository.save(record);
  }

  async remove(id: string): Promise<void> {
    const record = await this.findOne(id);
    if (record.status === 'approved') {
      throw new BadRequestException('Cannot delete approved scenarios');
    }
    await this.scenarioPlanningRepository.remove(record);
  }

  /** Computes the impact from the scenario's parameters and marks it analyzed. */
  async analyze(id: string): Promise<ScenarioPlanning> {
    const record = await this.findOne(id);
    if (record.status === 'approved' || record.status === 'archived') {
      throw new BadRequestException(`Cannot analyze a scenario that is ${record.status}`);
    }
    const result = assessScenario(record.parameters);
    record.impactAnalysis = result.impactAnalysis;
    record.severity = result.severity;
    record.estimatedFinancialImpact = result.estimatedFinancialImpact as number;
    if (result.estimatedRecoveryDays != null)
      record.estimatedRecoveryDays = result.estimatedRecoveryDays;
    record.lastReviewDate = new Date();
    record.status = 'analyzed';
    return this.scenarioPlanningRepository.save(record);
  }

  async approve(id: string, approvedBy: string): Promise<ScenarioPlanning> {
    const record = await this.findOne(id);
    if (record.status !== 'analyzed') {
      throw new BadRequestException('Scenario must be analyzed before approval');
    }
    record.status = 'approved';
    record.approvedBy = approvedBy;
    record.approvedAt = new Date();
    return this.scenarioPlanningRepository.save(record);
  }

  async archive(id: string): Promise<ScenarioPlanning> {
    const record = await this.findOne(id);
    record.status = 'archived';
    return this.scenarioPlanningRepository.save(record);
  }

  async addMitigationStrategy(id: string, strategy: any): Promise<ScenarioPlanning> {
    const record = await this.findOne(id);
    if (!record.mitigationStrategies) {
      record.mitigationStrategies = [];
    }
    record.mitigationStrategies.push(strategy);
    return this.scenarioPlanningRepository.save(record);
  }

  /** What-if: assesses the given parameters (or the stored ones) and saves the result. */
  async runImpactAnalysis(id: string, parameters?: any[]): Promise<any> {
    const record = await this.findOne(id);
    if (Array.isArray(parameters) && parameters.length) record.parameters = parameters;
    const result = assessScenario(record.parameters);
    record.impactAnalysis = result.impactAnalysis;
    record.severity = result.severity;
    record.estimatedFinancialImpact = result.estimatedFinancialImpact as number;
    if (result.estimatedRecoveryDays != null)
      record.estimatedRecoveryDays = result.estimatedRecoveryDays;
    await this.scenarioPlanningRepository.save(record);

    return {
      scenarioId: id,
      scenarioName: record.scenarioName,
      impactResults: result.impactAnalysis,
      severity: result.severity,
      totalFinancialImpact: result.estimatedFinancialImpact,
      recoveryDays: result.estimatedRecoveryDays,
    };
  }

  async getScenarioSummary(companyId: string): Promise<any> {
    const scenarios = await this.findAll({ companyId });

    const byStatus: Record<ScenarioStatus, number> = {
      draft: 0,
      analyzed: 0,
      approved: 0,
      archived: 0,
    };
    const byType: Record<string, number> = {};

    scenarios.forEach((s) => {
      byStatus[s.status]++;
      byType[s.disruptionType] = (byType[s.disruptionType] || 0) + 1;
    });

    const totalMitigations = scenarios.reduce(
      (sum, s) => sum + (s.mitigationStrategies?.length || 0),
      0,
    );

    return {
      totalScenarios: scenarios.length,
      byStatus,
      byType,
      totalMitigations,
      avgRecoveryDays:
        scenarios.filter((s) => s.estimatedRecoveryDays).length > 0
          ? scenarios.reduce((sum, s) => sum + (s.estimatedRecoveryDays || 0), 0) /
            scenarios.filter((s) => s.estimatedRecoveryDays).length
          : 0,
    };
  }
}
