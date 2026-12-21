import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IpWhitelistEntry } from '../entities/ip-whitelist-entry.entity';
import {
  allowEntryProblem,
  ipAllowed,
  isRange,
  normaliseIp,
} from '../../../common/security/ip-allowlist';
import { actorOr, TenantContext } from '../../../common/tenancy/tenant-context';

const CACHE_MS = 30_000;

/** An entry counts while it is Active and not past its expiry date. */
export function entryIsLive(
  e: Pick<IpWhitelistEntry, 'status' | 'expiresAt'>,
  now = new Date(),
): boolean {
  if (String(e.status ?? 'Active').toLowerCase() !== 'active') return false;
  if (!e.expiresAt) return true;
  const until = new Date(e.expiresAt);
  return Number.isNaN(until.getTime()) || until.getTime() > now.getTime();
}

/**
 * A company's IP allow-list. While it has live entries, its users can sign
 * in and use the API only from a listed address or range (system
 * administrators are exempt); with no live entries, any address is allowed.
 * Changes that would leave the editor's own address outside the list are
 * refused, so an admin can't lock themselves out by mistake.
 */
@Injectable()
export class IpWhitelistService {
  private readonly logger = new Logger(IpWhitelistService.name);
  private readonly cache = new Map<string, { entries: IpWhitelistEntry[]; until: number }>();
  private readonly lastTouched = new Map<string, number>();

  constructor(
    @InjectRepository(IpWhitelistEntry)
    private readonly repository: Repository<IpWhitelistEntry>,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    category?: string;
    status?: string;
  }): Promise<IpWhitelistEntry[]> {
    const where: Record<string, any> = {};
    if (filters?.companyId) where.companyId = filters.companyId;
    if (filters?.category && filters.category !== 'all') where.category = filters.category;
    if (filters?.status && filters.status !== 'all') where.status = filters.status;
    return this.repository.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<IpWhitelistEntry> {
    const entry = await this.repository.findOne({ where: { id } });
    if (!entry) throw new NotFoundException(`IP whitelist entry ${id} not found`);
    return entry;
  }

  async create(
    data: Partial<IpWhitelistEntry>,
    callerIp?: string | null,
  ): Promise<IpWhitelistEntry> {
    const entry = this.repository.create(this.clean(data));
    entry.status = entry.status || 'Active';
    entry.addedBy = actorOr(data.addedBy);
    entry.addedDate = entry.addedDate || new Date().toISOString().slice(0, 10);
    entry.accessCount = 0;
    const companyId = entry.companyId ?? TenantContext.companyId();
    await this.assertKeepsCaller(companyId, [entry], [], callerIp);
    const saved = await this.repository.save(entry);
    this.forget(saved.companyId);
    return saved;
  }

  async update(
    id: string,
    data: Partial<IpWhitelistEntry>,
    callerIp?: string | null,
  ): Promise<IpWhitelistEntry> {
    const entry = await this.findOne(id);
    const {
      addedBy: _a,
      addedDate: _d,
      accessCount: _c,
      lastAccess: _l,
      ...rest
    } = this.clean(data);
    const next = Object.assign(this.repository.create({ ...entry }), rest);
    await this.assertKeepsCaller(entry.companyId, [next], [id], callerIp);
    Object.assign(entry, rest);
    const saved = await this.repository.save(entry);
    this.forget(saved.companyId);
    return saved;
  }

  async remove(id: string, callerIp?: string | null): Promise<void> {
    const entry = await this.findOne(id);
    await this.assertKeepsCaller(entry.companyId, [], [id], callerIp);
    await this.repository.remove(entry);
    this.forget(entry.companyId);
  }

  /**
   * Whether a user of `companyId` may connect from `ip`. Records the access
   * on the matching entry (at most once a minute per entry).
   */
  async check(
    companyId: string | null | undefined,
    ip: string | null | undefined,
  ): Promise<{ allowed: boolean; enforced: boolean }> {
    if (!companyId) return { allowed: true, enforced: false };
    const live = await this.liveEntries(companyId);
    if (!live.length) return { allowed: true, enforced: false };
    const hit = live.find((e) => ipAllowed([e.ipAddress], ip));
    if (hit) this.touch(hit);
    return { allowed: !!hit, enforced: true };
  }

  private async liveEntries(companyId: string): Promise<IpWhitelistEntry[]> {
    const now = Date.now();
    const cached = this.cache.get(companyId);
    if (cached && cached.until > now) return cached.entries.filter((e) => entryIsLive(e));
    const entries = await this.repository.find({ where: { companyId } });
    this.cache.set(companyId, { entries, until: now + CACHE_MS });
    return entries.filter((e) => entryIsLive(e));
  }

  private forget(companyId: string | null | undefined) {
    if (companyId) this.cache.delete(companyId);
  }

  private touch(entry: IpWhitelistEntry) {
    const now = Date.now();
    if ((this.lastTouched.get(entry.id) ?? 0) > now - 60_000) return;
    this.lastTouched.set(entry.id, now);
    this.repository
      .createQueryBuilder()
      .update(IpWhitelistEntry)
      .set({ lastAccess: new Date().toISOString(), accessCount: () => '"accessCount" + 1' })
      .where('id = :id', { id: entry.id })
      .execute()
      .catch((err) =>
        this.logger.warn(`Could not record access for ${entry.id}: ${err?.message ?? err}`),
      );
  }

  /** Validates the address and derives the type from it. */
  private clean(data: Partial<IpWhitelistEntry>): Partial<IpWhitelistEntry> {
    const out = { ...data };
    if (data.ipAddress !== undefined) {
      const ip = String(data.ipAddress).trim();
      const problem = allowEntryProblem(ip);
      if (problem) throw new BadRequestException(problem);
      out.ipAddress = ip;
      out.type = isRange(ip) ? 'Range' : 'Single';
    }
    if (data.status !== undefined) {
      const s = String(data.status).trim();
      out.status = s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : 'Active';
    }
    return out;
  }

  /**
   * Refuses a change after which the list is enforced but no longer covers
   * the address the change is made from.
   */
  private async assertKeepsCaller(
    companyId: string | null | undefined,
    changed: Partial<IpWhitelistEntry>[],
    replacedIds: string[],
    callerIp: string | null | undefined,
  ): Promise<void> {
    if (!companyId || !callerIp || TenantContext.current()?.isSystemAdmin) return;
    const current = (await this.repository.find({ where: { companyId } })).filter(
      (e) => !replacedIds.includes(e.id),
    );
    const after = [...current, ...(changed as IpWhitelistEntry[])].filter((e) => entryIsLive(e));
    if (!after.length) return;
    if (
      !ipAllowed(
        after.map((e) => e.ipAddress),
        callerIp,
      )
    ) {
      throw new BadRequestException(
        `This change would block your own address ${normaliseIp(callerIp)}. Add an entry that covers it first.`,
      );
    }
  }
}
