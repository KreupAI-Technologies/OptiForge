import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AssetAllocation } from '../entities/asset-allocation.entity';
import { AssetItem } from '../entities/asset-item.entity';
import { AssetReturn } from '../entities/asset-return.entity';
import { AllocateAssetDto, ReturnAssetDto } from './asset-custody.dto';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const norm = (s?: string | null) =>
  String(s ?? '')
    .trim()
    .toLowerCase();

/**
 * Who holds an asset: available -> allocated to one employee (an open
 * allocation record) -> returned with an inspected condition (a return
 * record; a damaged asset goes to maintenance with its charges) ->
 * available again. Maintenance -> repaired -> available; available or
 * maintenance -> retired with a reason. Each change is a conditional update
 * on the item's status, so two people can't allocate the same laptop.
 */
@Injectable()
export class AssetCustodyService {
  constructor(
    @InjectRepository(AssetItem) private readonly items: Repository<AssetItem>,
    @InjectRepository(AssetAllocation) private readonly allocations: Repository<AssetAllocation>,
    private readonly dataSource: DataSource,
  ) {}

  private async item(id: string): Promise<AssetItem> {
    const it = await this.items.findOne({ where: { id } });
    if (!it) throw new NotFoundException('Asset not found');
    return it;
  }

  private label(it: AssetItem) {
    return [it.brand, it.model].filter(Boolean).join(' ') || it.item || it.assetTag || 'Asset';
  }

  /** Moves the item only if it is still in one of `from`. */
  private async move(m: EntityManager, it: AssetItem, from: string[], patch: Partial<AssetItem>) {
    const res = await m
      .createQueryBuilder()
      .update(AssetItem)
      .set(patch)
      .where('id = :id', { id: it.id })
      .andWhere('LOWER(status) IN (:...from)', { from })
      .execute();
    if (!res.affected)
      throw new ConflictException(`${this.label(it)} changed in the meantime; reload it`);
  }

  async history(id: string) {
    const it = await this.item(id);
    if (!it.assetTag) return [];
    return this.allocations.find({
      where: { assetTag: it.assetTag },
      order: { createdAt: 'DESC' },
    });
  }

  /** Pass `manager` to allocate inside the caller's transaction (it commits or rolls back with it). */
  async allocate(id: string, dto: AllocateAssetDto, manager?: EntityManager): Promise<AssetItem> {
    const it = manager
      ? await manager.getRepository(AssetItem).findOne({ where: { id } })
      : await this.item(id);
    if (!it) throw new NotFoundException('Asset not found');
    if (norm(it.status) !== 'available')
      throw new BadRequestException(
        `${this.label(it)} is ${it.status}; only an available asset can be allocated`,
      );
    if (norm(it.condition) === 'damaged')
      throw new BadRequestException(`${this.label(it)} is damaged; send it for repair first`);
    if (!it.assetTag) throw new BadRequestException('Give the asset a tag before allocating it');
    if (dto.expectedReturnDate && dto.expectedReturnDate < today())
      throw new BadRequestException('The expected return date is in the past');
    const run = async (m: EntityManager) => {
      await this.move(m, it, ['available'], {
        status: 'allocated',
        assignedTo: dto.employeeName.trim(),
        employeeCode: dto.employeeCode ?? (null as any),
        department: dto.department ?? it.department,
        location: dto.location ?? it.location,
      });
      const repo = m.getRepository(AssetAllocation);
      const allocationId = await nextDocumentNumber(repo, 'allocationId', {
        prefix: `ALLOC-${new Date().getFullYear()}-`,
        width: 5,
      });
      await repo.save(
        repo.create({
          companyId: it.companyId,
          allocationId,
          assetTag: it.assetTag,
          assetName: this.label(it),
          category: it.category || it.assetClass,
          employeeName: dto.employeeName.trim(),
          employeeCode: dto.employeeCode,
          department: dto.department,
          designation: dto.designation,
          location: dto.location ?? it.location,
          allocationDate: today(),
          expectedReturnDate: dto.expectedReturnDate,
          status: 'active',
          condition: it.condition || 'good',
          allocatedBy: actor(),
          remarks: dto.remarks,
        }),
      );
    };
    if (manager) {
      await run(manager);
      return (await manager.getRepository(AssetItem).findOne({ where: { id } }))!;
    }
    await this.dataSource.transaction(run);
    return this.item(id);
  }

  async return(id: string, dto: ReturnAssetDto): Promise<{ item: AssetItem; returnId: string }> {
    const it = await this.item(id);
    if (norm(it.status) !== 'allocated')
      throw new BadRequestException(`${this.label(it)} is not allocated`);
    if (dto.condition === 'damaged' && !dto.remarks?.trim())
      throw new BadRequestException('Describe the damage');
    let returnId = '';
    await this.dataSource.transaction(async (m) => {
      const open = await m.getRepository(AssetAllocation).findOne({
        where: { assetTag: it.assetTag, status: 'active' },
        order: { createdAt: 'DESC' },
      });
      await this.move(m, it, ['allocated'], {
        status: dto.condition === 'damaged' ? 'maintenance' : 'available',
        condition: dto.condition,
        assignedTo: null as any,
        employeeCode: null as any,
      });
      if (open) {
        await m.getRepository(AssetAllocation).update(
          { id: open.id },
          {
            status: 'returned',
            actualReturnDate: today(),
            condition: dto.condition,
            remarks: dto.remarks ?? open.remarks,
          },
        );
      }
      const repo = m.getRepository(AssetReturn);
      returnId = await nextDocumentNumber(repo, 'returnId', {
        prefix: `RET-${new Date().getFullYear()}-`,
        width: 5,
      });
      await repo.save(
        repo.create({
          companyId: it.companyId,
          returnId,
          assetTag: it.assetTag,
          assetType: this.label(it),
          assetCategory: it.category || it.assetClass,
          returnedBy: open?.employeeName ?? it.assignedTo,
          employeeCode: open?.employeeCode ?? it.employeeCode,
          department: open?.department ?? it.department,
          assignedDate: open?.allocationDate,
          returnDate: today(),
          returnReason: dto.returnReason,
          condition: dto.condition,
          status: dto.condition === 'damaged' ? 'damaged' : 'inspected',
          inspectedBy: actor(),
          inspectionDate: today(),
          inspectionNotes: dto.remarks,
          damageCharges: dto.damageCharges ?? 0,
          accessories: dto.accessories,
        }),
      );
    });
    return { item: await this.item(id), returnId };
  }

  async sendToRepair(id: string, remarks?: string): Promise<AssetItem> {
    const it = await this.item(id);
    if (norm(it.status) !== 'available')
      throw new BadRequestException(
        `${this.label(it)} is ${it.status}; return it before sending it for repair`,
      );
    if (!remarks?.trim()) throw new BadRequestException('Say what needs repairing');
    await this.dataSource.transaction((m) =>
      this.move(m, it, ['available'], { status: 'maintenance', condition: 'damaged' }),
    );
    return this.item(id);
  }

  async repaired(id: string): Promise<AssetItem> {
    const it = await this.item(id);
    if (norm(it.status) !== 'maintenance')
      throw new BadRequestException(`${this.label(it)} is not in maintenance`);
    await this.dataSource.transaction((m) =>
      this.move(m, it, ['maintenance'], { status: 'available', condition: 'good' }),
    );
    return this.item(id);
  }

  async retire(id: string, reason: string): Promise<AssetItem> {
    if (!reason?.trim()) throw new BadRequestException('Say why the asset is retired');
    const it = await this.item(id);
    if (!['available', 'maintenance'].includes(norm(it.status))) {
      throw new BadRequestException(
        `${this.label(it)} is ${it.status}; return it before retiring it`,
      );
    }
    await this.dataSource.transaction((m) =>
      this.move(m, it, ['available', 'maintenance'], { status: 'retired' }),
    );
    return this.item(id);
  }
}
