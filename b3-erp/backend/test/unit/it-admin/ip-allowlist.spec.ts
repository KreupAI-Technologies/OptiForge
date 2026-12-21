import { ForbiddenException } from '@nestjs/common';
import {
  allowEntryProblem,
  ipAllowed,
  normaliseIp,
} from '../../../src/common/security/ip-allowlist';
import {
  entryIsLive,
  IpWhitelistService,
} from '../../../src/modules/it-admin/services/ip-whitelist.service';
import { AuthService } from '../../../src/modules/auth/auth.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

describe('IP allow-list matching', () => {
  it('validates single addresses and CIDR ranges', () => {
    expect(allowEntryProblem('10.0.0.1')).toBeNull();
    expect(allowEntryProblem('10.0.0.0/8')).toBeNull();
    expect(allowEntryProblem('2001:db8::/32')).toBeNull();
    expect(allowEntryProblem('10.0.0.0/33')).toMatch(/prefix/);
    expect(allowEntryProblem('office')).toMatch(/not an IP/);
  });

  it('matches addresses, ranges and IPv4-mapped IPv6', () => {
    expect(ipAllowed(['10.0.0.0/8'], '10.20.30.40')).toBe(true);
    expect(ipAllowed(['10.0.0.0/8'], '::ffff:10.1.1.1')).toBe(true);
    expect(ipAllowed(['203.0.113.5'], '203.0.113.6')).toBe(false);
    expect(ipAllowed(['2001:db8::/32'], '2001:db8::1')).toBe(true);
    expect(ipAllowed(['10.0.0.0/8'], undefined)).toBe(false);
    expect(normaliseIp('::ffff:127.0.0.1')).toBe('127.0.0.1');
  });

  it('counts only active, unexpired entries', () => {
    const now = new Date('2026-12-20');
    expect(entryIsLive({ status: 'Active', expiresAt: null as any }, now)).toBe(true);
    expect(entryIsLive({ status: 'Inactive', expiresAt: null as any }, now)).toBe(false);
    expect(entryIsLive({ status: 'Active', expiresAt: '2026-12-01' }, now)).toBe(false);
  });
});

describe('IpWhitelistService', () => {
  const make = (rows: any[]) => {
    const repo = {
      find: jest.fn(async () => rows),
      findOne: async ({ where: { id } }: any) => rows.find((r) => r.id === id) ?? null,
      create: (d: any) => ({ ...d }),
      save: async (d: any) => ({ id: 'new', ...d }),
      remove: async () => undefined,
      createQueryBuilder: () => ({
        update() {
          return this;
        },
        set() {
          return this;
        },
        where() {
          return this;
        },
        execute: async () => undefined,
      }),
    };
    return new IpWhitelistService(repo as any);
  };
  const asAdmin = <T>(fn: () => Promise<T>) =>
    TenantContext.run(
      { companyId: 'c1', userId: 'u', username: 'admin1', isSystemAdmin: false },
      fn,
    );

  it('allows everything while the company has no live entries', async () => {
    expect(await make([]).check('c1', '198.51.100.1')).toEqual({ allowed: true, enforced: false });
    expect(
      await make([{ id: 'a', companyId: 'c1', ipAddress: '10.0.0.0/8', status: 'Inactive' }]).check(
        'c1',
        '1.2.3.4',
      ),
    ).toEqual({ allowed: true, enforced: false });
  });

  it('enforces live entries', async () => {
    const svc = make([{ id: 'a', companyId: 'c1', ipAddress: '10.0.0.0/8', status: 'Active' }]);
    expect(await svc.check('c1', '10.9.9.9')).toEqual({ allowed: true, enforced: true });
    expect(await svc.check('c1', '198.51.100.1')).toEqual({ allowed: false, enforced: true });
  });

  it('refuses a change that would lock the editor out, and bad addresses', async () => {
    const svc = make([]);
    await expect(
      asAdmin(() => svc.create({ companyId: 'c1', ipAddress: '10.0.0.0/8' }, '198.51.100.1')),
    ).rejects.toThrow(/block your own address 198.51.100.1/);
    await expect(
      asAdmin(() => svc.create({ companyId: 'c1', ipAddress: 'nope' }, '10.0.0.1')),
    ).rejects.toThrow(/not an IP/);
    const ok = await asAdmin(() =>
      svc.create(
        { companyId: 'c1', ipAddress: '198.51.100.0/24', addedBy: 'someone' },
        '198.51.100.1',
      ),
    );
    expect(ok).toMatchObject({ type: 'Range', status: 'Active', addedBy: 'admin1' });
    const listed = make([
      { id: 'a', companyId: 'c1', ipAddress: '198.51.100.1', status: 'Active' },
      { id: 'b', companyId: 'c1', ipAddress: '10.0.0.0/8', status: 'Active' },
    ]);
    await expect(asAdmin(() => listed.remove('a', '198.51.100.1'))).rejects.toThrow(
      /block your own address/,
    );
  });
});

describe('AuthService.assertNetworkAllowed', () => {
  it('refuses a company user off the list, never a system admin, and audits the refusal', async () => {
    const audit = { log: jest.fn(async () => ({})) };
    const ip = {
      check: jest.fn(async (_c: string, addr: string) => ({
        allowed: addr === '10.0.0.1',
        enforced: true,
      })),
    };
    const svc = new AuthService(
      {} as any,
      {} as any,
      { get: (_k: string, d?: any) => d } as any,
      {} as any,
      ip as any,
      audit as any,
    );
    await expect(
      svc.assertNetworkAllowed({ id: 'u', companyId: 'c1' }, '10.0.0.1'),
    ).resolves.toBeUndefined();
    await expect(
      svc.assertNetworkAllowed({ id: 'u', companyId: 'c1' }, '198.51.100.1'),
    ).rejects.toThrow(ForbiddenException);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Blocked by IP allow-list: 198.51.100.1' }),
    );
    await expect(
      svc.assertNetworkAllowed({ id: 'a', companyId: 'c1', isSystemAdmin: true }, '198.51.100.1'),
    ).resolves.toBeUndefined();
  });
});
