import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePaymentTermsDto, UpdatePaymentTermsDto } from '../dto/payment-terms.dto';
import { PaymentTerms, PaymentTermsStatus } from '../entities/payment-terms.entity';

export type PaymentTermsRow = PaymentTerms & { usageCount: number };

/**
 * The company's payment terms (Net 30, 50% advance, ...): what quotations and
 * orders offer, which one is the default, and how many orders use each.
 */
@Injectable()
export class PaymentTermsService {
  constructor(
    @InjectRepository(PaymentTerms)
    private readonly repo: Repository<PaymentTerms>,
    private readonly prisma: PrismaService,
  ) {}

  async findAll(): Promise<PaymentTermsRow[]> {
    const rows = await this.repo.find({ order: { sortOrder: 'ASC', name: 'ASC' } });
    const usage = await this.usage();
    return rows.map((r) => ({
      ...r,
      usageCount:
        (usage.get(r.code.toLowerCase()) ?? 0) +
        (r.name.toLowerCase() !== r.code.toLowerCase()
          ? (usage.get(r.name.toLowerCase()) ?? 0)
          : 0),
    }));
  }

  async findOne(id: string): Promise<PaymentTerms> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Payment terms ${id} not found`);
    return row;
  }

  async create(dto: CreatePaymentTermsDto): Promise<PaymentTerms> {
    const code = dto.code.trim().toUpperCase();
    if (await this.repo.findOne({ where: { code } })) {
      throw new BadRequestException(`Payment terms ${code} already exist`);
    }
    this.checkSplit(dto.advancePercent);
    const last = await this.repo.find({ order: { sortOrder: 'DESC' }, take: 1 });
    return this.repo.save(
      this.repo.create({
        ...dto,
        code,
        name: dto.name.trim(),
        balancePercent: 100 - (Number(dto.advancePercent) || 0),
        sortOrder: (last[0]?.sortOrder ?? 0) + 1,
        isSystem: false,
        isDefault: false,
      }),
    );
  }

  async update(id: string, dto: UpdatePaymentTermsDto): Promise<PaymentTerms> {
    const row = await this.findOne(id);
    this.checkSplit(dto.advancePercent);
    if (dto.status === PaymentTermsStatus.INACTIVE && row.isDefault) {
      throw new BadRequestException(
        `${row.name} is the default; make other terms the default first`,
      );
    }
    Object.assign(row, dto);
    if (dto.advancePercent !== undefined) row.balancePercent = 100 - Number(dto.advancePercent);
    return this.repo.save(row);
  }

  /** Makes these terms the company default; the previous default stops being one. */
  async setDefault(id: string): Promise<PaymentTerms> {
    const row = await this.findOne(id);
    if (row.status !== PaymentTermsStatus.ACTIVE) {
      throw new BadRequestException(`Activate ${row.name} before making it the default`);
    }
    await this.repo.manager.transaction(async (em) => {
      const r = em.getRepository(PaymentTerms);
      for (const other of await r.find({ where: { isDefault: true } })) {
        if (other.id !== id) await r.save({ ...other, isDefault: false });
      }
      await r.save({ ...row, isDefault: true });
    });
    return this.findOne(id);
  }

  /** Deletes terms no order uses; system terms and used terms can only be deactivated. */
  async remove(id: string): Promise<{ deleted: boolean }> {
    const row = await this.findOne(id);
    if (row.isSystem)
      throw new BadRequestException(`${row.name} is a standard term; deactivate it instead`);
    if (row.isDefault)
      throw new BadRequestException(
        `${row.name} is the default; make other terms the default first`,
      );
    const usage = await this.usage();
    if ((usage.get(row.code.toLowerCase()) ?? 0) + (usage.get(row.name.toLowerCase()) ?? 0) > 0) {
      throw new BadRequestException(`Orders use ${row.name}; deactivate it instead`);
    }
    await this.repo.remove(row);
    return { deleted: true };
  }

  private checkSplit(advance?: number) {
    if (advance !== undefined && (advance < 0 || advance > 100)) {
      throw new BadRequestException('Advance must be between 0 and 100%');
    }
  }

  /** Orders per payment-terms text (code or name), lower-cased. */
  private async usage(): Promise<Map<string, number>> {
    const orders: Array<{ paymentTerms: string | null }> = await (
      this.prisma.salesOrder as any
    ).findMany({
      select: { paymentTerms: true },
    });
    const map = new Map<string, number>();
    for (const o of orders) {
      if (!o.paymentTerms) continue;
      const k = o.paymentTerms.toLowerCase();
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return map;
  }
}
