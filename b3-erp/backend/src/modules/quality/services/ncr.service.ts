import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NCR, NCRStatus } from '../entities/ncr.entity';
import { CreateNCRDto, UpdateNCRDto, NCRResponseDto } from '../dto';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Stages after which an NCR no longer counts as open. */
export const NCR_FINAL_STATUSES: NCRStatus[] = [NCRStatus.CLOSED, NCRStatus.REJECTED];

export interface NCRStatistics {
    total: number;
    open: number;
    closed: number;
    rejected: number;
    byStatus: Record<string, number>;
    bySeverity: Record<string, number>;
    bySource: Record<string, number>;
    avgResolutionDays: number;
}

const actor = (given?: string) =>
    (given && given.trim()) || TenantContext.current()?.username || 'system';

@Injectable()
export class NCRService {
    constructor(
        @InjectRepository(NCR)
        private readonly ncrRepository: Repository<NCR>,
    ) { }

    async create(createDto: CreateNCRDto): Promise<NCRResponseDto> {
        const ncrNumber = await nextDocumentNumber(this.ncrRepository, 'ncrNumber', {
            format: (next) => `NCR-${new Date().getFullYear()}-${(next).toString().padStart(3, '0')}`,
        });

        const ncr = this.ncrRepository.create({
            ...createDto,
            reportedDate: (createDto.reportedDate || new Date().toISOString().slice(0, 10)) as any,
            ncrNumber,
            status: NCRStatus.OPEN,
        });

        const saved = await this.ncrRepository.save(ncr);
        return this.mapToResponseDto(saved);
    }

    async findAll(filters?: { status?: NCRStatus }): Promise<NCRResponseDto[]> {
        const query = this.ncrRepository.createQueryBuilder('ncr');
        if (filters?.status) {
            query.andWhere('ncr.status = :status', { status: filters.status });
        }
        query.orderBy('ncr.createdAt', 'DESC');
        const results = await query.getMany();
        return results.map((r) => this.mapToResponseDto(r));
    }

    /** By id, or by NCR number (report links and bookmarks carry the number). */
    async findOne(id: string): Promise<NCRResponseDto> {
        const ncr = await this.ncrRepository.findOne({ where: UUID_RE.test(id) ? { id } : { ncrNumber: id } });
        if (!ncr) {
            throw new NotFoundException(`NCR with ID ${id} not found`);
        }
        return this.mapToResponseDto(ncr);
    }

    async update(id: string, updateDto: UpdateNCRDto): Promise<NCRResponseDto> {
        const ncr = await this.ncrRepository.findOne({ where: { id } });
        if (!ncr) {
            throw new NotFoundException(`NCR with ID ${id} not found`);
        }

        Object.assign(ncr, updateDto);
        const updated = await this.ncrRepository.save(ncr);
        return this.mapToResponseDto(updated);
    }

    /** Counts for the quality dashboard. */
    async statistics(): Promise<NCRStatistics> {
        const rows = await this.ncrRepository.find();
        const byStatus: Record<string, number> = {};
        const bySeverity: Record<string, number> = {};
        const bySource: Record<string, number> = {};
        let resolvedDays = 0;
        let resolved = 0;
        for (const r of rows) {
            byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
            bySeverity[r.severity] = (bySeverity[r.severity] ?? 0) + 1;
            if (r.source) bySource[r.source] = (bySource[r.source] ?? 0) + 1;
            if (r.status === NCRStatus.CLOSED && r.closedDate && r.reportedDate) {
                const days = (new Date(r.closedDate).getTime() - new Date(r.reportedDate).getTime()) / 86_400_000;
                resolvedDays += Math.max(0, days);
                resolved++;
            }
        }
        const closed = byStatus[NCRStatus.CLOSED] ?? 0;
        const rejected = byStatus[NCRStatus.REJECTED] ?? 0;
        return {
            total: rows.length,
            open: rows.length - closed - rejected,
            closed,
            rejected,
            byStatus,
            bySeverity,
            bySource,
            avgResolutionDays: resolved ? Math.round(resolvedDays / resolved) : 0,
        };
    }

    /** Moves an open NCR to another stage and, optionally, to a new owner. */
    async assign(id: string, body: { status?: NCRStatus; assignedTo?: string }): Promise<NCRResponseDto> {
        const ncr = await this.load(id);
        if (NCR_FINAL_STATUSES.includes(ncr.status)) {
            throw new BadRequestException(`NCR ${ncr.ncrNumber} is ${ncr.status} and cannot be reassigned`);
        }
        if (body.status) {
            if (NCR_FINAL_STATUSES.includes(body.status)) {
                throw new BadRequestException('Use close or reject to finish an NCR');
            }
            ncr.status = body.status;
        }
        if (body.assignedTo !== undefined) ncr.assignedTo = body.assignedTo || (null as any);
        return this.mapToResponseDto(await this.ncrRepository.save(ncr));
    }

    /** Closes an NCR, recording who closed it and the closure notes as its resolution. */
    async close(id: string, body: { closureNotes?: string; closedBy?: string }): Promise<NCRResponseDto> {
        const ncr = await this.load(id);
        if (NCR_FINAL_STATUSES.includes(ncr.status)) {
            throw new BadRequestException(`NCR ${ncr.ncrNumber} is already ${ncr.status}`);
        }
        ncr.status = NCRStatus.CLOSED;
        ncr.closedBy = actor(body.closedBy);
        ncr.closedDate = new Date().toISOString().slice(0, 10) as any;
        if (body.closureNotes?.trim()) ncr.resolution = body.closureNotes.trim();
        return this.mapToResponseDto(await this.ncrRepository.save(ncr));
    }

    /** Rejects an NCR raised in error (not a real nonconformance). */
    async reject(id: string, body: { reason?: string }): Promise<NCRResponseDto> {
        const ncr = await this.load(id);
        if (NCR_FINAL_STATUSES.includes(ncr.status)) {
            throw new BadRequestException(`NCR ${ncr.ncrNumber} is already ${ncr.status}`);
        }
        if (!body.reason?.trim()) throw new BadRequestException('A reason is required to reject an NCR');
        ncr.status = NCRStatus.REJECTED;
        ncr.resolution = body.reason.trim();
        ncr.closedBy = actor();
        ncr.closedDate = new Date().toISOString().slice(0, 10) as any;
        return this.mapToResponseDto(await this.ncrRepository.save(ncr));
    }

    private async load(id: string): Promise<NCR> {
        const ncr = await this.ncrRepository.findOne({ where: { id } });
        if (!ncr) throw new NotFoundException(`NCR with ID ${id} not found`);
        return ncr;
    }

    async remove(id: string): Promise<void> {
        const result = await this.ncrRepository.delete(id);
        if (result.affected === 0) {
            throw new NotFoundException(`NCR with ID ${id} not found`);
        }
    }

    private mapToResponseDto(ncr: NCR): NCRResponseDto {
        return {
            id: ncr.id,
            ncrNumber: ncr.ncrNumber,
            title: ncr.title,
            source: ncr.source,
            severity: ncr.severity,
            status: ncr.status,
            description: ncr.description,
            reportedBy: ncr.reportedBy,
            reportedDate: ncr.reportedDate,
            assignedTo: ncr.assignedTo,
            resolution: ncr.resolution,
            containmentAction: ncr.containmentAction,
            rootCause: ncr.rootCause,
            correctiveAction: ncr.correctiveAction,
            preventiveAction: ncr.preventiveAction,
            closedDate: ncr.closedDate,
            closedBy: ncr.closedBy,
            attachments: ncr.attachments,
            createdAt: ncr.createdAt,
            updatedAt: ncr.updatedAt,
        };
    }
}
