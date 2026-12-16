import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SavingsInitiative } from '../../src/modules/procurement/entities/savings-initiative.entity';
import { SavingsInitiativeService } from '../../src/modules/procurement/services/savings-initiative.service';

/**
 * Savings tracker baselines: recording baseline and current spend recalculates
 * the realized savings. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('Savings initiative baselines on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: SavingsInitiativeService;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [SavingsInitiative],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    service = new SavingsInitiativeService(ds.getRepository(SavingsInitiative));
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('stores the baseline and recalculates realized savings', async () => {
    const i = await service.create('c1', {
      title: 'Steel renegotiation',
      targetSavings: 500,
      actualSavings: 10,
    });
    const after = await service.setBaseline('c1', i.id, { baselineCost: 2000, currentCost: 1700 });
    expect(Number(after.baselineCost)).toBe(2000);
    expect(Number(after.currentCost)).toBe(1700);
    expect(Number(after.realizedSavings)).toBe(300);
    expect(Number(after.actualSavings)).toBe(300);

    const reread = await service.findOne('c1', i.id);
    expect(Number(reread.actualSavings)).toBe(300);
  });

  it('does not touch another company\'s initiative', async () => {
    const i = await service.create('c1', { title: 'Other' });
    await expect(
      service.setBaseline('c2', i.id, { baselineCost: 1, currentCost: 0 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
