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
import { signTestToken, testSessionProviders } from '../utils/test-sessions';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy';
import { ReportGenerationController } from '../../src/modules/reports/report-generation.controller';
import { ReportGenerationService } from '../../src/modules/reports/services/report-generation.service';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const request = require('supertest');

describe('Read-only routes under the AccessGuard (integration)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const reports = { run: jest.fn().mockResolvedValue({ rows: [] }) };
  const as = (sub: string, claims: Record<string, unknown> = {}) =>
    `Bearer ${signTestToken(jwt, { sub, username: sub, permissions: [], ...claims })}`;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-access-integration';
    jwt = new JwtService({ secret: process.env.JWT_SECRET });
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), PassportModule],
      controllers: [ReportGenerationController],
      providers: [
        JwtStrategy,
        ...testSessionProviders(),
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

  it('runs a saved report with view rights only', async () => {
    await http()
      .post('/reports/custom/r1/run')
      .set('Authorization', as('alice', { permissions: ['REPORTS_VIEW'] }))
      .expect(201);
    await http().post('/reports/custom/r1/run').set('Authorization', as('bob')).expect(403);
  });
});
