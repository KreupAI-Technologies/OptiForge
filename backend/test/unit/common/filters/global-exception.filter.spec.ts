import { ArgumentsHost, BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';
import { GlobalExceptionFilter } from '../../../../src/common/filters/global-exception.filter';

function run(exception: unknown, headers: Record<string, unknown> = {}) {
  const res: any = {
    headers: {} as Record<string, string>,
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    status(code: number) {
      this.code = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  const req = { headers, url: '/api/v1/x?y=1', path: '/api/v1/x', method: 'POST' };
  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  } as unknown as ArgumentsHost;
  const filter = new GlobalExceptionFilter();
  (filter as any).logger = { error: jest.fn(), warn: jest.fn() };
  filter.catch(exception, host);
  return { status: res.code as number, body: res.body as any, headers: res.headers, filter };
}

const pgError = (code: string, message: string) => {
  const driverError = Object.assign(new Error(message), { code });
  return new QueryFailedError('INSERT INTO "secret_table" ...', [], driverError);
};

describe('GlobalExceptionFilter', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    delete process.env.EXPOSE_ERROR_DETAILS;
  });
  afterAll(() => {
    process.env = env;
  });

  it('does not send raw messages or stacks for unexpected errors', () => {
    const { status, body, filter } = run(
      new Error('relation "it_users" does not exist at /srv/app/dist/x.js'),
    );
    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
    expect(JSON.stringify(body)).not.toMatch(/it_users|\/srv\/app|stack/);
    expect((filter as any).logger.error).toHaveBeenCalled();
  });

  it('hides internals on staging too (any NODE_ENV but development)', () => {
    process.env.NODE_ENV = 'staging';
    const { body } = run(new Error('password authentication failed for user "neondb"'));
    expect(JSON.stringify(body)).not.toMatch(/neondb|stack/);
  });

  it('shows detail and stack in development', () => {
    process.env.NODE_ENV = 'development';
    const { body } = run(new Error('boom'));
    expect(body.detail).toBe('boom');
    expect(body.stack).toContain('Error: boom');
  });

  it('keeps HttpException messages and status', () => {
    const { status, body } = run(new BadRequestException(['name must be a string']));
    expect(status).toBe(400);
    expect(body.message).toEqual(['name must be a string']);
    expect(run(new NotFoundException('Invoice not found')).body.message).toBe('Invoice not found');
  });

  it.each([
    ['23505', 409],
    ['23503', 409],
    ['23502', 400],
    ['22P02', 400],
  ])('maps Postgres %s to %i without echoing SQL', (code, expected) => {
    const { status, body } = run(
      pgError(code, 'duplicate key value violates unique constraint "UQ_abc" on secret_table'),
    );
    expect(status).toBe(expected);
    expect(JSON.stringify(body)).not.toMatch(/secret_table|UQ_abc|INSERT/);
  });

  it('treats other database errors as 500 with a generic message', () => {
    const { status, body } = run(pgError('42P01', 'relation "secret_table" does not exist'));
    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
  });

  it('maps EntityNotFoundError to 404', () => {
    const { status, body } = run(new EntityNotFoundError('Invoice', { id: 1 }));
    expect(status).toBe(404);
    expect(body.message).toBe('Record not found');
  });

  it('echoes a safe correlation id and replaces an unsafe one', () => {
    const ok = run(new Error('x'), { 'x-correlation-id': 'req-123.abc' });
    expect(ok.body.correlationId).toBe('req-123.abc');
    expect(ok.headers['X-Correlation-Id']).toBe('req-123.abc');

    const bad = run(new Error('x'), { 'x-correlation-id': 'a\nFAKE LOG LINE' });
    expect(bad.body.correlationId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('names the field a not-null violation is about', () => {
    const driverError = Object.assign(new Error('null value'), {
      code: '23502',
      column: 'customerName',
    });
    const { status, body } = run(new QueryFailedError('INSERT ...', [], driverError));
    expect(status).toBe(400);
    expect(body.message).toBe('A required field is missing: customer name');
  });

  it.each([
    ['P2002', 409],
    ['P2003', 409],
    ['P2025', 404],
    ['P1001', 500],
  ])('maps Prisma %s to %i', (code, expected) => {
    const e = new Prisma.PrismaClientKnownRequestError('Invalid `prisma.secret.create()`', {
      code,
      clientVersion: 'x',
    });
    const { status, body } = run(e);
    expect(status).toBe(expected);
    expect(JSON.stringify(body)).not.toMatch(/secret/);
  });

  it('turns a Prisma body error into a 400, but not a mistake of our own', () => {
    const make = (m: string) => new Prisma.PrismaClientValidationError(m, { clientVersion: 'x' });
    const absent = run(make('Invalid `x` invocation\n\nArgument `subject_name` is missing.'));
    expect(absent.status).toBe(400);
    expect(absent.body.message).toBe('A required field is missing: subject name');
    expect(run(make('Invalid value for argument `date`: premature end of input.')).status).toBe(
      400,
    );
    expect(run(make('Unknown argument `foo`. Did you mean `bar`?')).status).toBe(500);
  });
});
