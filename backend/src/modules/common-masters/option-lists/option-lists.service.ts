import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { UnitOfMeasure } from '../../core/entities/uom.entity';
import { Department, DepartmentStatus } from '../../hr/entities/department.entity';
import { LeaveType, LeaveTypeStatus } from '../../hr/entities/leave-type.entity';
import { PaymentTerms, PaymentTermsStatus } from '../../sales/entities/payment-terms.entity';
import { OptionList, OptionListSource, OptionListValue } from './option-list.entity';
import { OptionListSeederService } from './option-list-seeder.service';
import { UpdateOptionListDto } from './update-option-list.dto';

export type OptionListView = Pick<
  OptionList,
  'key' | 'name' | 'module' | 'locked' | 'source' | 'defaultValue' | 'values'
>;

const offered = (value: string, label: string): OptionListValue => ({
  value,
  label,
  isActive: true,
});

@Injectable()
export class OptionListsService {
  constructor(
    @InjectRepository(OptionList) private readonly lists: Repository<OptionList>,
    @InjectRepository(Department) private readonly departments: Repository<Department>,
    @InjectRepository(UnitOfMeasure) private readonly units: Repository<UnitOfMeasure>,
    @InjectRepository(PaymentTerms) private readonly paymentTerms: Repository<PaymentTerms>,
    @InjectRepository(LeaveType) private readonly leaveTypes: Repository<LeaveType>,
    private readonly prisma: PrismaService,
    private readonly seeder: OptionListSeederService,
  ) {}

  /** Companies whose lists this process has filled up, or is filling up. */
  private readonly filled = new Map<string, Promise<void>>();

  /**
   * Adds the standard lists the company misses, once per process: a deployment
   * may leave the boot seeders off (SEED_ON_BOOT=false), and a new version can
   * bring new lists.
   */
  private fill(): Promise<void> {
    const companyId = TenantContext.companyId();
    if (!companyId) return Promise.resolve();
    let filling = this.filled.get(companyId);
    if (!filling) {
      filling = this.seeder.seedCompany().catch((error) => {
        this.filled.delete(companyId);
        // Another instance added them first; the read below finds them.
        if (error?.code !== '23505') throw error;
      });
      this.filled.set(companyId, filling);
    }
    return filling;
  }

  /** Every list of the company with its values, hidden ones included (so old records keep their label). */
  async findAll(): Promise<OptionListView[]> {
    await this.fill();
    const rows = await this.lists.find({
      order: { module: 'ASC', name: 'ASC', createdAt: 'ASC' },
    });
    // An administrator who has not picked a company sees every company's rows.
    const lists = new Map(rows.map((list) => [list.key, list] as const).reverse());
    return Promise.all([...lists.values()].reverse().map((list) => this.view(list)));
  }

  async update(key: string, dto: UpdateOptionListDto): Promise<OptionListView> {
    const [list, other] = await this.lists.find({ where: { key }, take: 2 });
    if (other) {
      throw new BadRequestException('Choose the company whose list you want to change first');
    }
    if (!list) {
      throw new NotFoundException(`There is no dropdown list "${key}"`);
    }
    if (dto.values) {
      list.values = this.checked(list, dto.values);
    }
    if (dto.defaultValue !== undefined) {
      list.defaultValue = dto.defaultValue || null;
    }
    const values = list.source ? await this.masterValues(list.source) : list.values;
    if (list.defaultValue && !values.some((v) => v.isActive && v.value === list.defaultValue)) {
      if (dto.defaultValue) {
        throw new BadRequestException('The default must be one of the values that are offered');
      }
      list.defaultValue = null;
    }
    if (list.source === 'payment_terms' && dto.defaultValue !== undefined) {
      await this.setDefaultTerms(list.defaultValue);
    }
    return this.view(await this.lists.save(list));
  }

  private checked(list: OptionList, values: OptionListValue[]): OptionListValue[] {
    if (list.source) {
      throw new BadRequestException(`The values of "${list.name}" are kept in their own master`);
    }
    const codes = new Set(values.map((v) => v.value));
    if (codes.size !== values.length) {
      throw new BadRequestException('A value is in the list twice');
    }
    if (!values.some((v) => v.isActive)) {
      throw new BadRequestException('Keep at least one value in the list');
    }
    if (
      list.locked &&
      (codes.size !== list.values.length || list.values.some((v) => !codes.has(v.value)))
    ) {
      throw new BadRequestException(
        `The program relies on the codes of "${list.name}": rename or hide a value instead`,
      );
    }
    return values.map(({ value, label, isActive }) => ({ value, label, isActive }));
  }

  private async view(list: OptionList): Promise<OptionListView> {
    const { key, name, module, locked, source, defaultValue } = list;
    const values = source ? await this.masterValues(source) : list.values;
    return {
      key,
      name,
      module,
      locked,
      source,
      defaultValue: (source === 'payment_terms' && (await this.defaultTerms())) || defaultValue,
      values,
    };
  }

  private async defaultTerms(): Promise<string | null> {
    const terms = await this.paymentTerms.findOne({
      where: { isDefault: true, status: PaymentTermsStatus.ACTIVE },
    });
    return terms?.name ?? null;
  }

  /** The terms master marks its own default, which quotations and orders use too. */
  private async setDefaultTerms(name: string | null): Promise<void> {
    const marked = await this.paymentTerms.find({ where: { isDefault: true } });
    await this.paymentTerms.save(marked.map((t) => ({ ...t, isDefault: false })));
    const terms = name && (await this.paymentTerms.findOne({ where: { name } }));
    if (terms) await this.paymentTerms.save({ ...terms, isDefault: true });
  }

  private async masterValues(source: OptionListSource): Promise<OptionListValue[]> {
    switch (source) {
      case 'departments': {
        const rows = await this.departments.find({
          where: { status: DepartmentStatus.ACTIVE },
          order: { name: 'ASC' },
        });
        // Two departments may share a name; records store the name.
        return [...new Set(rows.map((d) => d.name))].map((name) => offered(name, name));
      }
      case 'units': {
        // Standard units, with the units of Common Masters > Unit of Measure on top:
        // a unit renamed or switched off there wins.
        const [standard, own] = await Promise.all([
          this.units.find({ where: { isActive: true } }),
          this.prisma.uom.findMany(),
        ]);
        const names = new Map(standard.map((u) => [u.uomCode, u.uomName]));
        for (const { code, name, isActive } of own) {
          if (isActive) names.set(code, name);
          else names.delete(code);
        }
        return [...names]
          .sort(([, a], [, b]) => a.localeCompare(b))
          .map(([code, name]) => offered(code, `${name} (${code})`));
      }
      case 'payment_terms': {
        const rows = await this.paymentTerms.find({
          where: { status: PaymentTermsStatus.ACTIVE },
          order: { sortOrder: 'ASC', name: 'ASC' },
        });
        return rows.map((t) => offered(t.name, t.name));
      }
      case 'leave_types': {
        const rows = await this.leaveTypes.find({
          where: { status: LeaveTypeStatus.ACTIVE },
          order: { name: 'ASC' },
        });
        return rows.map((t) => offered(t.name, t.name));
      }
    }
  }
}
