import 'reflect-metadata';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { PendingApprovalItem } from '../../src/modules/workflow/entities/pending-approval-item.entity';
import { PendingApprovalItemService } from '../../src/modules/workflow/services/pending-approval-item.service';
import { CollaborationService } from '../../src/modules/collaboration/services/collaboration.service';
import { CollabChannel } from '../../src/modules/collaboration/entities/collab-channel.entity';

/**
 * GAP-23 Workflow + Collaboration: approvals are decided step by step by
 * someone other than the requester, and channel messages are stored with the
 * authenticated sender inside the caller's company.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'misc_workflow_collab_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';

const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: `id-${username}`, username, isSystemAdmin: false }, fn);

describePg('Workflow and collaboration actions', () => {
  jest.setTimeout(600_000);
  let admin: DataSource;
  let ds: DataSource;

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    ds = new DataSource({
      type: 'postgres',
      url: u.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
    });
    await ds.initialize();
    await ds.runMigrations();
  });

  afterAll(async () => {
    await ds?.destroy();
    await admin?.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin?.destroy();
  });

  it('advances a two-step approval, blocks self-approval and requires a rejection reason', async () => {
    const svc = new PendingApprovalItemService(ds.getRepository(PendingApprovalItem));
    const item = await svc.create(A, {
      title: 'PO 1001',
      requestedBy: 'alice',
      totalSteps: 2,
      currentStep: 1,
      status: 'pending',
    });

    await expect(as('alice', () => svc.decide(A, item.id, 'approve'))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const step1 = await as('bob', () => svc.decide(A, item.id, 'approve'));
    expect(step1.status).toBe('pending');
    expect(step1.currentStep).toBe(2);

    await expect(as('carol', () => svc.decide(A, item.id, 'reject'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const done = await as('carol', () => svc.decide(A, item.id, 'approve', 'ok'));
    expect(done.status).toBe('approved');
    expect((done.payload.history as any[]).map((h) => h.by)).toEqual(['bob', 'carol']);

    await expect(as('dave', () => svc.decide(A, item.id, 'reject', 'late'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(as('bob', () => svc.decide(B, item.id, 'approve'))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('creates channels and stores messages with the authenticated sender', async () => {
    const svc = new CollaborationService(ds);
    const channel = await as('alice', () => svc.createChannel(undefined, { name: 'Shop floor' }));
    expect(channel.companyId).toBe(A);
    await expect(
      as('bob', () => svc.createChannel(undefined, { name: 'shop FLOOR' })),
    ).rejects.toBeInstanceOf(BadRequestException);

    const msg = await as('bob', () =>
      svc.sendMessage(undefined, { channelId: channel.id, content: '  Line 2 down  ' }),
    );
    expect(msg.senderId).toBe('id-bob');
    expect(msg.senderName).toBe('bob');
    expect(msg.content).toBe('Line 2 down');

    const refreshed = await ds.getRepository(CollabChannel).findOneByOrFail({ id: channel.id });
    expect(refreshed.lastMessage).toBe('Line 2 down');
    expect(refreshed.lastMessageAt).toBeTruthy();

    const listed = await as('alice', () => svc.findMessages(undefined, channel.id));
    expect(listed).toHaveLength(1);

    await expect(
      as('eve', () => svc.sendMessage(undefined, { channelId: channel.id, content: 'hi' }), B),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      as('eve', () => svc.findMessages(undefined, channel.id), B),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
