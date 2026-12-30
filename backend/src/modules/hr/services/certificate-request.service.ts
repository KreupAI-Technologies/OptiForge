import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { CertificateRequest } from '../entities/certificate-request.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { sessionEmployee } from './session-employee';

@Injectable()
export class CertificateRequestService {
  constructor(
    @InjectRepository(CertificateRequest)
    private readonly repo: Repository<CertificateRequest>,
  ) {}

  async findAll(companyId: string, filter?: string): Promise<CertificateRequest[]> {
    const where: FindOptionsWhere<CertificateRequest> = {
      companyId,
    } as FindOptionsWhere<CertificateRequest>;
    if (filter) (where as Record<string, string>).recordType = filter;
    return this.repo.find({ where, order: { requestDate: 'DESC' } as any });
  }

  async findOne(id: string): Promise<CertificateRequest> {
    const entity = await this.repo.findOne({
      where: { id } as FindOptionsWhere<CertificateRequest>,
    });
    if (!entity) throw new NotFoundException(`Certificate request ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<CertificateRequest> & { companyId: string },
  ): Promise<CertificateRequest> {
    // The certificate is for whoever asked for it unless HR names someone:
    // store the caller's employee code, which the certificate lookup resolves.
    const requestedBy =
      data.requestedBy ||
      (await this.callerEmployeeCode()) ||
      TenantContext.current()?.username ||
      undefined;
    return this.repo.save(this.repo.create({ ...data, requestedBy } as CertificateRequest));
  }

  private async callerEmployeeCode(): Promise<string | undefined> {
    const e = await sessionEmployee(this.repo.manager);
    return e?.employeeCode || undefined;
  }

  async update(id: string, data: Partial<CertificateRequest>): Promise<CertificateRequest> {
    const entity = await this.findOne(id);
    if (data.status === 'approved' && entity.status !== 'approved') {
      entity.approvedBy = TenantContext.current()?.username ?? entity.approvedBy;
      entity.approvedOn = new Date().toISOString().slice(0, 10);
    }
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }
}
