import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportKnownError } from '../entities/support-known-error.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';

@Injectable()
export class SupportKnownErrorService {
  constructor(
    @InjectRepository(SupportKnownError)
    private readonly repo: Repository<SupportKnownError>,
  ) {}

  findAll(companyId: string): Promise<SupportKnownError[]> {
    return this.repo.find({
      where: { companyId },
      order: { status: 'ASC', title: 'ASC' },
    });
  }

  async findOne(id: string): Promise<SupportKnownError> {
    const found = await this.repo.findOne({ where: { id } });
    if (!found) throw new NotFoundException(`Known error ${id} not found`);
    return found;
  }

  /** Numbers the error (KE-YYYY-NNNN) and stamps who documented it when the caller does not. */
  async create(
    data: Partial<SupportKnownError> & { companyId: string },
  ): Promise<SupportKnownError> {
    const today = new Date().toISOString().slice(0, 10);
    const errorId =
      data.errorId ||
      (await nextDocumentNumber(this.repo, 'errorId', {
        companyId: data.companyId,
        format: (n) => `KE-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
      }));
    return this.repo.save(
      this.repo.create({
        ...data,
        errorId,
        documentedBy: data.documentedBy || TenantContext.current()?.username || null,
        documentedDate: data.documentedDate || today,
        lastUpdated: today,
      } as Partial<SupportKnownError>),
    );
  }

  async update(
    id: string,
    data: Partial<SupportKnownError>,
  ): Promise<SupportKnownError> {
    const found = await this.findOne(id);
    Object.assign(found, data, { lastUpdated: new Date().toISOString().slice(0, 10) });
    return this.repo.save(found);
  }

  async remove(id: string): Promise<void> {
    const found = await this.findOne(id);
    await this.repo.remove(found);
  }
}
