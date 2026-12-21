import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CompanySubscription } from '../entities/company-subscription.entity';
import { User } from '../entities/user.entity';
import {
  LICENSABLE_MODULES,
  SEAT_STATUSES,
  SubscriptionState,
  holdsSeat,
  subscriptionProblems,
  subscriptionState,
} from './license';

const CACHE_MS = 60_000;

export interface SubscriptionInput {
  plan?: string | null;
  seatLimit?: number | null;
  modules?: string[] | null;
  validUntil?: string | null;
  graceDays?: number;
  notes?: string | null;
}

export interface LicenceView {
  companyId: string;
  plan: string | null;
  seatLimit: number | null;
  seatsUsed: number;
  modules: Array<{ code: string; name: string; covers: string; included: boolean }>;
  allModules: boolean;
  validUntil: string | null;
  graceDays: number;
  state: SubscriptionState;
  notes: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

/**
 * Company subscriptions: seats (named users who can sign in), licensed
 * modules and the subscription period. Read by company admins, set by
 * system administrators; enforced on user activation (seats) and by
 * LicenseGuard (modules, read-only after the grace period).
 */
@Injectable()
export class LicenseService {
  private cache = new Map<string, { at: number; sub: CompanySubscription | null }>();

  constructor(
    @InjectRepository(CompanySubscription) private readonly subs: Repository<CompanySubscription>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** The company's subscription, cached for a minute (null = unrestricted). */
  async subscriptionFor(companyId: string | null | undefined): Promise<CompanySubscription | null> {
    if (!companyId) return null;
    const hit = this.cache.get(companyId);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.sub;
    const sub = await TenantContext.outside(() => this.subs.findOne({ where: { companyId } }));
    this.cache.set(companyId, { at: Date.now(), sub });
    return sub;
  }

  async seatsUsed(companyId: string): Promise<number> {
    return TenantContext.outside(() =>
      this.users.count({
        where: { companyId, status: In(SEAT_STATUSES as any[]), isSystemAdmin: false },
      }),
    );
  }

  /**
   * Refuses when giving `companyId` one more seat-holding user would go over
   * its seat limit. Call before a user is created as, or moved into, a
   * seat-holding status.
   */
  async assertSeatAvailable(companyId: string | null | undefined): Promise<void> {
    if (!companyId) return;
    const sub = await this.subscriptionFor(companyId);
    if (!sub?.seatLimit) return;
    const used = await this.seatsUsed(companyId);
    if (used >= sub.seatLimit) {
      throw new ForbiddenException(
        `All ${sub.seatLimit} user seats of this company's subscription are in use. Deactivate a user or add seats.`,
      );
    }
  }

  /** For user create/update: only a move into a seat-holding status needs a free seat. */
  async assertSeatForStatusChange(
    companyId: string | null | undefined,
    from: string | null | undefined,
    to: string | null | undefined,
    isSystemAdmin = false,
  ): Promise<void> {
    if (isSystemAdmin || !holdsSeat(to) || holdsSeat(from)) return;
    await this.assertSeatAvailable(companyId);
  }

  private companyId(): string {
    const id = TenantContext.companyId();
    if (!id)
      throw new ForbiddenException('Pick a company first: the subscription belongs to a company');
    return id;
  }

  async current(): Promise<LicenceView> {
    const companyId = this.companyId();
    this.cache.delete(companyId);
    return this.view(companyId, await this.subscriptionFor(companyId));
  }

  /** Users holding a seat, newest sign-in first. */
  async seatHolders() {
    const companyId = this.companyId();
    const rows = await TenantContext.outside(() =>
      this.users.find({
        where: { companyId, status: In(SEAT_STATUSES as any[]), isSystemAdmin: false },
        select: ['id', 'username', 'fullName', 'email', 'status', 'lastLoginAt', 'createdAt'],
        order: { lastLoginAt: { direction: 'DESC', nulls: 'LAST' } },
      }),
    );
    return rows.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      status: u.status,
      lastLoginAt: u.lastLoginAt ?? null,
      createdAt: u.createdAt,
    }));
  }

  async update(
    input: SubscriptionInput,
    user: { id?: string; username?: string } = {},
  ): Promise<LicenceView> {
    if (!TenantContext.current()?.isSystemAdmin) {
      throw new ForbiddenException('Only a system administrator can change a subscription');
    }
    const companyId = this.companyId();
    const clean = {
      plan: input.plan === undefined ? undefined : input.plan?.trim() || null,
      seatLimit:
        input.seatLimit === undefined
          ? undefined
          : input.seatLimit === null
            ? null
            : Number(input.seatLimit),
      modules:
        input.modules === undefined
          ? undefined
          : input.modules === null
            ? null
            : [...new Set(input.modules.map(String))],
      validUntil: input.validUntil === undefined ? undefined : input.validUntil || null,
      graceDays: input.graceDays === undefined ? undefined : Number(input.graceDays),
      notes: input.notes === undefined ? undefined : input.notes?.trim() || null,
    };
    const problems = subscriptionProblems(clean);
    if (problems.length) throw new BadRequestException(problems.join('; '));
    const row =
      (await this.subs.findOne({ where: { companyId } })) ??
      this.subs.create({ companyId, graceDays: 14 });
    for (const [k, v] of Object.entries(clean)) if (v !== undefined) (row as any)[k] = v;
    row.updatedBy = user.username || user.id || null;
    await this.subs.save(row);
    this.cache.delete(companyId);
    return this.view(companyId, row);
  }

  private async view(companyId: string, sub: CompanySubscription | null): Promise<LicenceView> {
    return {
      companyId,
      plan: sub?.plan ?? null,
      seatLimit: sub?.seatLimit ?? null,
      seatsUsed: await this.seatsUsed(companyId),
      modules: LICENSABLE_MODULES.map((m) => ({
        ...m,
        included: !sub?.modules || sub.modules.includes(m.code),
      })),
      allModules: !sub?.modules,
      validUntil: sub?.validUntil ?? null,
      graceDays: sub?.graceDays ?? 14,
      state: subscriptionState(sub),
      notes: sub?.notes ?? null,
      updatedAt: sub?.updatedAt ? new Date(sub.updatedAt).toISOString() : null,
      updatedBy: sub?.updatedBy ?? null,
    };
  }
}
