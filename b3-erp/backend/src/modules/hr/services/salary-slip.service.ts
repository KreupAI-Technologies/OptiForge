import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { SalarySlip, SalarySlipStatus } from '../entities/salary-slip.entity';
import { Payroll, PayrollStatus } from '../entities/payroll.entity';
import { releaseReservations } from './payroll-deductions.sql';
import { whereColumnsEqual } from '../../../common/query/safe-columns';

/** Query keys the list may filter on (never interpolate arbitrary keys into SQL). */
const FILTERABLE = new Set([
  'payrollId',
  'employeeId',
  'employeeCode',
  'month',
  'year',
  'status',
  'department',
]);

@Injectable()
export class SalarySlipService {
  constructor(
    @InjectRepository(SalarySlip)
    private readonly repository: Repository<SalarySlip>,
  ) {}

  /**
   * A slip can be changed only while its run is processed and not yet
   * verified; from verification on, the run's approval, ledger posting and
   * payment rely on the slips as they are.
   */
  private async assertEditable(
    payrollId: string | null | undefined,
    slipStatus?: string,
    manager: EntityManager = this.repository.manager,
    lock = false,
  ): Promise<void> {
    if (slipStatus === SalarySlipStatus.PAID || slipStatus === SalarySlipStatus.CANCELLED) {
      throw new BadRequestException(
        `A ${String(slipStatus).toLowerCase()} salary slip cannot be changed`,
      );
    }
    if (!payrollId) return;
    const payroll = await manager.findOne(Payroll, {
      where: { id: payrollId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!payroll) throw new BadRequestException('Payroll not found');
    if (payroll.status !== PayrollStatus.PROCESSED) {
      throw new BadRequestException(
        `The slips of a ${payroll.status.toLowerCase()} payroll cannot be changed; send the run back to draft to recompute them`,
      );
    }
  }

  async create(createDto: any): Promise<any> {
    await this.assertEditable(createDto?.payrollId);
    const entity = this.repository.create(createDto);
    return await this.repository.save(entity);
  }

  async findAll(filters?: any): Promise<any[]> {
    const query = this.repository.createQueryBuilder('entity');

    whereColumnsEqual(
      query,
      Object.fromEntries(Object.entries(filters ?? {}).filter(([key]) => FILTERABLE.has(key))),
    );

    query
      .orderBy('entity.year', 'DESC')
      .addOrderBy('entity.month', 'DESC')
      .addOrderBy('entity.employeeName', 'ASC');
    return await query.getMany();
  }

  async findOne(id: string): Promise<any> {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`SalarySlip with ID ${id} not found`);
    }
    return entity;
  }

  async update(id: string, updateDto: any): Promise<any> {
    const entity = await this.findOne(id);
    await this.assertEditable(entity.payrollId, entity.status);
    if (updateDto?.payrollId !== undefined && updateDto.payrollId !== entity.payrollId) {
      throw new BadRequestException('A salary slip cannot move to another payroll');
    }
    if ([SalarySlipStatus.PAID, SalarySlipStatus.CANCELLED].includes(updateDto?.status)) {
      throw new BadRequestException('Slips are paid or cancelled with their payroll run');
    }
    const { isPaid, paidAt, paymentReferenceNumber, ...rest } = updateDto ?? {};
    Object.assign(entity, rest);
    return await this.repository.save(entity);
  }

  /**
   * Delete a slip of a processed run. The loan EMIs, advance instalments and
   * bonuses it reserved are released in the same transaction, under the run's
   * row lock (which processing, send-back and cancel also take), so the next
   * run picks them up instead of skipping them as reserved by a deleted slip.
   */
  async remove(id: string): Promise<void> {
    const found = await this.findOne(id);
    await this.repository.manager.transaction(async (manager) => {
      if (found.payrollId) await this.assertEditable(found.payrollId, undefined, manager, true);
      const entity = await manager.findOne(SalarySlip, { where: { id } });
      if (!entity) throw new NotFoundException(`SalarySlip with ID ${id} not found`);
      await this.assertEditable(entity.payrollId, entity.status, manager);
      await releaseReservations(manager, [entity.id]);
      await manager.remove(SalarySlip, entity);
    });
  }
}
