import {
  Body,
  Controller,
  INestApplication,
  Param,
  Patch,
  Post,
  Put,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { IsOptional, IsString } from 'class-validator';
// eslint-disable-next-line @typescript-eslint/no-var-requires
import { RequestIntegrityInterceptor } from '../../src/common/request-integrity';
import { JwtAuthGuard } from '../../src/modules/auth/guards/jwt-auth.guard';
import { UserSessionService } from '../../src/modules/it-admin/services/user-session.service';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy';
const request = require('supertest');

class NotesDto {
  @IsOptional()
  @IsString()
  notes?: string;
}

@Controller('probe/records')
class ProbeController {
  @Post()
  create(@Body() body: any) {
    return body;
  }

  @Put(':id')
  update(@Param('id') _id: string, @Body() body: Partial<{ id: string; name: string }>) {
    return body;
  }

  @Post(':id/approve')
  approve(@Body('approvedBy') approvedBy: string, @Body() body: any) {
    return { approvedBy, body };
  }

  @Patch(':id/reject')
  reject(@Body() dto: NotesDto) {
    return dto;
  }
}

describe('Request integrity (integration)', () => {
  let app: INestApplication;
  let auth: string;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-integrity';
    auth = `Bearer ${new JwtService({ secret: process.env.JWT_SECRET }).sign({ sub: 'user-7', username: 'asha', sid: 'test-session' })}`;
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), PassportModule],
      controllers: [ProbeController],
      providers: [
        JwtStrategy,
        { provide: UserSessionService, useValue: { isActive: async () => true } },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_INTERCEPTOR, useClass: RequestIntegrityInterceptor },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => app?.close());
  const http = () => request(app.getHttpServer());

  it('drops server-owned fields and pins actor fields on create', async () => {
    const res = await http()
      .post('/probe/records')
      .set('Authorization', auth)
      .send({
        name: 'x',
        createdAt: '2000-01-01',
        version: 9,
        createdBy: 'someone-else',
        approverName: 'CFO',
      })
      .expect(201);
    // version is a business field on many tables; a create never records an approval.
    expect(res.body).toEqual({ name: 'x', version: 9, createdBy: 'user-7' });
  });

  it('drops an id in the body of an update', async () => {
    const res = await http()
      .put('/probe/records/1')
      .set('Authorization', auth)
      .send({ id: 'other', name: 'y' })
      .expect(200);
    expect(res.body).toEqual({ name: 'y' });
  });

  it('records the logged-in user as approver even if the client names someone else or nobody', async () => {
    const forged = await http()
      .post('/probe/records/1/approve')
      .set('Authorization', auth)
      .send({ approvedBy: 'the-cfo' })
      .expect(201);
    expect(forged.body.approvedBy).toBe('user-7');

    const omitted = await http()
      .post('/probe/records/1/approve')
      .set('Authorization', auth)
      .send({})
      .expect(201);
    expect(omitted.body.approvedBy).toBe('user-7');
  });

  it('does not add fields to a strict DTO body', async () => {
    const res = await http()
      .patch('/probe/records/1/reject')
      .set('Authorization', auth)
      .send({ notes: 'n' })
      .expect(200);
    expect(res.body).toEqual({ notes: 'n' });
  });

  it('rejects prototype-pollution keys anywhere in the body', async () => {
    await http()
      .post('/probe/records')
      .set('Authorization', auth)
      .set('Content-Type', 'application/json')
      .send('{"name":"x","meta":{"__proto__":{"isAdmin":true}}}')
      .expect(400);
  });
});
