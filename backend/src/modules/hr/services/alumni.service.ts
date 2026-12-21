import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantContext, actorOr, companyOr } from '../../../common/tenancy/tenant-context';
import { User } from '../../it-admin/entities/user.entity';
import { registerForEvent, toggleMember } from './alumni-network';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Alumni } from '../entities/alumni.entity';

@Injectable()
export class AlumniService {
  constructor(
    @InjectRepository(Alumni)
    private readonly repo: Repository<Alumni>,
  ) {}

  async findAll(
    companyId: string,
    filters?: { kind?: string; status?: string },
  ): Promise<Alumni[]> {
    const where: Record<string, any> = { companyId };
    if (filters?.kind) where.kind = filters.kind;
    if (filters?.status) where.status = filters.status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<Alumni> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Alumni ${id} not found`);
    return entity;
  }

  async create(data: Partial<Alumni> & { companyId: string }): Promise<Alumni> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<Alumni>): Promise<Alumni> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }

  // ---- Network (posts, likes, events, opportunities) ----

  /** A post or job opportunity authored by the signed-in user. */
  async createNetworkItem(
    kind: 'post' | 'opportunity',
    details: Record<string, unknown>,
  ): Promise<Alumni> {
    const author = await this.author();
    return this.repo.save(
      this.repo.create({
        companyId: companyOr(undefined, 'company-1'),
        kind,
        name: author.name,
        email: author.email ?? undefined,
        details: {
          ...details,
          authorUserId: author.id,
          ...(kind === 'post' ? { likedBy: [] } : {}),
        },
        status: 'active',
      }),
    );
  }

  /** Like / unlike a post as the signed-in user (row locked so concurrent likes aren't lost). */
  async toggleLike(id: string): Promise<Alumni> {
    const userId = this.userId();
    return this.repo.manager.transaction(async (m) => {
      const row = await m.findOne(Alumni, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!row || row.kind !== 'post') throw new NotFoundException(`Post ${id} not found`);
      row.details = { ...(row.details ?? {}), likedBy: toggleMember(row.details?.likedBy, userId) };
      return m.save(row);
    });
  }

  /** Register the signed-in user for an alumni event, within capacity. */
  async registerForEvent(id: string): Promise<Alumni> {
    const userId = this.userId();
    return this.repo.manager.transaction(async (m) => {
      const row = await m.findOne(Alumni, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!row || row.kind !== 'event') throw new NotFoundException(`Event ${id} not found`);
      const res = registerForEvent(row.details ?? {}, row.status, userId);
      if (!res.ok) throw new BadRequestException(res.reason);
      row.details = { ...(row.details ?? {}), registeredBy: res.registeredBy };
      return m.save(row);
    });
  }

  private userId(): string {
    const id = TenantContext.current()?.userId;
    if (!id) throw new BadRequestException('Sign in to use the alumni network');
    return id;
  }

  private async author(): Promise<{ id: string; name: string; email: string | null }> {
    const id = this.userId();
    const user = await this.repo.manager.findOne(User, {
      where: { id },
      select: ['id', 'fullName', 'firstName', 'lastName', 'email'],
    });
    const name =
      user?.fullName?.trim() ||
      [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
      actorOr(undefined);
    return { id, name, email: user?.email ?? null };
  }
}
