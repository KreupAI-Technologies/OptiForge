import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmProposal } from '../entities/crm-proposal.entity';

@Injectable()
export class CrmProposalService {
  constructor(
    @InjectRepository(CrmProposal)
    private readonly repo: Repository<CrmProposal>,
  ) {}

  async findAll(companyId?: string): Promise<CrmProposal[]> {
    const where = companyId ? { companyId } : {};
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<CrmProposal> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Proposal ${id} not found`);
    return row;
  }

  private nextNumber(): Promise<string> {
    return nextDocumentNumber(this.repo, 'proposalNumber', {
      format: (next) => `PROP-${new Date().getFullYear()}-${String(next).padStart(5, '0')}`,
    });
  }

  async create(data: Partial<CrmProposal>): Promise<CrmProposal> {
    const today = new Date().toISOString().slice(0, 10);
    return this.repo.save(
      this.repo.create({
        ...data,
        proposalNumber: data.proposalNumber?.trim() || (await this.nextNumber()),
        createdDate: data.createdDate || today,
        lastActivity: data.lastActivity || today,
      }),
    );
  }

  /** A new draft copy with its own number; submission dates are not copied. */
  async duplicate(id: string): Promise<CrmProposal> {
    const src = await this.findOne(id);
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      proposalNumber: _n,
      ...rest
    } = src as CrmProposal & { updatedAt?: Date };
    return this.create({
      ...rest,
      title: `${src.title} (copy)`,
      status: 'draft',
      submittedDate: null as unknown as string,
      viewedDate: null as unknown as string,
      respondedDate: null as unknown as string,
      createdDate: undefined,
      lastActivity: undefined,
    });
  }

  /** Marks a draft or revised proposal as sent to the customer. */
  async send(id: string): Promise<CrmProposal> {
    const row = await this.findOne(id);
    if (!['draft', 'revised', 'revision'].includes(String(row.status).toLowerCase())) {
      throw new BadRequestException(`Only draft proposals can be sent (this one is ${row.status})`);
    }
    const today = new Date().toISOString().slice(0, 10);
    row.status = 'sent';
    row.submittedDate = today;
    row.lastActivity = today;
    return this.repo.save(row);
  }

  async update(id: string, data: Partial<CrmProposal>): Promise<CrmProposal> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
  }
}
