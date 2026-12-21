import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppDocument, AppDocumentCounter, DocumentStore } from '../../src/common/persistence';
import { InteractionsService } from '../../src/modules/crm/interactions.service';
import { GatePassService } from '../../src/modules/logistics/services/gate-pass.service';
import { RFPService } from '../../src/modules/sales/rfp.service';

/**
 * CRM interactions, gate passes and RFPs, formerly
 * in memory, on a real PostgreSQL. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

const eventBus: any = new Proxy({}, { get: () => jest.fn().mockResolvedValue(undefined) });

describePg('formerly in-memory services, part 2, on a real PostgreSQL', () => {
  let ds: DataSource;
  let store: DocumentStore;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [AppDocument, AppDocumentCounter],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    store = new DocumentStore(ds.getRepository(AppDocument), ds.getRepository(AppDocumentCounter));
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('keeps CRM interactions across restarts', async () => {
    const created = await new InteractionsService(store).create({
      type: 'call',
      subject: 'Follow-up',
    } as any);
    const again = new InteractionsService(store);
    expect((await again.findOne(created.id)).subject).toBe('Follow-up');
    expect((await again.getStatistics()).calls).toBe(1);
  });

  it('keeps gate passes and their check-out state', async () => {
    const svc = new GatePassService(store);
    const pass = await svc.createGatePass({
      type: 'returnable',
      referenceId: 'SHP-1',
      vehicleNumber: 'KA01',
      driverName: 'D',
      items: [],
      issuedBy: 'u1',
    });
    await new GatePassService(store).recordCheckOut(pass.id, 'guard-1');
    expect((await svc.getGatePass(pass.id)).status).toBe('Checked Out');
    await expect(svc.recordCheckOut(pass.id, 'guard-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('no longer seeds mock RFPs and keeps created ones', async () => {
    const svc = new RFPService(eventBus, store);
    expect(await svc.findAll()).toEqual([]);
    const rfp = await svc.create({
      title: 'Line',
      customerName: 'Acme',
      items: [],
      createdBy: 'u1',
      status: 'submitted',
    } as any);
    expect(rfp.rfpNumber).toMatch(/^RFP-\d{6}-0001$/);
    await new RFPService(eventBus, store).approve(rfp.id, 'approver', 'ok');
    expect((await svc.findOne(rfp.id)).status).toBe('approved');
  });
});
