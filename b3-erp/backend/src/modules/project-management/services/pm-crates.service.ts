import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';

/** Rule 6.8: actual weight may deviate at most 5% from the design weight. */
const TOLERANCE = 0.05;
const deviates = (design?: number | null, actual?: number | null) =>
  !!design &&
  actual != null &&
  Math.abs(Number(actual) - Number(design)) / Number(design) > TOLERANCE;
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PmCrateEntity } from '../entities/pm-crate.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

@Injectable()
export class PmCratesService {
  constructor(
    @InjectRepository(PmCrateEntity)
    private readonly repo: Repository<PmCrateEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
    projectId?: string,
  ): Promise<PmCrateEntity[]> {
    const where: any = { companyId };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<PmCrateEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Crate ${id} not found`);
    return row;
  }

  async create(data: Partial<PmCrateEntity>): Promise<PmCrateEntity> {
    const number =
      data.number ||
      (await nextDocumentNumber(this.repo, 'number', {
        prefix: `CR-${new Date().getFullYear()}-`,
        width: 4,
      }));
    const row = this.repo.create({
      companyId: companyOr(undefined, 'default'),
      items: 0,
      ...data,
      number,
      status: 'Open',
    });
    return this.repo.save(row);
  }

  /** Contents / weighing. A sealed crate cannot change; a weight off by >5% flags Mismatch. */
  async update(id: string, data: Partial<PmCrateEntity>): Promise<PmCrateEntity> {
    const row = await this.findOne(id);
    if (row.status === 'Sealed') throw new ConflictException(`Crate ${row.number} is sealed.`);
    const { id: _id, createdAt, updatedAt, status: _status, ...rest } = data as any;
    Object.assign(row, rest);
    row.status = deviates(row.designWeight, row.actualWeight) ? 'Mismatch' : 'Open';
    return this.repo.save(row);
  }

  /** Seal after weighing within tolerance. */
  async seal(id: string): Promise<PmCrateEntity> {
    const row = await this.findOne(id);
    if (row.status === 'Sealed')
      throw new ConflictException(`Crate ${row.number} is already sealed.`);
    if (!row.items) throw new ConflictException('Pack at least one item before sealing.');
    if (row.actualWeight == null) throw new ConflictException('Weigh the crate before sealing.');
    if (deviates(row.designWeight, row.actualWeight)) {
      throw new ConflictException(
        'Weight deviates more than 5% from design: verify contents against the BOQ.',
      );
    }
    row.status = 'Sealed';
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (result.affected === 0) throw new NotFoundException(`Crate ${id} not found`);
  }
}
