import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { SafetyPpe } from '../entities/safety-ppe.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** Conditions in which returned PPE can go back on the shelf. */
const REUSABLE = ['New', 'Good', 'Fair'];

export function stockStatus(inStock: number, reorderLevel: number): string {
  if (inStock <= 0) return 'out-of-stock';
  if (inStock <= reorderLevel) return 'reorder';
  return 'in-stock';
}

/**
 * PPE store and issue register over one table.
 * recordType 'stock': a catalogue item with its on-hand quantity
 *   (inStock) and reorder level; stock is received in, never typed over.
 * recordType 'issue': PPE handed to an employee. Issuing takes it out of
 *   stock (refused when there is not enough); returning it in a reusable
 *   condition puts it back; poor / damaged returns and losses are written
 *   off. A replacement returns the old issue and issues a new one.
 */
@Injectable()
export class SafetyPpeService {
  constructor(
    @InjectRepository(SafetyPpe)
    private readonly repo: Repository<SafetyPpe>,
  ) {}

  async findAll(companyId: string, recordType?: string, status?: string): Promise<SafetyPpe[]> {
    const where: Record<string, any> = { companyId };
    if (recordType) where.recordType = In(recordType.split(','));
    if (status) where.status = In(status.split(','));
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SafetyPpe> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`PPE record ${id} not found`);
    return entity;
  }

  private async locked(m: EntityManager, id: string, recordType: string): Promise<SafetyPpe> {
    const row = await m
      .getRepository(SafetyPpe)
      .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!row) throw new NotFoundException(`PPE record ${id} not found`);
    if (row.recordType !== recordType) {
      throw new BadRequestException(
        recordType === 'stock' ? 'Not a stock item' : 'Not an issued item',
      );
    }
    return row;
  }

  async addItem(body: {
    itemName: string;
    category: string;
    size?: string;
    reorderLevel: number;
    openingStock?: number;
    supplier?: string;
    leadTimeDays?: number;
    replaceEveryDays?: number;
    unitCost?: number;
  }): Promise<SafetyPpe> {
    const companyId = companyOr(undefined, 'company-1');
    const name = body.itemName.trim();
    const dup = await this.repo.findOne({
      where: {
        companyId,
        recordType: 'stock',
        itemName: name,
        size: body.size?.trim() || undefined,
      } as any,
    });
    if (dup)
      throw new BadRequestException(
        `${name}${body.size ? ` (${body.size})` : ''} is already in the store as ${dup.itemCode}`,
      );
    const itemCode = await nextDocumentNumber(this.repo, 'itemCode', {
      format: (n) => `PPE-${String(n).padStart(4, '0')}`,
    });
    const opening = body.openingStock ?? 0;
    return this.repo.save(
      this.repo.create({
        companyId,
        recordType: 'stock',
        itemCode,
        itemName: name,
        category: body.category,
        size: body.size?.trim() || null,
        supplier: body.supplier?.trim() || null,
        reorderLevel: body.reorderLevel,
        inStock: opening,
        quantity: opening,
        status: stockStatus(opening, body.reorderLevel),
        meta: {
          leadTimeDays: body.leadTimeDays ?? null,
          replaceEveryDays: body.replaceEveryDays ?? null,
          unitCost: body.unitCost ?? null,
          movements: opening
            ? [{ at: new Date().toISOString(), by: actor(), kind: 'opening', quantity: opening }]
            : [],
        },
      } as Partial<SafetyPpe>),
    );
  }

  async updateItem(
    id: string,
    body: Partial<{
      itemName: string;
      category: string;
      size: string;
      reorderLevel: number;
      supplier: string;
      leadTimeDays: number;
      replaceEveryDays: number;
      unitCost: number;
    }>,
  ): Promise<SafetyPpe> {
    const item = await this.findOne(id);
    if (item.recordType !== 'stock') throw new BadRequestException('Not a stock item');
    const { leadTimeDays, replaceEveryDays, unitCost, ...cols } = body;
    Object.assign(item, cols);
    item.meta = {
      ...(item.meta ?? {}),
      ...(leadTimeDays !== undefined ? { leadTimeDays } : {}),
      ...(replaceEveryDays !== undefined ? { replaceEveryDays } : {}),
      ...(unitCost !== undefined ? { unitCost } : {}),
    };
    item.status = stockStatus(item.inStock ?? 0, item.reorderLevel ?? 0);
    return this.repo.save(item);
  }

  /** Goods received into the PPE store. */
  async receive(
    id: string,
    body: { quantity: number; reference?: string; supplier?: string },
  ): Promise<SafetyPpe> {
    if (!(body.quantity > 0)) throw new BadRequestException('Receive at least one');
    return this.repo.manager.transaction(async (m) => {
      const item = await this.locked(m, id, 'stock');
      item.inStock = (item.inStock ?? 0) + body.quantity;
      item.quantity = (item.quantity ?? 0) + body.quantity;
      if (body.supplier?.trim()) item.supplier = body.supplier.trim();
      item.status = stockStatus(item.inStock, item.reorderLevel ?? 0);
      item.meta = {
        ...(item.meta ?? {}),
        lastReceivedAt: today(),
        movements: [
          ...((item.meta ?? {}).movements ?? []),
          {
            at: new Date().toISOString(),
            by: actor(),
            kind: 'received',
            quantity: body.quantity,
            reference: body.reference?.trim() || null,
          },
        ],
      };
      return m.getRepository(SafetyPpe).save(item);
    });
  }

  /** Hand PPE to an employee: stock goes down, an issue record is created. */
  async issue(
    body: {
      stockId: string;
      employeeId?: string;
      employeeName: string;
      department?: string;
      quantity?: number;
      replaceBy?: string;
      remarks?: string;
    },
    manager?: EntityManager,
    replaces?: string,
  ): Promise<SafetyPpe> {
    const run = async (m: EntityManager) => {
      const repo = m.getRepository(SafetyPpe);
      const item = await this.locked(m, body.stockId, 'stock');
      const qty = body.quantity ?? 1;
      if ((item.inStock ?? 0) < qty) {
        throw new BadRequestException(`Only ${item.inStock ?? 0} ${item.itemName} in stock`);
      }
      if (!body.employeeName?.trim()) throw new BadRequestException('Name the employee');
      const issuedDate = today();
      const every = Number((item.meta ?? {}).replaceEveryDays) || 0;
      const replaceBy = body.replaceBy ?? (every ? addDays(issuedDate, every) : null);
      if (replaceBy && replaceBy < issuedDate)
        throw new BadRequestException('The replace-by date cannot be before today');
      item.inStock = (item.inStock ?? 0) - qty;
      item.status = stockStatus(item.inStock, item.reorderLevel ?? 0);
      const year = new Date().getFullYear();
      const code = await nextDocumentNumber(m.getRepository(SafetyPpe), 'itemCode', {
        format: (n) => `ISS-${year}-${String(n).padStart(4, '0')}`,
      });
      item.meta = {
        ...(item.meta ?? {}),
        movements: [
          ...((item.meta ?? {}).movements ?? []),
          {
            at: new Date().toISOString(),
            by: actor(),
            kind: 'issued',
            quantity: -qty,
            reference: code,
          },
        ],
      };
      await repo.save(item);
      return repo.save(
        repo.create({
          companyId: item.companyId,
          recordType: 'issue',
          itemCode: code,
          itemName: item.itemName,
          category: item.category,
          size: item.size,
          quantity: qty,
          employeeId: body.employeeId?.trim() || null,
          employeeName: body.employeeName.trim(),
          department: body.department?.trim() || null,
          issuedDate,
          nextReplacement: replaceBy,
          expiryDate: replaceBy,
          condition: 'New',
          status: 'issued',
          remarks: body.remarks?.trim() || null,
          meta: {
            stockId: item.id,
            stockCode: item.itemCode,
            issuedBy: actor(),
            replaces: replaces ?? null,
          },
        } as Partial<SafetyPpe>),
      );
    };
    return manager ? run(manager) : this.repo.manager.transaction(run);
  }

  private async closeIssue(
    m: EntityManager,
    id: string,
    status: 'returned' | 'lost' | 'replaced',
    condition: string | null,
    note?: string,
  ): Promise<SafetyPpe> {
    const repo = m.getRepository(SafetyPpe);
    const issue = await this.locked(m, id, 'issue');
    if (issue.status !== 'issued')
      throw new BadRequestException(`This PPE is already ${issue.status}`);
    const restock = status !== 'lost' && !!condition && REUSABLE.includes(condition);
    const stockId = (issue.meta ?? {}).stockId;
    if (restock && stockId) {
      const item = await this.locked(m, stockId, 'stock');
      item.inStock = (item.inStock ?? 0) + (issue.quantity ?? 1);
      item.status = stockStatus(item.inStock, item.reorderLevel ?? 0);
      item.meta = {
        ...(item.meta ?? {}),
        movements: [
          ...((item.meta ?? {}).movements ?? []),
          {
            at: new Date().toISOString(),
            by: actor(),
            kind: 'returned',
            quantity: issue.quantity ?? 1,
            reference: issue.itemCode,
          },
        ],
      };
      await repo.save(item);
    }
    issue.status = status;
    if (condition) issue.condition = condition;
    issue.meta = {
      ...(issue.meta ?? {}),
      closedAt: new Date().toISOString(),
      closedBy: actor(),
      returnedToStock: restock,
      writtenOff: !restock,
      closeNote: note?.trim() || null,
    };
    return repo.save(issue);
  }

  /** The employee hands the PPE back; reusable items go back into stock. */
  async returnIssue(id: string, condition: string, note?: string): Promise<SafetyPpe> {
    return this.repo.manager.transaction((m) =>
      this.closeIssue(m, id, 'returned', condition, note),
    );
  }

  /** Lost PPE is written off; it does not come back into stock. */
  async reportLost(id: string, note: string): Promise<SafetyPpe> {
    if (!note?.trim()) throw new BadRequestException('Say how it was lost');
    return this.repo.manager.transaction((m) => this.closeIssue(m, id, 'lost', null, note));
  }

  /** Swap worn or damaged PPE for a new one from stock, in one step. */
  async replace(
    id: string,
    condition: string,
    reason: string,
  ): Promise<{ returned: SafetyPpe; issued: SafetyPpe }> {
    if (!reason?.trim()) throw new BadRequestException('Give the reason for replacement');
    return this.repo.manager.transaction(async (m) => {
      const old = await this.closeIssue(m, id, 'replaced', condition, reason);
      const stockId = (old.meta ?? {}).stockId;
      if (!stockId)
        throw new BadRequestException(
          'The original stock item is not known; issue a new one instead',
        );
      const issued = await this.issue(
        {
          stockId,
          employeeId: old.employeeId ?? undefined,
          employeeName: old.employeeName,
          department: old.department ?? undefined,
          quantity: old.quantity ?? 1,
          remarks: `Replaces ${old.itemCode}: ${reason.trim()}`,
        },
        m,
        old.itemCode,
      );
      return { returned: old, issued };
    });
  }

  /** Record the condition seen on a PPE check. */
  async recordCondition(id: string, condition: string, note?: string): Promise<SafetyPpe> {
    // Same row lock as closeIssue, so a concurrent return / loss / replacement
    // cannot be overwritten by this check's stale 'issued' status.
    return this.repo.manager.transaction(async (m) => {
      const issue = await this.locked(m, id, 'issue');
      if (issue.status !== 'issued')
        throw new BadRequestException(`This PPE is already ${issue.status}`);
      issue.condition = condition;
      issue.meta = {
        ...(issue.meta ?? {}),
        checks: [
          ...((issue.meta ?? {}).checks ?? []),
          { at: new Date().toISOString(), by: actor(), condition, note: note?.trim() || null },
        ],
      };
      return m.getRepository(SafetyPpe).save(issue);
    });
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.recordType === 'issue')
      throw new BadRequestException(
        'Issued PPE is kept for the record; return it or report it lost',
      );
    if (entity.recordType === 'stock') {
      const issued = await this.repo.count({
        where: {
          recordType: 'issue',
          status: 'issued',
          companyId: entity.companyId,
          itemName: entity.itemName,
        },
      });
      if (issued)
        throw new BadRequestException(`${issued} ${entity.itemName} are still with employees`);
      if ((entity.inStock ?? 0) > 0)
        throw new BadRequestException('Only an item with no stock on hand can be removed');
    }
    await this.repo.remove(entity);
  }
}
