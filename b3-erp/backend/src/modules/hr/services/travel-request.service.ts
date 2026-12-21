import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TravelRequest } from '../entities/travel-request.entity';
import { actor, stripWorkflow, today, transition } from '../expenses/approval-flow';

/**
 * Travel requests: draft -> pending -> approved by someone other than the
 * requester, or rejected with a reason (then edited and resubmitted);
 * approved -> completed after the trip, cancelled before it.
 */
@Injectable()
export class TravelRequestService {
  constructor(
    @InjectRepository(TravelRequest)
    private readonly repo: Repository<TravelRequest>,
  ) {}

  async findAll(companyId: string, status?: string): Promise<TravelRequest[]> {
    const where: Record<string, any> = { companyId };
    if (status) where.status = status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<TravelRequest> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Travel request ${id} not found`);
    return entity;
  }

  private check(t: Partial<TravelRequest>) {
    if (!t.employeeName?.trim() || !t.toLocation?.trim())
      throw new BadRequestException('Employee and destination are required');
    if (!t.startDate || !t.endDate) throw new BadRequestException('Travel dates are required');
    if (t.endDate < t.startDate)
      throw new BadRequestException('The trip cannot end before it starts');
    const days = Math.round((Date.parse(t.endDate) - Date.parse(t.startDate)) / 86_400_000) + 1;
    t.duration = days;
  }

  async create(data: Partial<TravelRequest> & { companyId: string }): Promise<TravelRequest> {
    const submit = data.status !== 'draft';
    const body = stripWorkflow(data);
    this.check(body);
    const requestNumber =
      body.requestNumber ||
      (await nextDocumentNumber(this.repo, 'requestNumber', {
        prefix: `TR-${new Date().getFullYear()}-`,
        width: 5,
      }));
    return this.repo.save(
      this.repo.create({
        ...body,
        requestNumber,
        companyId: data.companyId,
        status: submit ? 'pending' : 'draft',
        submittedDate: submit ? today() : undefined,
        createdBy: actor(),
      }),
    );
  }

  async update(id: string, data: Partial<TravelRequest>): Promise<TravelRequest> {
    const entity = await this.findOne(id);
    if (!['draft', 'rejected'].includes(entity.status))
      throw new BadRequestException(`A ${entity.status} request can't be edited`);
    Object.assign(entity, stripWorkflow(data));
    this.check(entity);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status !== 'draft')
      throw new BadRequestException('Only a draft request can be deleted');
    await this.repo.remove(entity);
  }

  async submit(id: string) {
    return transition(
      this.repo,
      id,
      ['draft', 'rejected'],
      { status: 'pending', submittedDate: today(), rejectionReason: null as any },
      'Travel request',
    );
  }

  async approve(id: string) {
    return transition(
      this.repo,
      id,
      ['pending'],
      { status: 'approved', approver: actor(), approvedDate: today() },
      'Travel request',
      true,
    );
  }

  async reject(id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('Say why the request is rejected');
    return transition(
      this.repo,
      id,
      ['pending'],
      { status: 'rejected', rejectionReason: reason.trim(), approver: actor() },
      'Travel request',
      true,
    );
  }

  async cancel(id: string, reason?: string) {
    return transition(
      this.repo,
      id,
      ['draft', 'pending', 'approved'],
      { status: 'cancelled', rejectionReason: reason?.trim() || (null as any) },
      'Travel request',
    );
  }

  async complete(id: string) {
    return transition(this.repo, id, ['approved'], { status: 'completed' }, 'Travel request');
  }
}
