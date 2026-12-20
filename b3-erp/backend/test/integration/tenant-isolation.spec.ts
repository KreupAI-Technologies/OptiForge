import {
  Body,
  Controller,
  Get,
  Headers,
  INestApplication,
  Post,
  Query,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { IsOptional, IsString } from 'class-validator';
// eslint-disable-next-line @typescript-eslint/no-var-requires
import { TenantContext, TenantInterceptor } from '../../src/common/tenancy';
import { JwtAuthGuard } from '../../src/modules/auth/guards/jwt-auth.guard';
import { UserSessionService } from '../../src/modules/it-admin/services/user-session.service';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy';
const request = require('supertest');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

class ListQuery {
  @IsOptional()
  @IsString()
  status?: string;
}

/** Mirrors the patterns used across the real controllers. */
@Controller('probe')
class ProbeController {
  @Get('by-query')
  byQuery(@Query('companyId') companyId?: string) {
    return { companyId, context: TenantContext.companyId() ?? null };
  }

  @Get('by-header')
  byHeader(@Headers('x-company-id') companyId: string) {
    return { companyId };
  }

  @Post('by-body')
  byBody(@Body() body: any) {
    return { companyId: body.companyId };
  }

  @Get('strict-dto')
  strict(@Query() q: ListQuery) {
    return q;
  }

  @Get('async')
  async later() {
    await new Promise((r) => setTimeout(r, 5));
    return { context: TenantContext.companyId() ?? null };
  }
}

describe('Tenant isolation (integration)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const token = (claims: Record<string, unknown>) =>
    `Bearer ${jwt.sign({ sub: 'u1', username: 'u', sid: 'test-session', ...claims })}`;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-tenant-integration';
    jwt = new JwtService({ secret: process.env.JWT_SECRET });
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), PassportModule],
      controllers: [ProbeController],
      providers: [
        JwtStrategy,
        { provide: UserSessionService, useValue: { isActive: async () => true } },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_INTERCEPTOR, useClass: TenantInterceptor },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => app?.close());

  it('replaces a companyId the client put in the query string', async () => {
    const res = await request(app.getHttpServer())
      .get(`/probe/by-query?companyId=${B}`)
      .set('Authorization', token({ companyId: A }))
      .expect(200);
    expect(res.body).toEqual({ companyId: A, context: A });
  });

  it('replaces the x-company-id header and body companyId', async () => {
    const h = await request(app.getHttpServer())
      .get('/probe/by-header')
      .set('Authorization', token({ companyId: A }))
      .set('x-company-id', B)
      .expect(200);
    expect(h.body.companyId).toBe(A);

    const b = await request(app.getHttpServer())
      .post('/probe/by-body')
      .set('Authorization', token({ companyId: A }))
      .send({ companyId: B })
      .expect(201);
    expect(b.body.companyId).toBe(A);
  });

  it('keeps the tenant across awaits in the handler', async () => {
    const res = await request(app.getHttpServer())
      .get('/probe/async')
      .set('Authorization', token({ companyId: A }))
      .expect(200);
    expect(res.body.context).toBe(A);
  });

  it('does not break strict query DTOs', async () => {
    await request(app.getHttpServer())
      .get('/probe/strict-dto?status=open')
      .set('Authorization', token({ companyId: A }))
      .expect(200, { status: 'open' });
  });

  it('refuses a user with no company', () => {
    return request(app.getHttpServer())
      .get('/probe/by-query')
      .set('Authorization', token({}))
      .expect(403);
  });

  it('lets a system admin choose the company with the header', async () => {
    const res = await request(app.getHttpServer())
      .get(`/probe/by-query?companyId=${A}`)
      .set('Authorization', token({ isSystemAdmin: true }))
      .set('x-company-id', B)
      .expect(200);
    expect(res.body).toEqual({ companyId: B, context: B });
  });
});
