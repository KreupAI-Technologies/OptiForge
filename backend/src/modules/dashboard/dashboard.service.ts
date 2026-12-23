import {
  AUTHENTICATED,
  hasPermission,
  requiredPermission,
} from '../../common/access/access-policy';
import { Injectable, Logger } from '@nestjs/common';
import {
  DataSource,
  EntityTarget,
  FindOptionsWhere,
  In,
  MoreThanOrEqual,
  ObjectLiteral,
} from 'typeorm';
import { PrismaService } from '../prisma/prisma.service';
import { Invoice, InvoiceType } from '../finance/entities/invoice.entity';
import { Item } from '../core/entities/item.entity';
import { WorkOrder, WorkOrderStatus } from '../production/entities/work-order.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Employee } from '../hr/entities/employee.entity';
import { Lead } from '../crm/entities/lead.entity';
import { CrmCustomer } from '../crm/entities/crm-customer.entity';
import { User } from '../it-admin/entities/user.entity';
import { Shipment } from '../logistics/entities/shipment.entity';
import { WorkflowApproval } from '../workflow/entities/workflow-approval.entity';
import { CostEstimate } from '../estimation/entities/cost-estimate.entity';
import { ReportSavedItem } from '../reports/entities/report-saved-item.entity';
import { OPEN_TICKET_STATUS_VALUES } from '../support/services/ticket-status';
import { Project } from '../project/entities/project.entity';
import { ServiceRequestRecord } from '../after-sales-service/entities/service-request-record.entity';
import { WorkCenter } from '../production/entities/work-center.entity';
import { AuditEvent } from '../../common/audit/audit-event.entity';
import {
  ACTIVITY_ENTITY_NAMES,
  ActivityItem,
  ACTIVITY_SOURCES,
  describeActivity,
  insertedRef,
} from './activity-feed';

/** Records created within this many days count as "new" on the module cards. */
export const NEW_RECORD_WINDOW_DAYS = 7;

/** Work orders that are on the floor or about to be. */
export const ACTIVE_WORK_ORDER_STATUSES = [
  WorkOrderStatus.RELEASED,
  WorkOrderStatus.IN_PROGRESS,
  WorkOrderStatus.ON_HOLD,
];

/** One landing-page module card: what it counts, how many, how many are new. */
export interface ModuleSummary {
  /** What `total` counts, e.g. "leads". */
  unit: string;
  /** null when the count could not be read. */
  total: number | null;
  new: number | null;
}

/**
 * Overview counts for the landing (/) and command-center (/dashboard) pages.
 *
 * Every count reads the store the module's own screens use (TypeORM `items`,
 * `hr_employees`, `crm_customers`, ...), inside the caller's company: TypeORM
 * finds go through the tenant query filter and Prisma models through the
 * tenant scope. A count that fails is returned as null (shown as "—"), never
 * as 0, so a broken query can't pass for an empty module.
 */
@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dataSource: DataSource,
  ) {}

  private async safe(label: string, fn: () => Promise<number>): Promise<number | null> {
    try {
      const value = await fn();
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    } catch (err) {
      this.logger.warn(
        `dashboard overview: count "${label}" failed (${(err as Error)?.message ?? err})`,
      );
      return null;
    }
  }

  private count<T extends ObjectLiteral>(entity: EntityTarget<T>, where?: FindOptionsWhere<T>) {
    return this.dataSource.getRepository(entity).count(where ? { where } : undefined);
  }

  /** total + created since `since`, for a TypeORM entity with createdAt. */
  private async typeorm<T extends ObjectLiteral>(
    label: string,
    unit: string,
    entity: EntityTarget<T>,
    since: Date,
    where: FindOptionsWhere<T> = {},
  ): Promise<ModuleSummary> {
    const [total, fresh] = await Promise.all([
      this.safe(label, () => this.count(entity, where)),
      this.safe(`${label} new`, () =>
        this.count(entity, {
          ...where,
          createdAt: MoreThanOrEqual(since),
        } as unknown as FindOptionsWhere<T>),
      ),
    ]);
    return { unit, total, new: fresh };
  }

  /** Work orders by stage plus the work centers' current status. */
  async getProduction(now: Date = new Date()) {
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const [released, inProgress, onHold, completedToday, centers] = await Promise.all([
      this.safe('wo released', () => this.count(WorkOrder, { status: WorkOrderStatus.RELEASED })),
      this.safe('wo in progress', () =>
        this.count(WorkOrder, { status: WorkOrderStatus.IN_PROGRESS }),
      ),
      this.safe('wo on hold', () => this.count(WorkOrder, { status: WorkOrderStatus.ON_HOLD })),
      this.safe('wo completed today', () =>
        this.count(WorkOrder, {
          status: In([WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED]),
          completedAt: MoreThanOrEqual(startOfDay),
        }),
      ),
      this.dataSource
        .getRepository(WorkCenter)
        .find({ where: { isActive: true }, order: { workCenterName: 'ASC' }, take: 6 })
        .catch((err) => {
          this.logger.warn(
            `dashboard production: work centers failed (${(err as Error)?.message ?? err})`,
          );
          return [] as WorkCenter[];
        }),
    ]);
    return {
      released,
      inProgress,
      onHold,
      completedToday,
      workCenters: centers.map((c) => ({
        id: c.id,
        code: c.workCenterCode,
        name: c.workCenterName,
        status: c.status,
      })),
    };
  }

  /** Numbers of documents whose creation is not in the audit trail (imported or seeded ones). */
  private async readDocumentRefs(events: AuditEvent[], refs: Map<string, string>): Promise<void> {
    for (const { entityName, numberField } of ACTIVITY_SOURCES) {
      const ids = events
        .filter((e) => e.entityName === entityName && e.entityId && !refs.has(e.entityId))
        .map((e) => e.entityId as string);
      if (ids.length === 0) continue;
      const documents = await this.dataSource
        .getRepository<{ id: string } & Record<string, unknown>>(entityName)
        .find({ where: { id: In([...new Set(ids)]) } })
        .catch((err) => {
          this.logger.warn(
            `dashboard ${entityName} lookup failed (${(err as Error)?.message ?? err})`,
          );
          return [];
        });
      for (const d of documents) if (d[numberField]) refs.set(d.id, String(d[numberField]));
    }
  }

  /** Latest business documents created or moved to a new status (audit trail). */
  async getActivity(limit = 8): Promise<ActivityItem[]> {
    const repo = this.dataSource.getRepository(AuditEvent);
    const events = await repo
      .find({
        where: {
          entityName: In(ACTIVITY_ENTITY_NAMES),
          action: In(['insert', 'update', 'remove']),
        },
        order: { occurredAt: 'DESC' },
        take: limit * 6,
      })
      .catch((err) => {
        this.logger.warn(`dashboard activity failed (${(err as Error)?.message ?? err})`);
        return [] as AuditEvent[];
      });
    const needRef = [
      ...new Set(
        events.filter((e) => e.action !== 'insert' && e.entityId).map((e) => e.entityId as string),
      ),
    ];
    const refs = new Map<string, string>();
    for (const e of events) {
      const r = insertedRef(e);
      if (r && e.entityId) refs.set(e.entityId, r);
    }
    const missing = needRef.filter((id) => !refs.has(id));
    if (missing.length) {
      const inserts = await repo
        .find({
          where: { entityId: In(missing), action: 'insert', entityName: In(ACTIVITY_ENTITY_NAMES) },
        })
        .catch(() => [] as AuditEvent[]);
      for (const e of inserts) {
        const r = insertedRef(e);
        if (r && e.entityId) refs.set(e.entityId, r);
      }
    }
    await this.readDocumentRefs(events, refs);
    const items: ActivityItem[] = [];
    for (const e of events) {
      const item = describeActivity(e, e.entityId ? refs.get(e.entityId) : null);
      if (item) items.push(item);
      if (items.length >= limit) break;
    }
    return items;
  }

  /**
   * `permissions` are the caller's grants: a module's counts, the matching
   * headline numbers and its activity lines are left out unless the caller
   * may view that module (undefined = no filtering, for internal callers).
   */
  async getOverview(now: Date = new Date(), permissions?: string[]) {
    const since = new Date(now.getTime() - NEW_RECORD_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const openTicketWhere = { status: { in: [...OPEN_TICKET_STATUS_VALUES] } };

    const [
      crm,
      sales,
      estimation,
      inventory,
      production,
      procurement,
      finance,
      hr,
      workflow,
      reports,
      logistics,
      support,
      itAdmin,
      customers,
      activeWorkOrders,
      projects,
      afterSales,
    ] = await Promise.all([
      this.typeorm('leads', 'leads', Lead, since),
      (async (): Promise<ModuleSummary> => ({
        unit: 'orders',
        total: await this.safe('salesOrders', () => this.prisma.salesOrder.count()),
        new: await this.safe('salesOrders new', () =>
          this.prisma.salesOrder.count({ where: { createdAt: { gte: since } } }),
        ),
      }))(),
      this.typeorm('costEstimates', 'estimates', CostEstimate, since),
      this.typeorm('items', 'items', Item, since),
      this.typeorm('workOrders', 'work orders', WorkOrder, since),
      this.typeorm('purchaseOrders', 'purchase orders', PurchaseOrder, since),
      this.typeorm('salesInvoices', 'invoices', Invoice, since, {
        invoiceType: InvoiceType.SALES_INVOICE,
      }),
      this.typeorm('employees', 'employees', Employee, since),
      this.typeorm('pendingApprovals', 'pending approvals', WorkflowApproval, since, {
        status: In(['pending', 'in_review']),
      }),
      this.typeorm('savedReports', 'saved reports', ReportSavedItem, since),
      this.typeorm('shipments', 'shipments', Shipment, since),
      (async (): Promise<ModuleSummary> => ({
        unit: 'open tickets',
        total: await this.safe('openTickets', () =>
          this.prisma.supportTicket.count({ where: openTicketWhere }),
        ),
        new: await this.safe('openTickets new', () =>
          this.prisma.supportTicket.count({
            where: { ...openTicketWhere, createdAt: { gte: since } },
          }),
        ),
      }))(),
      this.typeorm('users', 'users', User, since),
      this.safe('customers', () => this.count(CrmCustomer)),
      this.safe('activeWorkOrders', () =>
        this.count(WorkOrder, { status: In(ACTIVE_WORK_ORDER_STATUSES) }),
      ),
      this.typeorm('projects', 'projects', Project, since),
      this.typeorm('serviceRequests', 'service requests', ServiceRequestRecord, since),
    ]);

    const modules: Record<string, ModuleSummary> = {
      crm,
      sales,
      estimation,
      inventory,
      production,
      procurement,
      finance,
      hr,
      workflow,
      reports,
      logistics,
      support,
      'it-admin': itAdmin,
      'project-management': projects,
      'after-sales-service': afterSales,
    };

    const metrics = {
      totalOrders: sales.total,
      totalInvoices: finance.total,
      inventoryItems: inventory.total,
      /** Work orders released, in progress or on hold. */
      production: activeWorkOrders,
      employees: hr.total,
      customers,
      openTickets: support.total,
    };

    const can = (area: string) => {
      if (!permissions) return true;
      const needed = requiredPermission('GET', area);
      return needed === AUTHENTICATED || (!!needed && hasPermission(permissions, needed));
    };
    const visibleModules = Object.fromEntries(Object.entries(modules).filter(([key]) => can(key)));
    const METRIC_AREA: Record<keyof typeof metrics, string> = {
      totalOrders: 'sales',
      totalInvoices: 'finance',
      inventoryItems: 'inventory',
      production: 'production',
      employees: 'hr',
      customers: 'crm',
      openTickets: 'support',
    };
    for (const key of Object.keys(metrics) as Array<keyof typeof metrics>) {
      if (!can(METRIC_AREA[key])) metrics[key] = null;
    }

    const [productionPanel, activity] = await Promise.all([
      can('production') ? this.getProduction(now) : Promise.resolve(null),
      this.getActivity(permissions ? 24 : 8),
    ]);

    return {
      generatedAt: now.toISOString(),
      newWindowDays: NEW_RECORD_WINDOW_DAYS,
      metrics,
      modules: visibleModules,
      productionPanel,
      activity: activity.filter((a) => can(a.module)).slice(0, 8),
      tiles: [
        { key: 'totalOrders', label: 'Total Orders', value: metrics.totalOrders },
        { key: 'totalInvoices', label: 'Invoices', value: metrics.totalInvoices },
        { key: 'production', label: 'Active Work Orders', value: metrics.production },
        { key: 'inventoryItems', label: 'Inventory Items', value: metrics.inventoryItems },
      ].filter((t) => can(METRIC_AREA[t.key as keyof typeof metrics])),
    };
  }
}
