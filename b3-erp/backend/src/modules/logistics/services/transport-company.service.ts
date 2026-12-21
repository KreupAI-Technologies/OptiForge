import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { FreightCharge, Shipment, TransportCompany, TransportCompanyStatus } from '../entities';
import { CarrierScore, emptyScore, scoreCarriers } from './carrier-scorecard';
import {
  CreateTransportCompanyDto,
  UpdateTransportCompanyDto,
  TransportCompanyResponseDto,
} from '../dto';

@Injectable()
export class TransportCompanyService {
  constructor(
    @InjectRepository(TransportCompany)
    private readonly transportCompanyRepository: Repository<TransportCompany>,
    @InjectRepository(Shipment)
    private readonly shipmentRepository: Repository<Shipment>,
    @InjectRepository(FreightCharge)
    private readonly chargeRepository: Repository<FreightCharge>,
  ) {}

  async create(createDto: CreateTransportCompanyDto): Promise<TransportCompanyResponseDto> {
    // A code left blank is numbered from the company's carrier series.
    const companyCode =
      createDto.companyCode?.trim() ||
      (await nextDocumentNumber(this.transportCompanyRepository, 'companyCode', {
        prefix: 'CAR-',
        width: 5,
      }));
    const existing = await this.transportCompanyRepository.findOne({
      where: { companyCode },
    });

    if (existing) {
      throw new BadRequestException(`Transport Company with code ${companyCode} already exists`);
    }

    const company = this.transportCompanyRepository.create({
      ...createDto,
      companyCode,
      status: TransportCompanyStatus.ACTIVE,
    });

    const saved = await this.transportCompanyRepository.save(company);
    return this.mapToResponseDto(saved);
  }

  async findAll(filters?: any): Promise<TransportCompanyResponseDto[]> {
    const query = this.transportCompanyRepository.createQueryBuilder('company');

    if (filters?.status) {
      query.andWhere('company.status = :status', { status: filters.status });
    }

    if (filters?.companyType) {
      query.andWhere('company.companyType = :type', {
        type: filters.companyType,
      });
    }

    if (filters?.city) {
      query.andWhere('company.city = :city', { city: filters.city });
    }

    query.orderBy('company.companyName', 'ASC');
    const companies = await query.getMany();
    return companies.map((c) => this.mapToResponseDto(c));
  }

  async findActive(): Promise<TransportCompanyResponseDto[]> {
    const companies = await this.transportCompanyRepository.find({
      where: { status: TransportCompanyStatus.ACTIVE },
      order: { companyName: 'ASC' },
    });
    return companies.map((c) => this.mapToResponseDto(c));
  }

  async findOne(id: string): Promise<TransportCompanyResponseDto> {
    const company = await this.transportCompanyRepository.findOne({
      where: { id },
    });

    if (!company) {
      throw new NotFoundException(`Transport Company with ID ${id} not found`);
    }

    return this.mapToResponseDto(company);
  }

  async update(
    id: string,
    updateDto: UpdateTransportCompanyDto,
  ): Promise<TransportCompanyResponseDto> {
    const company = await this.transportCompanyRepository.findOne({
      where: { id },
    });

    if (!company) {
      throw new NotFoundException(`Transport Company with ID ${id} not found`);
    }

    Object.assign(company, updateDto);
    const updated = await this.transportCompanyRepository.save(company);
    return this.mapToResponseDto(updated);
  }

  async remove(id: string): Promise<void> {
    const company = await this.transportCompanyRepository.findOne({
      where: { id },
    });

    if (!company) {
      throw new NotFoundException(`Transport Company with ID ${id} not found`);
    }

    const used = await this.shipmentRepository.count({ where: { transportCompanyId: id } });
    if (used > 0) {
      throw new BadRequestException(
        `${company.companyName} carried ${used} shipment(s); deactivate or blacklist it instead of deleting`,
      );
    }

    await this.transportCompanyRepository.remove(company);
  }

  async activate(id: string): Promise<TransportCompanyResponseDto> {
    const company = await this.transportCompanyRepository.findOne({
      where: { id },
    });

    if (!company) {
      throw new NotFoundException(`Transport Company with ID ${id} not found`);
    }

    company.status = TransportCompanyStatus.ACTIVE;
    const updated = await this.transportCompanyRepository.save(company);
    return this.mapToResponseDto(updated);
  }

  async deactivate(id: string): Promise<TransportCompanyResponseDto> {
    const company = await this.transportCompanyRepository.findOne({
      where: { id },
    });

    if (!company) {
      throw new NotFoundException(`Transport Company with ID ${id} not found`);
    }

    company.status = TransportCompanyStatus.INACTIVE;
    const updated = await this.transportCompanyRepository.save(company);
    return this.mapToResponseDto(updated);
  }

  async blacklist(id: string, reason: string): Promise<TransportCompanyResponseDto> {
    const company = await this.transportCompanyRepository.findOne({
      where: { id },
    });

    if (!company) {
      throw new NotFoundException(`Transport Company with ID ${id} not found`);
    }

    company.status = TransportCompanyStatus.BLACKLISTED;
    company.blacklistReason = reason;
    const updated = await this.transportCompanyRepository.save(company);
    return this.mapToResponseDto(updated);
  }

  /**
   * Performance of one carrier, computed from its shipments and freight
   * charges (the stored counters on the carrier row are never maintained).
   */
  async getPerformance(id: string) {
    const company = await this.transportCompanyRepository.findOne({
      where: { id },
    });

    if (!company) {
      throw new NotFoundException(`Transport Company with ID ${id} not found`);
    }

    const score = (await this.scores([id])).get(id) ?? emptyScore();
    return {
      companyId: company.id,
      companyCode: company.companyCode,
      companyName: company.companyName,
      performanceRating: company.performanceRating ?? null,
      ...score,
    };
  }

  /** Every carrier of the company with its computed scorecard. */
  async scorecard(
    since?: Date,
  ): Promise<Array<TransportCompanyResponseDto & { score: CarrierScore }>> {
    const companies = await this.transportCompanyRepository.find({
      order: { companyName: 'ASC' },
    });
    const scores = await this.scores(
      companies.map((c) => c.id),
      since,
    );
    return companies.map((c) => ({
      ...this.mapToResponseDto(c),
      score: scores.get(c.id) ?? emptyScore(),
    }));
  }

  /** Scores of the given carriers; `since` limits them to shipments and charges created from that date. */
  private async scores(ids: string[], since?: Date): Promise<Map<string, CarrierScore>> {
    if (!ids.length) return new Map();
    const from = since ? { createdAt: MoreThanOrEqual(since) } : {};
    const shipments = await this.shipmentRepository.find({
      where: { transportCompanyId: In(ids), ...from },
      select: [
        'id',
        'transportCompanyId',
        'status',
        'plannedDeliveryDate',
        'actualDeliveryDate',
        'dispatchedDate',
        'freightCharges',
      ],
    });
    const shipmentIds = shipments.map((s) => s.id);
    const charges = await this.chargeRepository.find({
      where: [
        { transportCompanyId: In(ids), ...from },
        ...(shipmentIds.length ? [{ shipmentId: In(shipmentIds), ...from }] : []),
      ],
      select: ['id', 'shipmentId', 'transportCompanyId', 'totalAmount'],
    });
    return scoreCarriers(shipments, charges);
  }

  private mapToResponseDto(company: TransportCompany): TransportCompanyResponseDto {
    return {
      ...company,
    } as TransportCompanyResponseDto;
  }
}
