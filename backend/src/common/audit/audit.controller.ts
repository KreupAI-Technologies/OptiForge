import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Repository } from 'typeorm';
import { AuditEvent } from './audit-event.entity';

export class AuditQueryDto {
  @IsOptional() @IsString() @MaxLength(120) table?: string;
  @IsOptional() @IsString() @MaxLength(200) entityId?: string;
  @IsOptional() @IsString() @MaxLength(64) userId?: string;
  @IsOptional() @IsIn(['insert', 'update', 'remove', 'soft-remove', 'recover']) action?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

/**
 * GET /api/v1/it-admin/audit-events: the change history, newest first.
 * Needs ADMIN_VIEW; results are limited to the caller's company by the
 * tenant filter. Read-only: there is no write endpoint.
 */
@ApiTags('IT Admin')
@Controller('it-admin/audit-events')
export class AuditController {
  constructor(@InjectRepository(AuditEvent) private readonly events: Repository<AuditEvent>) {}

  @Get()
  async list(@Query() q: AuditQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;
    const qb = this.events.createQueryBuilder('e').orderBy('e.occurredAt', 'DESC');
    if (q.table) {
      qb.andWhere('e.tableName = :table', { table: q.table });
    }
    if (q.entityId) {
      qb.andWhere('e.entityId = :entityId', { entityId: q.entityId });
    }
    if (q.userId) {
      qb.andWhere('e.userId = :userId', { userId: q.userId });
    }
    if (q.action) {
      qb.andWhere('e.action = :action', { action: q.action });
    }
    if (q.from) {
      qb.andWhere('e.occurredAt >= :from', { from: q.from });
    }
    if (q.to) {
      qb.andWhere('e.occurredAt <= :to', { to: q.to });
    }
    const [items, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }
}
