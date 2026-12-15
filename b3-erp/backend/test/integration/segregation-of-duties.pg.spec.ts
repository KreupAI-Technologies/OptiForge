import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { Column, DataSource, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { SegregationOfDutiesSubscriber } from '../../src/common/approvals/segregation-of-duties.subscriber';
import { TenantContext } from '../../src/common/tenancy/tenant-context';

@Entity('sod_probe')
class Voucher {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar' }) status: string;
  @Column({ type: 'varchar', nullable: true }) createdBy: string | null;
  @Column({ type: 'varchar', nullable: true }) approvedBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) approvedAt: Date | null;
}

/** A user cannot approve, through save(), a record they raised. TENANT_TEST_DATABASE_URL runs it. */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;
const as = <T>(userId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: null, userId, username: userId, isSystemAdmin: false }, fn);

describePg('Separation of duties on a real PostgreSQL', () => {
  let ds: DataSource;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [Voucher],
      subscribers: [SegregationOfDutiesSubscriber],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
  });
  afterAll(async () => ds?.destroy());

  const approve = (userId: string, id: string) =>
    as(userId, async () => {
      const repo = ds.getRepository(Voucher);
      const v = await repo.findOneByOrFail({ id });
      v.status = 'approved';
      v.approvedBy = userId;
      v.approvedAt = new Date();
      return repo.save(v);
    });

  it('refuses the creator and keeps the row unapproved', async () => {
    const repo = ds.getRepository(Voucher);
    const v = await as('maker', () =>
      repo.save(repo.create({ status: 'pending', createdBy: 'maker' })),
    );
    await expect(approve('maker', v.id)).rejects.toBeInstanceOf(ForbiddenException);
    expect((await repo.findOneByOrFail({ id: v.id })).approvedBy).toBeNull();
  });

  it('lets a second user approve, and later edits by the creator still work', async () => {
    const repo = ds.getRepository(Voucher);
    const v = await as('maker', () =>
      repo.save(repo.create({ status: 'pending', createdBy: 'maker' })),
    );
    await approve('checker', v.id);
    expect((await repo.findOneByOrFail({ id: v.id })).approvedBy).toBe('checker');
    await as('maker', async () => {
      const row = await repo.findOneByOrFail({ id: v.id });
      row.status = 'archived';
      await repo.save(row);
    });
    expect((await repo.findOneByOrFail({ id: v.id })).status).toBe('archived');
  });
});
