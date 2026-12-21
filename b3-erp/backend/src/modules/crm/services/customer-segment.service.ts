import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { CustomerSegment } from '../entities/customer-segment.entity';
import { CrmCustomer } from '../entities/crm-customer.entity';
import {
  CreateCustomerSegmentDto,
  SegmentRuleDto,
  UpdateCustomerSegmentDto,
} from '../dto/customer-segment.dto';
import {
  CustomerOrderTotals,
  evaluateSegment,
  orderTotals,
  SegmentStats,
} from '../engines/segment-criteria';

export type SegmentView = Omit<
  CustomerSegment,
  'customerCount' | 'totalRevenue' | 'avgLifetimeValue' | 'growthRate'
> &
  Omit<SegmentStats, 'memberIds'>;

/**
 * Customer segments. Membership, counts and revenue are measured on every read
 * from CRM customers and their sales orders; the stored count columns are not used.
 */
@Injectable()
export class CustomerSegmentService {
  constructor(
    @InjectRepository(CustomerSegment)
    private readonly repo: Repository<CustomerSegment>,
    @InjectRepository(CrmCustomer)
    private readonly customers: Repository<CrmCustomer>,
    private readonly prisma: PrismaService,
  ) {}

  private async population(
    now: Date,
  ): Promise<{ customers: CrmCustomer[]; orders: Map<string, CustomerOrderTotals> }> {
    const [customers, orders] = await Promise.all([
      this.customers.find(),
      this.prisma.salesOrder.findMany({
        select: { customerId: true, totalAmount: true, orderDate: true, status: true },
      }),
    ]);
    return { customers, orders: orderTotals(orders, now) };
  }

  private view(row: CustomerSegment, stats: SegmentStats): SegmentView {
    const { memberIds: _members, ...rest } = stats;
    const {
      customerCount: _c,
      totalRevenue: _t,
      avgLifetimeValue: _a,
      growthRate: _g,
      ...segment
    } = row;
    return { ...segment, ...rest };
  }

  async findAll(): Promise<SegmentView[]> {
    const rows = await this.repo.find({ order: { createdAt: 'DESC' } });
    if (rows.length === 0) return [];
    const now = new Date();
    const { customers, orders } = await this.population(now);
    return rows.map((row) => this.view(row, evaluateSegment(row.criteria, customers, orders, now)));
  }

  private async row(id: string): Promise<CustomerSegment> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Customer segment ${id} not found`);
    return row;
  }

  async findOne(id: string): Promise<SegmentView> {
    const row = await this.row(id);
    const now = new Date();
    const { customers, orders } = await this.population(now);
    return this.view(row, evaluateSegment(row.criteria, customers, orders, now));
  }

  /** The customers currently matching the segment, with their order totals. */
  async members(id: string) {
    const row = await this.row(id);
    const now = new Date();
    const { customers, orders } = await this.population(now);
    const stats = evaluateSegment(row.criteria, customers, orders, now);
    const ids = new Set(stats.memberIds);
    return {
      unmeasurable: stats.unmeasurable,
      customers: customers
        .filter((c) => ids.has(c.id))
        .map((c) => ({
          id: c.id,
          customerName: c.customerName,
          contactPerson: c.contactPerson ?? null,
          email: c.email ?? null,
          phone: c.phone ?? null,
          location: [c.location, c.region].filter(Boolean).join(', ') || null,
          industry: c.industry ?? null,
          status: c.accountStatus ?? c.status ?? null,
          totalSpent: orders.get(c.id)?.totalSpent ?? 0,
          lastOrderDate: orders.get(c.id)?.lastOrderDate ?? null,
        }))
        .sort(
          (a, b) => b.totalSpent - a.totalSpent || a.customerName.localeCompare(b.customerName),
        ),
    };
  }

  /** Counts for unsaved criteria (segment editor preview). */
  async preview(criteria: SegmentRuleDto[]): Promise<Omit<SegmentStats, 'memberIds'>> {
    const now = new Date();
    const { customers, orders } = await this.population(now);
    const { memberIds: _m, ...stats } = evaluateSegment(criteria, customers, orders, now);
    return stats;
  }

  async create(data: CreateCustomerSegmentDto): Promise<SegmentView> {
    const saved = await this.repo.save(
      this.repo.create({ ...data, criteria: data.criteria ?? [] }),
    );
    return this.findOne(saved.id);
  }

  async update(id: string, data: UpdateCustomerSegmentDto): Promise<SegmentView> {
    const row = await this.row(id);
    Object.assign(row, data);
    await this.repo.save(row);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const row = await this.row(id);
    await this.repo.remove(row);
  }
}
