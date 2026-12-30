import { nextDocumentNumber } from '../../../common/numbering';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  SimulationScenario,
  SimulationStatus,
  SimulationType,
} from '../entities/simulation-scenario.entity';
import { HistoricalRates, missingInputs, resolveInputs, simulate } from './simulation-model';
import { TenantContext } from '../../../common/tenancy';

/** Completed work orders from this many days back set cost, lead time and on-time rates. */
const HISTORY_DAYS = 180;

@Injectable()
export class SimulationScenarioService {
  constructor(
    @InjectRepository(SimulationScenario)
    private readonly simulationScenarioRepository: Repository<SimulationScenario>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async create(createDto: Partial<SimulationScenario>): Promise<SimulationScenario> {
    const scenarioNumber =
      createDto.scenarioNumber ||
      (await nextDocumentNumber(this.simulationScenarioRepository, 'scenarioNumber', {
        format: (n) => `SIM-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
      }));
    const existing = await this.simulationScenarioRepository.findOne({
      where: { scenarioNumber },
    });

    if (existing) {
      throw new BadRequestException(`Simulation Scenario ${scenarioNumber} already exists`);
    }

    // created_by is NOT NULL: the signed-in user creates it unless the caller says who.
    const ctx = TenantContext.current();
    const scenario = this.simulationScenarioRepository.create({
      ...createDto,
      scenarioNumber,
      createdBy: createDto.createdBy || ctx?.username || ctx?.userId || 'system',
    });
    return this.simulationScenarioRepository.save(scenario);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: SimulationStatus;
    simulationType?: SimulationType;
  }): Promise<SimulationScenario[]> {
    const query = this.simulationScenarioRepository.createQueryBuilder('scenario');

    if (filters?.companyId) {
      query.andWhere('scenario.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('scenario.status = :status', { status: filters.status });
    }

    if (filters?.simulationType) {
      query.andWhere('scenario.simulationType = :simulationType', {
        simulationType: filters.simulationType,
      });
    }

    query.orderBy('scenario.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<SimulationScenario> {
    const scenario = await this.simulationScenarioRepository.findOne({ where: { id } });
    if (!scenario) {
      throw new NotFoundException(`Simulation Scenario with ID ${id} not found`);
    }
    return scenario;
  }

  async update(id: string, updateDto: Partial<SimulationScenario>): Promise<SimulationScenario> {
    const scenario = await this.findOne(id);
    Object.assign(scenario, updateDto);
    return this.simulationScenarioRepository.save(scenario);
  }

  async remove(id: string): Promise<void> {
    const scenario = await this.findOne(id);
    if (scenario.status === 'running') {
      throw new BadRequestException('Cannot delete running simulation');
    }
    await this.simulationScenarioRepository.remove(scenario);
  }

  /**
   * Runs the scenario through a deterministic rough-cut capacity model (see
   * simulation-model.ts): the scenario's baseline and change parameters, with
   * cost per unit, lead time and on-time rate measured from work orders
   * completed in the last 180 days. It used to return random KPIs.
   * A scenario missing inputs is refused with the list of what is missing.
   */
  async runSimulation(id: string, runBy: string): Promise<SimulationScenario> {
    const scenario = await this.findOne(id);

    if (scenario.status === 'running') {
      throw new BadRequestException('Simulation is already running');
    }
    const rates = await this.historicalRates();
    const missing = missingInputs(scenario, rates);
    if (missing.length) {
      throw new BadRequestException(`The scenario needs: ${missing.join(', ')}`);
    }

    const started = new Date();
    const { results, comparison, recommendations, sensitivity } = simulate(
      scenario,
      resolveInputs(scenario, rates),
    );

    scenario.simulationStart = started;
    scenario.runBy = runBy || scenario.runBy;
    scenario.runAt = started;
    scenario.simulationResults = results;
    scenario.comparisonWithBaseline = comparison;
    scenario.recommendations = recommendations;
    scenario.sensitivityAnalysis = sensitivity;
    scenario.status = 'completed';
    scenario.simulationEnd = new Date();

    return this.simulationScenarioRepository.save(scenario);
  }

  /** Cost per unit, cost mix, lead time and on-time rate from recently completed work orders. */
  private async historicalRates(): Promise<HistoricalRates> {
    const [r] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS n,
              SUM("producedQuantity") AS produced,
              SUM("actualTotalCost") AS total,
              SUM("actualMaterialCost") AS material,
              SUM("actualLaborCost") AS labor,
              SUM("actualOverheadCost") AS overhead,
              AVG(("actualEndDate" - "actualStartDate"))
                FILTER (WHERE "actualStartDate" IS NOT NULL AND "actualEndDate" IS NOT NULL) AS lead,
              AVG(CASE WHEN "actualEndDate" <= COALESCE("requiredByDate", "plannedEndDate") THEN 100.0 ELSE 0 END)
                FILTER (WHERE "actualEndDate" IS NOT NULL) AS ontime
         FROM work_orders
        WHERE status::text IN ('Completed', 'Closed')
          AND COALESCE("completedAt", "actualEndDate"::timestamp) >= NOW() - ($1 || ' days')::interval
          AND ($2::text IS NULL OR "companyId" = $2 OR "companyId" IS NULL)`,
      [String(HISTORY_DAYS), TenantContext.companyId() ?? null],
    );
    const n = Number(r?.n) || 0;
    const produced = Number(r?.produced) || 0;
    const total = Number(r?.total) || 0;
    const split = (Number(r?.material) || 0) + (Number(r?.labor) || 0) + (Number(r?.overhead) || 0);
    return {
      sampleSize: n,
      costPerUnit: produced > 0 && total > 0 ? total / produced : null,
      costShares:
        split > 0
          ? {
              material: (Number(r.material) || 0) / split,
              labor: (Number(r.labor) || 0) / split,
              overhead: (Number(r.overhead) || 0) / split,
            }
          : null,
      leadTimeDays: r?.lead === null || r?.lead === undefined ? null : Number(r.lead),
      onTimePercent: r?.ontime === null || r?.ontime === undefined ? null : Number(r.ontime),
    };
  }

  async compareScenarios(scenarioIds: string[]): Promise<any> {
    const scenarios = await Promise.all(scenarioIds.map((id) => this.findOne(id)));

    return {
      scenarios: scenarios.map((s) => ({
        id: s.id,
        name: s.name,
        simulationType: s.simulationType,
        results: s.simulationResults,
      })),
      comparison: scenarios[0]?.comparisonWithBaseline || [],
    };
  }
}
