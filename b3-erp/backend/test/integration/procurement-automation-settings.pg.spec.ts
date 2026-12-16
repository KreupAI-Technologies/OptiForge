import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { ProcurementAutomationSettings } from '../../src/modules/procurement/entities/procurement-automation-settings.entity';
import { ProcurementAutomationSettingsService } from '../../src/modules/procurement/services/procurement-automation-settings.service';

/**
 * Procurement automation configuration: one row per company, defaults until
 * saved, reset back to defaults. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('ProcurementAutomationSettingsService on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: ProcurementAutomationSettingsService;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [ProcurementAutomationSettings],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    service = new ProcurementAutomationSettingsService(ds.getRepository(ProcurementAutomationSettings));
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('returns defaults, saves per company, and resets', async () => {
    const [a, again] = await Promise.all([service.get('c1'), service.get('c1')]);
    expect(a.id).toBe(again.id);
    expect(a.confidenceThreshold).toBe(85);
    expect(a.predictiveOrdering).toBe(false);

    const saved = await service.update('c1', {
      confidenceThreshold: 70,
      learningMode: 'manual',
      predictiveOrdering: true,
      autoApproveThreshold: 5000,
    });
    expect(saved.confidenceThreshold).toBe(70);
    expect((await service.get('c1')).learningMode).toBe('manual');
    expect(Number((await service.get('c1')).autoApproveThreshold)).toBe(5000);

    // another company is untouched
    expect((await service.get('c2')).confidenceThreshold).toBe(85);

    const reset = await service.reset('c1');
    expect(reset.confidenceThreshold).toBe(85);
    expect(reset.learningMode).toBe('continuous');
    expect(await ds.getRepository(ProcurementAutomationSettings).count()).toBe(2);
  });
});
