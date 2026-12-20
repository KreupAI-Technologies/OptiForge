import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { UserSession, SessionStatus } from '../entities/user-session.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import * as crypto from 'crypto';

/** Who is signing in, as the login request saw them. */
export interface SessionClient {
  ip?: string | null;
  userAgent?: string | null;
}

/** How long a "session is still active" answer is reused before the database is asked again. */
export function sessionCheckCacheMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.SESSION_CHECK_CACHE_MS);
  return Number.isFinite(n) && n >= 0 ? n : 30_000;
}

/**
 * A refresh token presented again within this window after it was rotated is
 * a race between two tabs, not a replay: both share the cookie jar.
 */
const REFRESH_GRACE_MS = 30_000;

export const hashToken = (value: string): string =>
  crypto.createHash('sha256').update(value).digest('hex');

export const newTokenId = (): string => crypto.randomBytes(32).toString('hex');

/** Rough device / browser / OS from a user-agent string, for the session console. */
export function describeUserAgent(ua?: string | null): { device: string; browser: string; os: string } {
  const s = ua ?? '';
  const device = /iPad|Tablet/i.test(s) ? 'Tablet' : /Mobi|Android|iPhone/i.test(s) ? 'Mobile' : 'Desktop';
  const browser = /Edg\//.test(s)
    ? 'Edge'
    : /OPR\//.test(s)
      ? 'Opera'
      : /Chrome\//.test(s)
        ? 'Chrome'
        : /Firefox\//.test(s)
          ? 'Firefox'
          : /Safari\//.test(s)
            ? 'Safari'
            : 'Other';
  const os = /Windows/.test(s)
    ? 'Windows'
    : /Android/.test(s)
      ? 'Android'
      : /iPhone|iPad|iOS/.test(s)
        ? 'iOS'
        : /Mac OS X|Macintosh/.test(s)
          ? 'macOS'
          : /Linux/.test(s)
            ? 'Linux'
            : 'Other';
  return { device, browser, os };
}

/**
 * Sign-in sessions (it_user_sessions). Every login opens one; its id (`sid`)
 * travels in the access and refresh tokens. An API call is accepted only while
 * its session is Active, so logging out, an administrator ending a session, a
 * password change or deactivating the account takes effect at once (within
 * SESSION_CHECK_CACHE_MS), not when the token happens to expire.
 *
 * The session row keeps only a hash of the current refresh token id. Each
 * refresh rotates it; presenting an older one (outside a short grace window for
 * two tabs refreshing together) means the token was copied, and the session is
 * ended.
 */
@Injectable()
export class UserSessionService {
  private readonly activeCache = new Map<string, { userId: string; active: boolean; until: number }>();

  constructor(
    @InjectRepository(UserSession)
    private readonly repository: Repository<UserSession>,
  ) {}

  // --- sign-in lifecycle (used by AuthService and JwtStrategy) ---

  /** Opens a session for a login; `sid` and `jti` are the ids placed in the tokens. */
  async start(
    userId: string,
    ids: { sid: string; jti: string },
    expiresAt: Date,
    client: SessionClient = {},
  ): Promise<UserSession> {
    const ua = client.userAgent?.slice(0, 1000) ?? null;
    const now = new Date();
    return this.repository.save(
      this.repository.create({
        userId,
        sessionToken: ids.sid,
        refreshToken: hashToken(ids.jti),
        status: SessionStatus.ACTIVE,
        ipAddress: (client.ip ?? 'unknown').slice(0, 50),
        userAgent: ua as string,
        ...describeUserAgent(ua),
        expiresAt,
        lastActivityAt: now,
        metadata: { recentRefresh: [] },
      }),
    );
  }

  /**
   * Swaps the session's refresh token id for a new one and returns it.
   * 401 when the session is gone, ended, expired or belongs to someone else;
   * a reused old refresh token also ends the session.
   */
  async rotate(sid: string, userId: string, jti: string, expiresAt?: Date): Promise<string> {
    const outcome = await this.repository.manager.transaction(async (em) => {
      const s = await em.findOne(UserSession, {
        where: { sessionToken: sid },
        lock: { mode: 'pessimistic_write' },
      });
      const now = new Date();
      if (!s || s.userId !== userId || s.status !== SessionStatus.ACTIVE || s.expiresAt <= now) {
        return { ok: false as const };
      }
      const presented = hashToken(jti);
      const recent: Array<{ h: string; at: number }> = (s.metadata?.recentRefresh ?? []).filter(
        (r: { h: string; at: number }) => now.getTime() - r.at < REFRESH_GRACE_MS,
      );
      if (s.refreshToken !== presented && !recent.some((r) => r.h === presented)) {
        s.status = SessionStatus.TERMINATED;
        s.terminatedAt = now;
        s.terminatedBy = 'system';
        s.terminationReason = 'A refresh token was used twice; the session was ended in case it was copied';
        await em.save(s);
        return { ok: false as const };
      }
      const next = newTokenId();
      s.metadata = {
        ...(s.metadata ?? {}),
        recentRefresh: [...recent, { h: s.refreshToken, at: now.getTime() }].slice(-5),
      };
      s.refreshToken = hashToken(next);
      s.lastActivityAt = now;
      s.requestCount = (s.requestCount ?? 0) + 1;
      if (expiresAt) s.expiresAt = expiresAt;
      await em.save(s);
      return { ok: true as const, next };
    });
    if (!outcome.ok) {
      this.activeCache.delete(sid);
      throw new UnauthorizedException('Your session has ended. Please sign in again.');
    }
    return outcome.next;
  }

  /** Whether an access token's session is still Active (cached briefly). */
  async isActive(sid: string, userId: string): Promise<boolean> {
    const now = Date.now();
    const hit = this.activeCache.get(sid);
    if (hit && hit.until > now) return hit.active && hit.userId === userId;
    const s = await this.repository.findOne({ where: { sessionToken: sid } });
    const active =
      !!s && s.userId === userId && s.status === SessionStatus.ACTIVE && s.expiresAt > new Date();
    const ttl = sessionCheckCacheMs();
    if (ttl > 0) {
      if (this.activeCache.size > 10_000) this.activeCache.clear();
      this.activeCache.set(sid, { userId, active, until: now + ttl });
    }
    return active;
  }

  /** Ends the session named by a token's `sid` (sign-out). */
  async endBySid(sid: string): Promise<void> {
    await this.repository.update(
      { sessionToken: sid, status: SessionStatus.ACTIVE },
      { status: SessionStatus.LOGGED_OUT, loggedOutAt: new Date() },
    );
    this.activeCache.delete(sid);
  }

  /**
   * Ends every Active session of a user, except `keepSid` (the caller's own,
   * when they changed their own password). Returns how many were ended.
   */
  async endAllForUser(userId: string, reason: string, by: string, keepSid?: string | null): Promise<number> {
    const sessions = await this.repository.find({ where: { userId, status: SessionStatus.ACTIVE } });
    let n = 0;
    for (const s of sessions) {
      if (keepSid && s.sessionToken === keepSid) continue;
      await this.repository.update(
        { id: s.id, status: SessionStatus.ACTIVE },
        { status: SessionStatus.TERMINATED, terminatedAt: new Date(), terminatedBy: by, terminationReason: reason },
      );
      this.activeCache.delete(s.sessionToken);
      n++;
    }
    return n;
  }

  // --- administration console (it-admin/sessions), limited to the caller's company ---

  private scoped(alias = 'session') {
    const q = this.repository.createQueryBuilder(alias).innerJoinAndSelect(`${alias}.user`, 'user');
    const companyId = TenantContext.companyId();
    if (companyId) q.andWhere('user.companyId = :companyId', { companyId });
    return q;
  }

  /** A session of the caller's company, or 404. */
  private async load(id: string): Promise<UserSession> {
    const s = await this.scoped().andWhere('session.id = :id', { id }).getOne();
    if (!s) throw new NotFoundException('Session not found');
    return s;
  }

  async getActiveSessions(userId: string): Promise<UserSession[]> {
    return this.scoped()
      .andWhere('session.userId = :userId', { userId })
      .andWhere('session.status = :status', { status: SessionStatus.ACTIVE })
      .orderBy('session.createdAt', 'DESC')
      .getMany();
  }

  /** Sessions of the caller's company for the console (Active by default), newest activity first. */
  async listAllActiveSessions(filters?: { status?: string; device?: string }): Promise<UserSession[]> {
    const query = this.scoped()
      .andWhere('session.status = :status', { status: filters?.status || SessionStatus.ACTIVE })
      .orderBy('session.lastActivityAt', 'DESC', 'NULLS LAST')
      .take(1000);
    if (filters?.device) {
      query.andWhere('LOWER(session.device) = LOWER(:device)', { device: filters.device });
    }
    return query.getMany();
  }

  async getGlobalStatistics(): Promise<{
    totalSessions: number;
    activeSessions: number;
    uniqueUsers: number;
    mobileDevices: number;
    byStatus: Record<string, number>;
  }> {
    const active = await this.listAllActiveSessions();
    const uniqueUsers = new Set(active.map((s) => s.userId)).size;
    const mobileDevices = active.filter((s) => {
      const d = (s.device || '').toLowerCase();
      return d === 'mobile' || d === 'tablet';
    }).length;
    const byStatusRaw = await this.scoped()
      .select('session.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('session.status')
      .getRawMany();
    const byStatus: Record<string, number> = {};
    for (const row of byStatusRaw) byStatus[row.status] = parseInt(row.count, 10);
    return { totalSessions: active.length, activeSessions: active.length, uniqueUsers, mobileDevices, byStatus };
  }

  async terminateSession(sessionId: string, terminatedBy: string, reason: string): Promise<void> {
    const s = await this.load(sessionId);
    await this.repository.update(
      { id: s.id, status: SessionStatus.ACTIVE },
      {
        status: SessionStatus.TERMINATED,
        terminatedAt: new Date(),
        terminatedBy,
        terminationReason: reason || 'Ended by an administrator',
      },
    );
    this.activeCache.delete(s.sessionToken);
  }

  async terminateAllUserSessions(userId: string, terminatedBy: string, reason: string): Promise<number> {
    const sessions = await this.getActiveSessions(userId);
    for (const s of sessions) {
      await this.terminateSession(s.id, terminatedBy, reason);
    }
    return sessions.length;
  }

  async cleanExpiredSessions(): Promise<number> {
    const res = await this.repository.update(
      { status: SessionStatus.ACTIVE, expiresAt: LessThan(new Date()) },
      { status: SessionStatus.EXPIRED },
    );
    return res.affected ?? 0;
  }

  async getSessionStatistics(userId?: string): Promise<{ total: number; active: number; byStatus: unknown[] }> {
    const base = () => {
      const q = this.scoped();
      if (userId) q.andWhere('session.userId = :userId', { userId });
      return q;
    };
    const total = await base().getCount();
    const active = await base().andWhere('session.status = :status', { status: SessionStatus.ACTIVE }).getCount();
    const byStatus = await base()
      .select('session.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('session.status')
      .getRawMany();
    return { total, active, byStatus };
  }
}
