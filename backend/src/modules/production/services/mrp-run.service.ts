import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Not, Repository } from 'typeorm';
import { MRPRun, MRPRunStatus } from '../entities/mrp-run.entity';
import { WorkOrder, WorkOrderStatus } from '../entities/work-order.entity';
import { BOM } from '../entities/bom.entity';
import { BOMItem } from '../entities/bom-item.entity';
import { MaterialRequirement } from '../entities/material-requirement.entity';
import { PlannedOrder } from '../entities/planned-order.entity';
import { ShortageRecord } from '../entities/shortage-record.entity';
import { Item } from '../../core/entities/item.entity';
import { StockBalance } from '../../inventory/entities/stock-balance.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  computeMaterialRequirements,
  MrpDemandOrder,
  MrpScheduledReceipt,
  MrpSupplyType,
  shortageSeverity,
} from './mrp-engine';

/** The planned order an MRP run suggests for each kind of supply; customer-provided material gets none. */
const PLANNED_ORDER_TYPE: Record<MrpSupplyType, PlannedOrder['orderType'] | null> = {
  purchase: 'purchase',
  production: 'production',
  transfer: 'transfer',
  customer_provided: null,
};

/** Work orders whose material is still to be issued count as MRP demand. */
const OPEN_WORK_ORDER_STATUSES = [
  WorkOrderStatus.DRAFT,
  WorkOrderStatus.SUBMITTED,
  WorkOrderStatus.RELEASED,
  WorkOrderStatus.IN_PROGRESS,
  WorkOrderStatus.ON_HOLD,
];

const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86400000);
const dateOnly = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

function actor(): string {
  const ctx = TenantContext.current();
  return ctx?.username || ctx?.userId || 'system';
}

@Injectable()
export class MRPRunService {
  constructor(
    @InjectRepository(MRPRun)
    private readonly mrpRunRepository: Repository<MRPRun>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Creates a pending run. Number, name, type, dates and creator are filled
   * in when the client leaves them out (horizon defaults to 90 days).
   */
  async create(createDto: Partial<MRPRun>): Promise<MRPRun> {
    if (createDto.runNumber) {
      const existing = await this.mrpRunRepository.findOne({
        where: { runNumber: createDto.runNumber },
      });
      if (existing) {
        throw new BadRequestException(`MRP Run ${createDto.runNumber} already exists`);
      }
    }
    const horizon =
      Number(createDto.planningHorizonDays) > 0 ? Number(createDto.planningHorizonDays) : 90;
    const start = createDto.startDate ? new Date(createDto.startDate) : dateOnly(new Date());
    const runNumber =
      createDto.runNumber ||
      (await nextDocumentNumber(this.mrpRunRepository, 'runNumber', {
        format: (n) => `MRP-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
      }));

    const run = this.mrpRunRepository.create({
      ...createDto,
      runNumber,
      name: createDto.name || `MRP run ${runNumber}`,
      runType: createDto.runType || 'regenerative',
      planningHorizonDays: horizon,
      startDate: start,
      endDate: createDto.endDate ? new Date(createDto.endDate) : addDays(start, horizon),
      createdBy: createDto.createdBy || actor(),
      status: 'pending',
    });
    return this.mrpRunRepository.save(run);
  }

  async findAll(filters?: { companyId?: string; status?: MRPRunStatus }): Promise<MRPRun[]> {
    const query = this.mrpRunRepository.createQueryBuilder('run');

    if (filters?.companyId) {
      query.andWhere('run.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('run.status = :status', { status: filters.status });
    }

    query.orderBy('run.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<MRPRun> {
    const run = await this.mrpRunRepository.findOne({ where: { id } });
    if (!run) {
      throw new NotFoundException(`MRP Run with ID ${id} not found`);
    }
    return run;
  }

  /**
   * Runs MRP: explodes the BOMs of open work orders planned to start inside
   * the run's horizon, nets the component demand against free stock and
   * firmed/released planned orders, and writes material requirements,
   * planned orders (purchase, production or transfer by the BOM line's
   * supply type; none for customer-provided material) and shortage
   * records for this run. Unfirmed output of earlier runs is replaced.
   */
  async execute(id: string): Promise<MRPRun> {
    const run = await this.findOne(id);

    if (run.status === 'running') {
      throw new BadRequestException('MRP Run is already in progress');
    }

    run.status = 'running';
    run.runStartedAt = new Date();
    run.errors = null as any;
    await this.mrpRunRepository.save(run);

    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const end = run.endDate
          ? new Date(run.endDate)
          : addDays(new Date(), run.planningHorizonDays || 90);
        const workOrders = (
          await manager.getRepository(WorkOrder).find({
            where: { status: In(OPEN_WORK_ORDER_STATUSES), bomId: Not(IsNull()) },
          })
        ).filter((wo) => !wo.plannedStartDate || new Date(wo.plannedStartDate) <= end);

        const bomIds = Array.from(new Set(workOrders.map((wo) => wo.bomId).filter(Boolean)));
        const boms = bomIds.length
          ? await manager.getRepository(BOM).find({ where: { id: In(bomIds) } })
          : [];
        const bomItems = bomIds.length
          ? await manager.getRepository(BOMItem).find({ where: { bomId: In(bomIds) } })
          : [];

        const demand: MrpDemandOrder[] = workOrders.map((wo) => {
          const bom = boms.find((b) => b.id === wo.bomId);
          return {
            workOrderId: wo.id,
            workOrderNumber: wo.workOrderNumber,
            itemId: wo.itemId,
            itemCode: wo.itemCode,
            remainingQuantity: Number(wo.plannedQuantity) - Number(wo.producedQuantity || 0),
            requiredDate: wo.plannedStartDate ? new Date(wo.plannedStartDate) : new Date(),
            bomQuantity: Number(bom?.quantity) || 1,
            lines: bomItems
              .filter((li) => li.bomId === wo.bomId)
              .map((li) => ({
                itemId: li.itemId,
                itemCode: li.itemCode,
                itemName: li.itemName,
                uom: li.uom,
                quantity: Number(li.netQuantity) || Number(li.quantity) || 0,
                unitCost: Number(li.unitCost) || 0,
                supplyType: li.supplyType,
              })),
          };
        });

        const componentIds = Array.from(
          new Set(demand.flatMap((d) => d.lines.map((l) => l.itemId))),
        );
        const balances = componentIds.length
          ? await manager.getRepository(StockBalance).find({ where: { itemId: In(componentIds) } })
          : [];
        const freeStock = new Map<string, number>();
        for (const b of balances) {
          const free = Number(
            b.freeQuantity ?? Number(b.availableQuantity) - Number(b.reservedQuantity || 0),
          );
          freeStock.set(
            b.itemId,
            (freeStock.get(b.itemId) ?? 0) + (Number.isFinite(free) ? free : 0),
          );
        }

        const items = new Map(
          componentIds.length &&
          (run.parameters?.includeSafetyStock || run.parameters?.includeLeadTimeOffset)
            ? (
                await manager.getRepository(Item).find({
                  where: { id: In(componentIds) },
                  select: { id: true, safetyStock: true, leadTimeDays: true },
                })
              ).map((i) => [i.id, i] as const)
            : [],
        );

        // Planned orders that earlier runs' users firmed or released are kept
        // (only unfirmed output is replaced below), so they are supply already
        // on its way: net them, or every run suggests the same order again. A
        // released order stops counting once it is due, when its receipt is
        // expected to show up as stock instead. Receipts are time-phased:
        // each covers only demand due on or after its due date (late supply
        // leaves a shortage and a reschedule-in message), and only demand of
        // its own supply type.
        const today = dateOnly(new Date());
        const retained = componentIds.length
          ? await manager.getRepository(PlannedOrder).find({
              where: { itemId: In(componentIds), status: In(['firmed', 'released']) },
            })
          : [];
        const scheduledReceipts = new Map<string, MrpScheduledReceipt[]>();
        for (const po of retained) {
          if (po.status === 'released' && po.dueDate && new Date(po.dueDate) < today) continue;
          const list = scheduledReceipts.get(po.itemId) ?? [];
          list.push({
            quantity: Number(po.quantity) || 0,
            dueDate: po.dueDate ? new Date(po.dueDate) : null,
            orderType: po.orderType,
          });
          scheduledReceipts.set(po.itemId, list);
        }

        const requirements = computeMaterialRequirements(demand, freeStock, {
          scheduledReceipts,
          safetyStock: run.parameters?.includeSafetyStock
            ? new Map([...items].map(([itemId, i]) => [itemId, Number(i.safetyStock) || 0]))
            : undefined,
        });

        // Replace the unfirmed output of earlier runs.
        await manager.getRepository(MaterialRequirement).delete({ mrpRunId: Not(IsNull()) });
        await manager
          .getRepository(PlannedOrder)
          .delete({ mrpRunId: Not(IsNull()), status: 'planned' });
        await manager
          .getRepository(ShortageRecord)
          .delete({ mrpRunId: Not(IsNull()), status: 'open' });

        const who = run.createdBy || actor();
        let plannedOrders = 0;
        let shortages = 0;
        let reschedules = 0;
        for (const req of requirements) {
          await manager.getRepository(MaterialRequirement).save(
            manager.getRepository(MaterialRequirement).create({
              mrpRunId: run.id,
              itemId: req.itemId,
              itemCode: req.itemCode,
              itemName: req.itemName,
              requirementType: 'dependent',
              requirementSource: 'work_order',
              supplyType: req.supplyType,
              sourceDocumentNumber:
                req.pegging
                  .map((p) => p.workOrderId)
                  .join(', ')
                  .slice(0, 250) || null,
              requiredDate: req.requiredDate,
              grossRequirement: req.grossRequirement,
              scheduledReceipts: req.scheduledReceipts,
              projectedAvailable: req.onHand + req.scheduledReceipts - req.grossRequirement,
              netRequirement: req.netRequirement,
              plannedOrderReceipt: PLANNED_ORDER_TYPE[req.supplyType]
                ? req.plannedOrderQuantity
                : 0,
              plannedOrderRelease: PLANNED_ORDER_TYPE[req.supplyType]
                ? req.plannedOrderQuantity
                : 0,
              uom: req.uom || 'PCS',
              onHandQuantity: req.onHand,
              safetyStock: req.safetyStock,
              pegging: req.pegging,
            }),
          );
          if (req.netRequirement <= 0) continue;
          if (req.lateReceipts > 0) reschedules++;

          const orderType = PLANNED_ORDER_TYPE[req.supplyType];
          const dueDate = req.shortageDate ?? req.requiredDate;
          // With lead times on, the order has to go out that much earlier.
          const leadTime = run.parameters?.includeLeadTimeOffset
            ? Number(items.get(req.itemId)?.leadTimeDays) || 0
            : 0;
          if (orderType && req.plannedOrderQuantity > 0) {
            const orderNumber = await nextDocumentNumber(manager, PlannedOrder, 'orderNumber', {
              format: (n) => `PLO-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
            });
            await manager.getRepository(PlannedOrder).save(
              manager.getRepository(PlannedOrder).create({
                orderNumber,
                mrpRunId: run.id,
                orderType,
                status: 'planned',
                itemId: req.itemId,
                itemCode: req.itemCode,
                itemName: req.itemName,
                quantity: req.plannedOrderQuantity,
                uom: req.uom || 'PCS',
                plannedStartDate: leadTime > 0 ? addDays(dueDate, -leadTime) : dueDate,
                plannedEndDate: dueDate,
                dueDate,
                demandSources: req.pegging.map((p) => ({
                  type: 'work_order' as const,
                  sourceId: p.workOrderId,
                  quantity: p.quantity,
                  dueDate: req.requiredDate.toISOString().slice(0, 10),
                })),
                estimatedCost: req.unitCost
                  ? Math.round(req.unitCost * req.plannedOrderQuantity * 100) / 100
                  : null,
                priority: shortageSeverity(dueDate) === 'critical' ? 9 : 5,
                createdBy: who,
              }),
            );
            plannedOrders++;
          }

          if (req.shortageQuantity > 0) {
            const shortDate = req.shortageDate ?? req.requiredDate;
            const shortageNumber = await nextDocumentNumber(
              manager,
              ShortageRecord,
              'shortageNumber',
              {
                format: (n) => `SHT-${new Date().getFullYear()}-${String(n).padStart(5, '0')}`,
              },
            );
            await manager.getRepository(ShortageRecord).save(
              manager.getRepository(ShortageRecord).create({
                shortageNumber,
                mrpRunId: run.id,
                status: 'open',
                severity: shortageSeverity(shortDate),
                itemId: req.itemId,
                itemCode: req.itemCode,
                itemName: req.itemName,
                shortageDate: shortDate,
                requiredQuantity: req.grossRequirement,
                availableQuantity: Math.max(0, req.grossRequirement - req.shortageQuantity),
                shortageQuantity: req.shortageQuantity,
                uom: req.uom || 'PCS',
                affectedOrders: req.pegging.map((p) => ({
                  orderType: 'work_order' as const,
                  orderId: p.workOrderId,
                  orderNumber: p.workOrderId,
                  impactedQuantity: p.quantity,
                  dueDate: req.requiredDate.toISOString().slice(0, 10),
                })),
                resolutionNotes:
                  req.lateReceipts > 0
                    ? `Reschedule in: ${req.lateReceipts} ${req.uom || 'PCS'} of firmed/released supply is due after ${shortDate.toISOString().slice(0, 10)}`
                    : null,
                createdBy: who,
              } as Partial<ShortageRecord>),
            );
            shortages++;
          }
        }
        return {
          workOrders: workOrders.length,
          requirements: requirements.length,
          plannedOrders,
          shortages,
          reschedules,
        };
      });

      run.itemsProcessed = result.requirements;
      run.plannedOrdersCreated = result.plannedOrders;
      run.actionMessagesGenerated = result.shortages + result.reschedules;
      run.summary = {
        totalRequirements: result.requirements,
        totalPlannedOrders: result.plannedOrders,
        totalPurchaseRequisitions: 0,
        totalReschedulingActions: result.reschedules,
        totalCancellationActions: 0,
        exceptions: result.shortages,
      };
      run.status = 'completed';
      run.runCompletedAt = new Date();
      return this.mrpRunRepository.save(run);
    } catch (err) {
      run.status = 'failed';
      run.runCompletedAt = new Date();
      run.errors = [
        {
          itemId: '',
          errorCode: 'MRP_FAILED',
          message: err instanceof Error ? err.message : String(err),
          timestamp: new Date().toISOString(),
        },
      ] as any;
      await this.mrpRunRepository.save(run);
      throw err;
    }
  }

  async getResults(id: string): Promise<any> {
    const run = await this.findOne(id);
    return {
      runId: run.id,
      runNumber: run.runNumber,
      status: run.status,
      summary: run.summary,
      metrics: {
        itemsProcessed: run.itemsProcessed,
        plannedOrdersCreated: run.plannedOrdersCreated,
        actionMessagesGenerated: run.actionMessagesGenerated,
      },
    };
  }
}
