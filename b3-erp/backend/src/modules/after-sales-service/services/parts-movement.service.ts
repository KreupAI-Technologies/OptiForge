import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { PartsMovement } from '../entities/parts-movement.entity';

export type MovementKind = 'requisition' | 'consumption' | 'return';

/** Number prefix per kind; each series is allocated under a lock. */
const PREFIX: Record<MovementKind, string> = {
  requisition: 'SPR',
  consumption: 'SPC',
  return: 'SPT',
};

/** The page's own number field for each kind. */
const NUMBER_FIELD: Record<MovementKind, string> = {
  requisition: 'requisitionNumber',
  consumption: 'consumptionId',
  return: 'returnId',
};

/** Requisition fields only the workflow writes (approval, warehouse, stock issue). */
const REQUISITION_SYSTEM_FIELDS = [
  'approvedBy',
  'approvalDate',
  'warehouseId',
  'warehouseCode',
  'warehouseName',
  'issueToken',
  'issueStartedAt',
  'stockEntryId',
  'stockEntryNumber',
  'consumptionId',
  'consumptionRecordId',
  'actualCost',
  'deliveredDate',
  'receivedBy',
];

/** Fields the pages may change on an existing record. Identity and numbering stay fixed. */
const FIXED = new Set(['id', 'movementType', 'reference', 'createdAt', 'updatedAt']);

/**
 * Spare-parts requisitions, consumptions and returns for the after-sales
 * pages, stored in as_parts_movement.
 *
 * This used to serve three hard-coded sample lists from memory and had no
 * write endpoints, although the pages send updates. Records now persist; the
 * page-specific fields live in `meta` and are returned flattened, as before.
 */
@Injectable()
export class PartsMovementService {
  constructor(
    @InjectRepository(PartsMovement)
    private readonly repo: Repository<PartsMovement>,
  ) {}

  getRequisitions() {
    return this.list('requisition');
  }

  getConsumptions() {
    return this.list('consumption');
  }

  getReturns() {
    return this.list('return');
  }

  async list(kind: MovementKind): Promise<Record<string, any>[]> {
    const rows = await this.repo.find({
      where: { movementType: kind },
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => toView(r, kind));
  }

  async get(kind: MovementKind, id: string): Promise<Record<string, any>> {
    return toView(await this.find(kind, id), kind);
  }

  async create(
    kind: MovementKind,
    body: Record<string, any>,
    actor?: string,
  ): Promise<Record<string, any>> {
    const saved = await this.repo.manager.transaction((m) =>
      this.createWithin(m, kind, body, actor),
    );
    return toView(saved, kind);
  }

  /** Creates a record inside the caller's transaction, with a locked sequential number. */
  async createWithin(
    m: EntityManager,
    kind: MovementKind,
    body: Record<string, any>,
    actor?: string,
  ): Promise<PartsMovement> {
    const items = Array.isArray(body.items) ? body.items : [];
    const reference = await nextNumber(m, kind);
    const row = m.getRepository(PartsMovement).create({
      movementType: kind,
      reference,
      jobNumber: str(body.jobNumber ?? body.serviceRequestId ?? body.workOrderNumber),
      engineer: str(body.engineer ?? body.requestedBy ?? body.consumedBy ?? body.returnedBy),
      customerName: str(body.customerName),
      status: str(body.status) ?? (kind === 'requisition' ? 'submitted' : 'pending'),
      priority: str(body.priority),
      totalItems: items.length,
      totalValue: round(items.reduce((a: number, i: any) => a + (Number(i?.totalCost) || 0), 0)),
      warehouse: str(body.warehouse ?? body.deliveryLocation ?? body.location),
      reason: str(body.reason ?? body.justification)?.slice(0, 200) ?? null,
      items,
      meta: { ...stripFixed(body), [NUMBER_FIELD[kind]]: reference, createdBy: actor ?? null },
    } as Partial<PartsMovement>);
    return m.getRepository(PartsMovement).save(row);
  }

  async update(
    kind: MovementKind,
    id: string,
    body: Record<string, any>,
    actor?: string,
  ): Promise<Record<string, any>> {
    const row = await this.find(kind, id);
    const patch = stripFixed(body);
    if (kind === 'requisition') {
      // A requisition's status, lines and stock issue move only through
      // raise / approve / reject / issue (PartsRequisitionService).
      if (patch.status !== undefined && String(patch.status) !== row.status) {
        throw new BadRequestException(
          'Change a requisition\'s status with approve, reject or issue',
        );
      }
      if (patch.items !== undefined && !['draft', 'submitted'].includes(row.status)) {
        throw new BadRequestException(`The lines of a ${row.status} requisition cannot be changed`);
      }
      for (const k of REQUISITION_SYSTEM_FIELDS) delete patch[k];
    }
    if (patch.items !== undefined) {
      if (!Array.isArray(patch.items)) {
        throw new BadRequestException('items must be an array');
      }
      row.items = patch.items;
      row.totalItems = patch.items.length;
      row.totalValue = round(
        patch.items.reduce((a: number, i: any) => a + (Number(i?.totalCost) || 0), 0),
      );
    }
    if (patch.status !== undefined) {
      row.status = String(patch.status).slice(0, 30);
    }
    if (patch.priority !== undefined) {
      row.priority = String(patch.priority).slice(0, 20);
    }
    if (patch.customerName !== undefined) {
      row.customerName = String(patch.customerName).slice(0, 200);
    }
    row.meta = {
      ...(row.meta ?? {}),
      ...patch,
      [NUMBER_FIELD[kind]]: row.reference,
      updatedBy: actor ?? null,
    };
    return toView(await this.repo.save(row), kind);
  }

  private async find(kind: MovementKind, id: string): Promise<PartsMovement> {
    // Pages address records by id or by their number.
    const row = isUuid(id)
      ? await this.repo.findOne({ where: { id, movementType: kind } })
      : await this.repo.findOne({ where: { reference: id, movementType: kind } });
    if (!row) {
      throw new NotFoundException(`${kind} ${id} not found`);
    }
    return row;
  }
}

function toView(r: PartsMovement, kind: MovementKind): Record<string, any> {
  return {
    ...(r.meta ?? {}),
    id: r.id,
    [NUMBER_FIELD[kind]]: r.reference,
    reference: r.reference,
    status: r.status,
    priority: r.priority,
    customerName: r.customerName,
    totalItems: r.totalItems,
    totalValue: Number(r.totalValue),
    items: r.items ?? [],
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function stripFixed(body: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(body ?? {})) {
    if (!FIXED.has(k) && !Object.values(NUMBER_FIELD).includes(k)) {
      out[k] = v;
    }
  }
  return out;
}

function str(v: unknown): string | null {
  return v === undefined || v === null || v === '' ? null : String(v);
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}

function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

/** SPR-YYYYMM-NNNNN (and SPC/SPT), allocated under a lock so concurrent calls don't collide. */
async function nextNumber(m: EntityManager, kind: MovementKind): Promise<string> {
  const d = new Date();
  const prefix = `${PREFIX[kind]}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-`;
  await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`as_parts_movement:${prefix}`]);
  const [row] = await m.query(
    `SELECT MAX(CAST(SUBSTRING("reference" FROM $1::int) AS BIGINT)) AS max
       FROM as_parts_movement
      WHERE LEFT("reference", $2::int) = $3 AND SUBSTRING("reference" FROM $1::int) ~ '^[0-9]+$'`,
    [prefix.length + 1, prefix.length, prefix],
  );
  return `${prefix}${String(Number(row?.max ?? 0) + 1).padStart(5, '0')}`;
}
