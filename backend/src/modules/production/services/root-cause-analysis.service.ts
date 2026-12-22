import { requireFields } from '../../../common/validation/require-fields';
import {
  assertStatusFor,
  editableStatus,
  EditableStatusMoves,
} from '../../../common/approvals/edit-status';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  RootCauseAnalysis,
  RCAStatus,
  RCAMethodology,
} from '../entities/root-cause-analysis.entity';

/** Status moves an edit may make; complete and verify have their own actions. */
const RCA_EDIT_MOVES: EditableStatusMoves<RCAStatus> = {
  open: ['in_progress'],
  in_progress: ['open'],
};

@Injectable()
export class RootCauseAnalysisService {
  constructor(
    @InjectRepository(RootCauseAnalysis)
    private readonly rcaRepository: Repository<RootCauseAnalysis>,
  ) {}

  async create(createDto: Partial<RootCauseAnalysis>): Promise<RootCauseAnalysis> {
    requireFields(createDto, 'rcaNumber');
    const existing = await this.rcaRepository.findOne({
      where: { rcaNumber: createDto.rcaNumber },
    });

    if (existing) {
      throw new BadRequestException(`RCA ${createDto.rcaNumber} already exists`);
    }

    // A new analysis starts open; complete and verify have their own actions.
    const {
      status: _s,
      verificationStatus: _v,
      verificationDate: _d,
      verifiedBy: _b,
      ...rest
    } = createDto;
    const rca = this.rcaRepository.create({ ...rest, status: 'open' });
    return this.rcaRepository.save(rca);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: RCAStatus;
    methodology?: RCAMethodology;
  }): Promise<RootCauseAnalysis[]> {
    const query = this.rcaRepository.createQueryBuilder('rca');

    if (filters?.companyId) {
      query.andWhere('rca.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('rca.status = :status', { status: filters.status });
    }

    if (filters?.methodology) {
      query.andWhere('rca.methodology = :methodology', { methodology: filters.methodology });
    }

    query.orderBy('rca.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<RootCauseAnalysis> {
    const rca = await this.rcaRepository.findOne({ where: { id } });
    if (!rca) {
      throw new NotFoundException(`RCA with ID ${id} not found`);
    }
    return rca;
  }

  async update(id: string, updateDto: Partial<RootCauseAnalysis>): Promise<RootCauseAnalysis> {
    const rca = await this.findOne(id);
    if (rca.status === 'completed' || rca.status === 'closed') {
      throw new BadRequestException(`A ${rca.status} root cause analysis cannot be edited`);
    }
    // Completion and verification are their own actions.
    const {
      status,
      verificationStatus: _v,
      verificationDate: _d,
      verifiedBy: _b,
      ...rest
    } = updateDto;
    const next = editableStatus(rca.status, status, RCA_EDIT_MOVES, 'root cause analysis');
    Object.assign(rca, rest);
    if (next) rca.status = next;
    return this.rcaRepository.save(rca);
  }

  async remove(id: string): Promise<void> {
    const rca = await this.findOne(id);
    if (rca.status !== 'open') {
      throw new BadRequestException('Only open RCAs can be deleted');
    }
    await this.rcaRepository.remove(rca);
  }

  async complete(id: string, rootCause: string): Promise<RootCauseAnalysis> {
    const rca = await this.findOne(id);
    assertStatusFor(rca.status, ['open', 'in_progress'], 'complete', 'root cause analysis');
    if (!rootCause?.trim()) {
      throw new BadRequestException('State the root cause to complete the analysis');
    }
    rca.rootCause = rootCause.trim();
    rca.status = 'completed';
    return this.rcaRepository.save(rca);
  }

  async addCorrectiveAction(id: string, action: any): Promise<RootCauseAnalysis> {
    const rca = await this.findOne(id);
    if (!rca.correctiveActions) {
      rca.correctiveActions = [];
    }
    rca.correctiveActions.push(action);
    return this.rcaRepository.save(rca);
  }

  async verify(id: string, verifiedBy: string): Promise<RootCauseAnalysis> {
    const rca = await this.findOne(id);
    assertStatusFor(rca.status, ['completed'], 'verify', 'root cause analysis');
    // Whoever raised the analysis can't verify its outcome.
    assertNotOwnRecord(rca as unknown as Record<string, unknown>);
    rca.verificationStatus = 'verified';
    rca.verificationDate = new Date();
    rca.verifiedBy = verifiedBy;
    rca.status = 'closed';
    return this.rcaRepository.save(rca);
  }
}
