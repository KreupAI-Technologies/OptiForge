import 'reflect-metadata';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { User } from '../../src/modules/it-admin/entities/user.entity';
import { UserService } from '../../src/modules/it-admin/services/user.service';

/**
 * Checks the failed-login counter against a real PostgreSQL: concurrent wrong
 * passwords must all count. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('login lockout on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: UserService;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [path.join(__dirname, '../../src/modules/{it-admin,user}/entities/*.entity.ts')],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    service = new UserService(ds.getRepository(User), {} as any, {} as any, {} as any, {} as any);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  async function newUser(): Promise<User> {
    const suffix = Math.random().toString(36).slice(2, 10);
    return ds.getRepository(User).save(
      ds.getRepository(User).create({
        username: `u_${suffix}`,
        email: `${suffix}@example.test`,
        firstName: 'T',
        lastName: 'U',
        fullName: 'T U',
        passwordHash: 'x',
      } as any) as unknown as User,
    );
  }

  it('counts every concurrent failure', async () => {
    const user = await newUser();
    await Promise.all(Array.from({ length: 4 }, () => service.recordFailedLogin(user, 10, 15)));
    const row = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(row.failedLoginAttempts).toBe(4);
    expect(row.lockedUntil).toBeNull();
  });

  it('locks exactly once when concurrent failures cross the limit', async () => {
    const user = await newUser();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => service.recordFailedLogin(user, 5, 15)),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    const row = await ds.getRepository(User).findOneByOrFail({ id: user.id });
    expect(row.failedLoginAttempts).toBe(0);
    expect(row.lockedUntil!.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
  });
});
