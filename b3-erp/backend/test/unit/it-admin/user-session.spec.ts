import { UnauthorizedException } from '@nestjs/common';
import {
  UserSessionService,
  describeUserAgent,
  hashToken,
} from '../../../src/modules/it-admin/services/user-session.service';
import { SessionStatus } from '../../../src/modules/it-admin/entities/user-session.entity';

/** In-memory it_user_sessions: enough of a repository for the session lifecycle. */
function fakeRepo() {
  const rows: any[] = [];
  const match = (r: any, where: any) => Object.entries(where).every(([k, v]) => r[k] === v);
  const repo: any = {
    rows,
    create: (x: any) => ({ ...x }),
    save: async (x: any) => {
      const i = rows.findIndex((r) => r === x || (x.id && r.id === x.id));
      if (i < 0) rows.push({ id: `id-${rows.length + 1}`, requestCount: 0, ...x });
      else rows[i] = { ...rows[i], ...x };
      return x;
    },
    findOne: async (a: any, b?: any) => {
      const { where } = typeof a === 'function' ? b : a;
      const r = rows.find((row) => match(row, where));
      return r ? { ...r } : null;
    },
    find: async ({ where }: any) => rows.filter((row) => match(row, where)).map((r) => ({ ...r })),
    update: async (where: any, patch: any) => {
      let affected = 0;
      for (const r of rows) if (match(r, where)) { Object.assign(r, patch); affected++; }
      return { affected };
    },
  };
  repo.manager = { transaction: (fn: any) => fn(repo) };
  return repo;
}

const later = () => new Date(Date.now() + 3_600_000);

describe('sign-in sessions', () => {
  let repo: ReturnType<typeof fakeRepo>;
  let svc: UserSessionService;
  beforeEach(async () => {
    process.env.SESSION_CHECK_CACHE_MS = '0';
    repo = fakeRepo();
    svc = new UserSessionService(repo as any);
    await svc.start('u1', { sid: 's1', jti: 'j1' }, later(), { ip: '10.0.0.1', userAgent: 'Mozilla/5.0 (iPhone) Safari/604.1' });
  });
  afterAll(() => delete process.env.SESSION_CHECK_CACHE_MS);

  it('records the session with only a hash of the refresh token id', async () => {
    expect(repo.rows[0]).toMatchObject({ userId: 'u1', sessionToken: 's1', refreshToken: hashToken('j1'), status: SessionStatus.ACTIVE, device: 'Mobile', os: 'iOS' });
    await expect(svc.isActive('s1', 'u1')).resolves.toBe(true);
    await expect(svc.isActive('s1', 'someone-else')).resolves.toBe(false);
  });

  it('rotates the refresh token id, and a two-tab race within the grace window still works', async () => {
    const j2 = await svc.rotate('s1', 'u1', 'j1');
    expect(repo.rows[0].refreshToken).toBe(hashToken(j2));
    // the other tab refreshes with the same old cookie a moment later
    await expect(svc.rotate('s1', 'u1', 'j1')).resolves.toEqual(expect.any(String));
    expect(repo.rows[0].status).toBe(SessionStatus.ACTIVE);
  });

  it('ends the session when an old refresh token is replayed', async () => {
    await svc.rotate('s1', 'u1', 'j1');
    await expect(svc.rotate('s1', 'u1', 'never-issued')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repo.rows[0].status).toBe(SessionStatus.TERMINATED);
    await expect(svc.isActive('s1', 'u1')).resolves.toBe(false);
  });

  it('sign-out and account changes end sessions; the caller may keep their own', async () => {
    await svc.start('u1', { sid: 's2', jti: 'k1' }, later());
    expect(await svc.endAllForUser('u1', 'Password changed', 'u1', 's2')).toBe(1);
    await expect(svc.isActive('s1', 'u1')).resolves.toBe(false);
    await expect(svc.isActive('s2', 'u1')).resolves.toBe(true);
    await svc.endBySid('s2');
    await expect(svc.isActive('s2', 'u1')).resolves.toBe(false);
    await expect(svc.rotate('s2', 'u1', 'k1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('an expired session is not active', async () => {
    repo.rows[0].expiresAt = new Date(Date.now() - 1000);
    await expect(svc.isActive('s1', 'u1')).resolves.toBe(false);
    await expect(svc.rotate('s1', 'u1', 'j1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('describes common user agents', () => {
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/120 Safari/537')).toEqual({ device: 'Desktop', browser: 'Chrome', os: 'Windows' });
  });
});
