import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../../src/modules/it-admin/entities/user.entity';
import { AccessGuard } from '../../src/common/access';
import { JwtAuthGuard } from '../../src/modules/auth/guards/jwt-auth.guard';
import { UserSessionService } from '../../src/modules/it-admin/services/user-session.service';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy';
import { NotificationController } from '../../src/modules/it-admin/controllers/notification.controller';
import { NotificationService } from '../../src/modules/it-admin/services/notification.service';
import { ReportGenerationController } from '../../src/modules/reports/report-generation.controller';
import { ReportGenerationService } from '../../src/modules/reports/services/report-generation.service';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const request = require('supertest');

describe('Self-service and read-only routes under the AccessGuard (integration)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const notifications = {
    findAll: jest.fn().mockResolvedValue([]),
    markAsRead: jest.fn().mockResolvedValue({}),
    getUnreadCount: jest.fn().mockResolvedValue(0),
    bulkDelete: jest.fn().mockResolvedValue({ affected: 0 }),
    create: jest.fn().mockResolvedValue({}),
  };
  const reports = { run: jest.fn().mockResolvedValue({ rows: [] }) };
  const as = (sub: string, claims: Record<string, unknown> = {}) =>
    `Bearer ${jwt.sign({ sub, username: sub, permissions: [], sid: 'test-session', ...claims })}`;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-access-integration';
    jwt = new JwtService({ secret: process.env.JWT_SECRET });
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), PassportModule],
      controllers: [NotificationController, ReportGenerationController],
      providers: [
        JwtStrategy,
        { provide: UserSessionService, useValue: { isActive: async () => true } },
        { provide: NotificationService, useValue: notifications },
        { provide: getRepositoryToken(User), useValue: { find: jest.fn().mockResolvedValue([]) } },
        { provide: ReportGenerationService, useValue: reports },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: AccessGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => jest.clearAllMocks());

  const http = () => request(app.getHttpServer());

  it('lets any logged-in user read and manage their own notifications', async () => {
    await http()
      .get('/it-admin/notifications/user/alice')
      .set('Authorization', as('alice'))
      .expect(200);
    expect(notifications.findAll).toHaveBeenCalledWith('alice', expect.anything());

    await http()
      .get('/it-admin/notifications/user/alice/unread-count')
      .set('Authorization', as('alice'))
      .expect(200);
    await http()
      .patch('/it-admin/notifications/n1/read')
      .set('Authorization', as('alice'))
      .send({})
      .expect(200);
    expect(notifications.markAsRead).toHaveBeenCalledWith('n1', 'alice');
  });

  it("refuses another user's notifications", async () => {
    await http()
      .get('/it-admin/notifications/user/bob')
      .set('Authorization', as('alice'))
      .expect(403);
    await http()
      .patch('/it-admin/notifications/n1/read')
      .set('Authorization', as('alice'))
      .send({ userId: 'bob' })
      .expect(403);
    await http()
      .post('/it-admin/notifications/bulk-delete')
      .set('Authorization', as('alice'))
      .send({ ids: ['n1'], userId: 'bob' })
      .expect(403);
    expect(notifications.findAll).not.toHaveBeenCalled();
    expect(notifications.markAsRead).not.toHaveBeenCalled();
    expect(notifications.bulkDelete).not.toHaveBeenCalled();
  });

  it("lets an admin read another user's notifications", async () => {
    await http()
      .get('/it-admin/notifications/user/bob')
      .set('Authorization', as('admin', { permissions: ['ADMIN_VIEW'] }))
      .expect(200);
    expect(notifications.findAll).toHaveBeenCalledWith('bob', expect.anything());
  });

  it('keeps creating notifications an admin action', async () => {
    await http()
      .post('/it-admin/notifications')
      .set('Authorization', as('alice'))
      .send({})
      .expect(403);
  });

  it('runs a saved report with view rights only', async () => {
    await http()
      .post('/reports/custom/r1/run')
      .set('Authorization', as('alice', { permissions: ['REPORTS_VIEW'] }))
      .expect(201);
    await http().post('/reports/custom/r1/run').set('Authorization', as('bob')).expect(403);
  });
});
