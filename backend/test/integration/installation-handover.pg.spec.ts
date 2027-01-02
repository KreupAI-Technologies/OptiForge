import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project } from '../../src/modules/project/entities/project.entity';
import { HandoverCertificate } from '../../src/modules/project-management/entities/handover-certificate.entity';
import {
  InstallationTask,
  InstallationStatus,
} from '../../src/modules/project-management/entities/installation-task.entity';
import { HandoverChecklistStep } from '../../src/modules/project-management/entities/handover-checklist-step.entity';
import { ToolDeployment } from '../../src/modules/project-management/entities/tool-deployment.entity';
import { InstallationTool } from '../../src/modules/project-management/entities/installation-tool.entity';
import { SiteIssueEntity } from '../../src/modules/project-management/entities/site-issue.entity';
import { ProjectTask } from '../../src/modules/project-management/entities/project-task.entity';
import { Invoice } from '../../src/modules/finance/entities/invoice.entity';
import { ProjectClosureService } from '../../src/modules/project-management/services/project-closure.service';
import { ClientApprovalService } from '../../src/modules/project-management/services/client-approval.service';
import { PmDesignAssetEntity } from '../../src/modules/project-management/entities/pm-design-asset.entity';
import { ExternalApproval } from '../../src/modules/project/entities/external-approval.entity';
import { ToolManagementService } from '../../src/modules/project-management/services/tool-management.service';

/**
 * GAP-23 Projects installation: the handover certificate is gated on clean
 * installation (tasks done, site issues closed, tools back), the client signs
 * it, and the project closes only after sign-off.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_d_install_handover_it';
const A = '00000000-0000-4000-8000-0000000000d5';
const as = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'u1', username: 'pm', isSystemAdmin: false }, fn);

describePg('Installation handover and closure', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let closure: ProjectClosureService;
  let tools: ToolManagementService;
  let client: ClientApprovalService;
  const sendMail = jest.fn().mockResolvedValue(true);
  const createNotification = jest.fn().mockResolvedValue({});
  let projectId: string;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
      A,
      'Company A',
      A,
    ]);
    closure = new ProjectClosureService(
      ds.getRepository(HandoverCertificate),
      ds.getRepository(InstallationTask),
      ds.getRepository(Project),
      ds.getRepository(SiteIssueEntity),
      ds.getRepository(ProjectTask),
      ds.getRepository(Invoice),
      ds.getRepository(ToolDeployment),
      ds.getRepository(HandoverChecklistStep),
    );
    tools = new ToolManagementService(
      ds.getRepository(ToolDeployment),
      ds.getRepository(InstallationTool),
    );
    client = new ClientApprovalService(
      ds.getRepository(ExternalApproval),
      ds.getRepository(Project),
      ds.getRepository(PmDesignAssetEntity),
      ds.getRepository(HandoverCertificate),
      closure,
      {} as any,
      { sendMail } as any,
      { createNotification } as any,
    );
    projectId = (await as(() => ds.getRepository(Project).save({ name: 'Harbour Grill' } as any)))
      .id;
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('gates handover, takes the client sign-off and closes the project', async () => {
    const task = await as(() =>
      ds.getRepository(InstallationTask).save({
        projectId,
        taskName: 'Final Inspection',
        status: InstallationStatus.IN_PROGRESS,
      } as any),
    );
    const issue = await as(() =>
      ds
        .getRepository(SiteIssueEntity)
        .save({ projectId, issueTitle: 'Door gap', status: 'Open' } as any),
    );
    await as(() => tools.createTool({ code: 'DRILL-1', name: 'Drill' }));
    const dep = await as(() => tools.issueToolToSite('DRILL-1', projectId));
    for (const [stepNo, title] of [
      [3, 'Final Approval Obtained'],
      [7, 'Client Signature Captured'],
      [8, 'Project Closed'],
    ] as const) {
      await as(() =>
        ds
          .getRepository(HandoverChecklistStep)
          .save({ projectId, stepNo, title, status: 'pending' } as any),
      );
    }

    const open = (st: any) => Object.fromEntries(st.openItems.map((i: any) => [i.key, i.open]));
    let status = await as(() => closure.getProjectClosureStatus(projectId));
    expect(status.handoverReady).toBe(false);
    expect(open(status)).toMatchObject({ installation: 1, snags: 1, tools: 1 });
    await expect(as(() => closure.initiateHandover(projectId))).rejects.toThrow(
      /1 tools still on site/,
    );

    await as(() =>
      ds
        .getRepository(InstallationTask)
        .update(task.id, { status: InstallationStatus.DONE, progress: 100 }),
    );
    await as(() => ds.getRepository(SiteIssueEntity).update(issue.id, { status: 'Resolved' }));
    await as(() => tools.returnToolFromSite(dep.id, {}));
    status = await as(() => closure.getProjectClosureStatus(projectId));
    expect(status.handoverReady).toBe(true);

    const cert = await as(() => closure.initiateHandover(projectId));
    expect(cert.status).toBe('pending');
    expect((await as(() => closure.initiateHandover(projectId))).id).toBe(cert.id); // idempotent

    await expect(as(() => closure.recordClosureFeedback(projectId, { rating: 5 }))).rejects.toThrow(
      /must sign/,
    );
    // The client opens the link without an account.
    expect(await client.openHandover(cert.id)).toMatchObject({
      company: 'Company A',
      projectName: 'Harbour Grill',
      status: 'pending',
    });
    const signatureData = 'data:image/png;base64,AAAA';
    await client.signHandover(cert.id, {
      signatory: 'Anita Rao',
      title: 'Head Chef',
      signatureData,
    });
    expect(await as(() => closure.getCertificate(projectId))).toMatchObject({
      status: 'signed',
      clientSignatory: 'Anita Rao',
      signatoryTitle: 'Head Chef',
      signatureData,
    });
    await expect(as(() => closure.signHandover(cert.id, 'X Y', 'Z Z'))).rejects.toThrow(
      /already signed/,
    );
    expect((await as(() => closure.getProjectClosureStatus(projectId))).projectStatus).toBe(
      'completed',
    );

    await as(() =>
      closure.recordClosureFeedback(projectId, { rating: 4, feedback: 'Smooth install' }),
    );
    expect(await as(() => closure.getCertificate(projectId))).toMatchObject({
      closureRating: 4,
      closureFeedback: 'Smooth install',
    });
    const steps = await as(() =>
      ds.getRepository(HandoverChecklistStep).find({ where: { projectId } }),
    );
    expect(steps.every((s) => s.status === 'completed')).toBe(true);
  });

  it('lets a client answer a drawing once, by link, until it expires', async () => {
    const drawing = await as(() =>
      ds.getRepository(PmDesignAssetEntity).save({ projectId, fileName: 'layout.pdf' } as any),
    );
    const token = (link: string) => link.split('/').pop()!;
    const sent = await as(() => client.request(projectId, drawing.id, 'client@example.org'));
    expect(sent.emailSent).toBe(true);
    expect(sendMail.mock.calls[0][0]).toBe('client@example.org');
    expect(sendMail.mock.calls[0][2]).toContain(sent.link);
    expect(JSON.stringify(await as(() => client.listForProject(projectId)))).not.toContain(
      token(sent.link),
    );

    await expect(client.open('nope')).rejects.toThrow(/not valid/);
    expect(await client.open(token(sent.link))).toMatchObject({
      company: 'Company A',
      fileName: 'layout.pdf',
      expired: false,
    });
    await expect(
      client.answer(token(sent.link), { status: 'REJECTED', signatory: 'Anita Rao' }),
    ).rejects.toThrow(/what should change/);
    await client.answer(token(sent.link), {
      status: 'REJECTED',
      signatory: 'Anita Rao',
      comments: 'Move the hood',
    });
    expect(createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', message: 'Anita Rao: layout.pdf - Move the hood' }),
    );
    await expect(
      client.answer(token(sent.link), { status: 'APPROVED', signatory: 'X' }),
    ).rejects.toThrow(/already answered/);

    const old = await as(() => client.request(projectId, drawing.id, 'client@example.org'));
    await ds.query(`UPDATE external_approvals SET "expiresAt" = '2020-01-01' WHERE id = $1`, [
      old.id,
    ]);
    expect(await client.open(token(old.link))).toMatchObject({ expired: true });
    await expect(
      client.answer(token(old.link), { status: 'APPROVED', signatory: 'X' }),
    ).rejects.toThrow(/expired/);
  });
});
