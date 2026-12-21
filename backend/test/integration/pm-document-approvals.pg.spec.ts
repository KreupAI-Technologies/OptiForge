import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { SegregationOfDutiesSubscriber } from '../../src/common/approvals/segregation-of-duties.subscriber';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PmDocumentEntity } from '../../src/modules/project-management/entities/pm-document.entity';
import { PmDocumentApprovalEntity } from '../../src/modules/project-management/entities/pm-document-approval.entity';
import { PmDocumentApprovalsService } from '../../src/modules/project-management/services/pm-document-approvals.service';
import { PmDesignAssetEntity } from '../../src/modules/project-management/entities/pm-design-asset.entity';
import { PmDesignAssetsService } from '../../src/modules/project-management/services/pm-design-assets.service';

/**
 * GAP-23 Projects documents: a document sent for approval moves to Under
 * Review; the sender cannot approve or reject it; another user can, and the
 * document follows the decision. Reminders e-mail and count. Design assets
 * uploaded under the same name become numbered revisions.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_c_doc_approvals_it';
const A = '00000000-0000-4000-8000-0000000000c1';
const as = <T>(user: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: user, username: user, isSystemAdmin: false }, fn);

describePg('Project document approvals', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let approvals: PmDocumentApprovalsService;
  let assets: PmDesignAssetsService;
  const mails: Array<{ to: string; subject: string }> = [];

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    ds = new DataSource({
      type: 'postgres',
      url: u.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber, SegregationOfDutiesSubscriber],
      extra: { max: 4 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    const email = {
      sendMail: async (to: string, subject: string) => {
        mails.push({ to, subject });
        return true;
      },
    };
    approvals = new PmDocumentApprovalsService(
      ds.getRepository(PmDocumentApprovalEntity),
      ds.getRepository(PmDocumentEntity),
      email as any,
    );
    assets = new PmDesignAssetsService(ds.getRepository(PmDesignAssetEntity));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('request, separation of duties, approve', async () => {
    const doc = await as('pm', () =>
      ds.getRepository(PmDocumentEntity).save({
        companyId: A,
        documentNumber: 'DOC-1',
        documentName: 'Kitchen layout',
        version: '2',
        status: 'Draft',
      } as any),
    );
    const req = await as('pm', () =>
      approvals.request({
        documentId: doc.id,
        sentToClient: 'Client',
        clientEmail: 'client@example.com',
      }),
    );
    expect(req).toMatchObject({
      status: 'Pending',
      requestedBy: 'pm',
      documentName: 'Kitchen layout',
      companyId: A,
    });
    expect(mails[0]).toMatchObject({ to: 'client@example.com' });
    expect((await ds.getRepository(PmDocumentEntity).findOneBy({ id: doc.id }))!.status).toBe(
      'Under Review',
    );

    await expect(
      as('pm', () =>
        approvals.request({ documentId: doc.id, sentToClient: 'X', clientEmail: 'x@example.com' }),
      ),
    ).rejects.toThrow(/pending/);
    await expect(as('pm', () => approvals.approve(req.id, {}))).rejects.toThrow(/cannot approve/);
    await expect(as('pm', () => approvals.reject(req.id, { comments: 'no' }))).rejects.toThrow(
      /cannot approve/,
    );
    await expect(as('qa', () => approvals.reject(req.id, {}))).rejects.toThrow(/reason/);

    const reminded = await as('pm', () => approvals.remind(req.id));
    expect(reminded.remindersSent).toBe(1);
    expect(mails).toHaveLength(2);

    const done = await as('qa', () => approvals.approve(req.id, { comments: 'ok' }));
    expect(done).toMatchObject({ status: 'Approved', decidedBy: 'qa', approvedBy: 'qa' });
    const after = await ds.getRepository(PmDocumentEntity).findOneBy({ id: doc.id });
    expect(after).toMatchObject({ status: 'Approved', approvedBy: 'qa' });
    await expect(as('qa', () => approvals.reject(req.id, { comments: 'late' }))).rejects.toThrow(
      /already Approved/,
    );
  });

  it('rejection sends the document back to draft', async () => {
    const doc = await as('pm', () =>
      ds
        .getRepository(PmDocumentEntity)
        .save({ companyId: A, documentName: 'Spec', status: 'Draft' } as any),
    );
    const req = await as('pm', () =>
      approvals.request({
        documentId: doc.id,
        sentToClient: 'Client',
        clientEmail: 'client@example.com',
      }),
    );
    const r = await as('qa', () => approvals.reject(req.id, { comments: 'Wrong dimensions' }));
    expect(r).toMatchObject({ status: 'Rejected', comments: 'Wrong dimensions' });
    expect((await ds.getRepository(PmDocumentEntity).findOneBy({ id: doc.id }))!.status).toBe(
      'Draft',
    );
  });

  it('design asset re-upload becomes the next revision', async () => {
    const P = '11111111-1111-4111-8111-111111111111';
    const v1 = await as('pm', () =>
      assets.create({ projectId: P, fileName: 'layout.dwg', category: 'drawing' }),
    );
    const v2 = await as('pm', () =>
      assets.create({ projectId: P, fileName: 'layout.dwg', category: 'drawing' }),
    );
    expect(v1.version).toBe(1);
    expect(v2).toMatchObject({ version: 2, isLatest: true, status: 'pending' });
    const list = await as('pm', () => assets.findAll(A, undefined, P));
    expect(list.find((a) => a.id === v1.id)!.isLatest).toBe(false);
  });
});
