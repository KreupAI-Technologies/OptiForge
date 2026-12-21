import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TravelAdvance } from '../entities/travel-advance.entity';
import { TravelRequest } from '../entities/travel-request.entity';
import { actor, stripWorkflow, today, transition } from '../expenses/approval-flow';

/**
 * Travel advances against an approved travel request:
 *   pending -> approved by someone other than the requester (or rejected with
 *   a reason) -> disbursed with a payment reference -> settled once the trip's
 *   expenses are in, leaving a balance the employee returns (positive) or is
 *   owed (negative). An advance can't exceed the trip's estimated cost, and a
 *   trip has at most one live advance.
 */
@Injectable()
export class TravelAdvanceService {
  constructor(
    @InjectRepository(TravelAdvance)
    private readonly repo: Repository<TravelAdvance>,
    @InjectRepository(TravelRequest)
    private readonly trips: Repository<TravelRequest>,
  ) {}

  async findAll(companyId: string, status?: string): Promise<TravelAdvance[]> {
    const where: Record<string, any> = { companyId };
    if (status) where.status = status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<TravelAdvance> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Travel advance ${id} not found`);
    return entity;
  }

  private async trip(a: Partial<TravelAdvance>): Promise<TravelRequest> {
    const trip = a.travelRequestId
      ? await this.trips.findOne({ where: { id: a.travelRequestId } })
      : a.tripNumber
        ? await this.trips.findOne({ where: { requestNumber: a.tripNumber } })
        : null;
    if (!trip) throw new BadRequestException('Choose the travel request this advance is for');
    if (trip.status !== 'approved')
      throw new BadRequestException(
        `Travel request ${trip.requestNumber} is ${trip.status}; an advance needs an approved trip`,
      );
    return trip;
  }

  private async check(a: Partial<TravelAdvance>, selfId?: string) {
    if (!(Number(a.advanceAmount) > 0))
      throw new BadRequestException('The advance amount must be more than zero');
    const trip = await this.trip(a);
    const cap = Number(trip.estimatedCost ?? 0);
    if (cap > 0 && Number(a.advanceAmount) > cap) {
      throw new BadRequestException(`The advance can't exceed the trip's estimated cost of ${cap}`);
    }
    const live = await this.repo.find({ where: { travelRequestId: trip.id } });
    if (live.some((x) => x.id !== selfId && !['rejected', 'settled'].includes(x.status))) {
      throw new BadRequestException(`Travel request ${trip.requestNumber} already has an advance`);
    }
    Object.assign(a, {
      travelRequestId: trip.id,
      tripNumber: trip.requestNumber,
      employeeName: a.employeeName || trip.employeeName,
      department: a.department || trip.department,
      destination: a.destination || trip.toLocation,
      travelDates: a.travelDates || `${trip.startDate} to ${trip.endDate}`,
      purpose: a.purpose || trip.purpose,
    });
  }

  async create(data: Partial<TravelAdvance> & { companyId: string }): Promise<TravelAdvance> {
    const body = stripWorkflow(data);
    await this.check(body);
    const advanceNumber =
      body.advanceNumber ||
      (await nextDocumentNumber(this.repo, 'advanceNumber', {
        prefix: `TA-${new Date().getFullYear()}-`,
        width: 5,
      }));
    return this.repo.save(
      this.repo.create({
        ...body,
        advanceNumber,
        companyId: data.companyId,
        status: 'pending',
        requestedDate: today(),
        createdBy: actor(),
      }),
    );
  }

  async update(id: string, data: Partial<TravelAdvance>): Promise<TravelAdvance> {
    const entity = await this.findOne(id);
    if (entity.status !== 'pending' && entity.status !== 'rejected') {
      throw new BadRequestException(`A ${entity.status} advance can't be edited`);
    }
    const { balanceAmount: _b, expensesSubmitted: _e, ...rest } = stripWorkflow(data);
    Object.assign(entity, rest);
    await this.check(entity, entity.id);
    if (entity.status === 'rejected')
      Object.assign(entity, { status: 'pending', rejectionReason: null, requestedDate: today() });
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status !== 'pending' && entity.status !== 'rejected') {
      throw new BadRequestException('Only a pending or rejected advance can be deleted');
    }
    await this.repo.remove(entity);
  }

  async approve(id: string) {
    return transition(
      this.repo,
      id,
      ['pending'],
      { status: 'approved', approver: actor(), approvedDate: today() },
      'Advance',
      true,
    );
  }

  async reject(id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('Say why the advance is rejected');
    return transition(
      this.repo,
      id,
      ['pending'],
      { status: 'rejected', approver: actor(), rejectionReason: reason.trim() },
      'Advance',
      true,
    );
  }

  async disburse(id: string, input: { paymentReference: string; disbursedDate?: string }) {
    if (!input?.paymentReference?.trim())
      throw new BadRequestException('Enter the payment reference');
    return transition(
      this.repo,
      id,
      ['approved'],
      {
        status: 'disbursed',
        disbursedDate: input.disbursedDate || today(),
        paymentReference: input.paymentReference.trim(),
      },
      'Advance',
    );
  }

  async settle(id: string, input: { expensesSubmitted: number }) {
    const spent = Number(input?.expensesSubmitted);
    if (!Number.isFinite(spent) || spent < 0)
      throw new BadRequestException('Enter the expenses claimed against the advance');
    const a = await this.findOne(id);
    return transition(
      this.repo,
      id,
      ['disbursed'],
      {
        status: 'settled',
        settledDate: today(),
        expensesSubmitted: spent,
        balanceAmount: Math.round((Number(a.advanceAmount) - spent) * 100) / 100,
      },
      'Advance',
    );
  }
}
