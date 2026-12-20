import { Controller, Delete, Get, INestApplication, Patch, Post } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
// eslint-disable-next-line @typescript-eslint/no-var-requires

import { AccessGuard, AUTHENTICATED } from '../../src/common/access';
import { Permissions } from '../../src/common/decorators/permissions.decorator';
import { Public } from '../../src/common/decorators/public.decorator';
import { JwtAuthGuard } from '../../src/modules/auth/guards/jwt-auth.guard';
import { UserSessionService } from '../../src/modules/it-admin/services/user-session.service';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy';
const request = require('supertest');

@Controller('finance/journal-entries')
class JournalProbe {
  @Get()
  list() {
    return { ok: true };
  }

  @Post()
  create() {
    return { ok: true };
  }

  @Post(':id/approve')
  approve() {
    return { ok: true };
  }

  @Delete(':id')
  remove() {
    return { ok: true };
  }
}

@Controller('it-admin/users')
class UserProbe {
  @Permissions(AUTHENTICATED)
  @Patch(':id/change-password')
  changePassword() {
    return { ok: true };
  }

  @Permissions('USER_CREATE')
  @Post()
  create() {
    return { ok: true };
  }
}

@Controller('brand-new-module')
class UnmappedProbe {
  @Get()
  list() {
    return { ok: true };
  }
}

@Controller('status')
class PublicProbe {
  @Public()
  @Get()
  status() {
    return { ok: true };
  }
}

describe('Global AccessGuard (integration)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const as = (claims: Record<string, unknown>) =>
    `Bearer ${jwt.sign({ sub: 'u1', username: 'u', sid: 'test-session', ...claims })}`;
  const viewer = () => as({ permissions: ['FINANCE_VIEW'] });
  const accountant = () => as({ permissions: ['FINANCE_VIEW', 'FINANCE_CREATE'] });

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-access-integration';
    jwt = new JwtService({ secret: process.env.JWT_SECRET });
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), PassportModule],
      controllers: [JournalProbe, UserProbe, UnmappedProbe, PublicProbe],
      providers: [
        JwtStrategy,
        { provide: UserSessionService, useValue: { isActive: async () => true } },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: AccessGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    delete process.env.PERMISSIONS_MODE;
    await app?.close();
  });

  const http = () => request(app.getHttpServer());

  it('lets a viewer read but not write', async () => {
    await http().get('/finance/journal-entries').set('Authorization', viewer()).expect(200);
    await http().post('/finance/journal-entries').set('Authorization', viewer()).expect(403);
    await http().delete('/finance/journal-entries/1').set('Authorization', viewer()).expect(403);
  });

  it('needs the approve permission to approve', async () => {
    await http().post('/finance/journal-entries').set('Authorization', accountant()).expect(201);
    await http()
      .post('/finance/journal-entries/1/approve')
      .set('Authorization', accountant())
      .expect(403);
    await http()
      .post('/finance/journal-entries/1/approve')
      .set('Authorization', as({ permissions: ['FINANCE_APPROVE'] }))
      .expect(201);
  });

  it('lets system admins and wildcard holders through', async () => {
    await http()
      .delete('/finance/journal-entries/1')
      .set('Authorization', as({ isSystemAdmin: true }))
      .expect(200);
    await http()
      .delete('/finance/journal-entries/1')
      .set('Authorization', as({ permissions: ['*'] }))
      .expect(200);
  });

  it('honours explicit @Permissions, including AUTHENTICATED', async () => {
    await http()
      .patch('/it-admin/users/u1/change-password')
      .set('Authorization', as({ permissions: [] }))
      .expect(200);
    await http()
      .post('/it-admin/users')
      .set('Authorization', as({ permissions: ['ADMIN_CREATE'] }))
      .expect(403);
    await http()
      .post('/it-admin/users')
      .set('Authorization', as({ permissions: ['USER_CREATE'] }))
      .expect(201);
  });

  it('denies routes the policy does not cover', async () => {
    await http()
      .get('/brand-new-module')
      .set('Authorization', as({ permissions: ['FINANCE_VIEW'] }))
      .expect(403);
  });

  it('leaves @Public routes alone', async () => {
    await http().get('/status').expect(200);
  });

  it('only logs in audit mode', async () => {
    process.env.PERMISSIONS_MODE = 'audit';
    await http().delete('/finance/journal-entries/1').set('Authorization', viewer()).expect(200);
    delete process.env.PERMISSIONS_MODE;
  });
});
