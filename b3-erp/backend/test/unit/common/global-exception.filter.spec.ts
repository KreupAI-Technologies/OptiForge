import { BadRequestException, HttpStatus, NotFoundException } from '@nestjs/common';
import { GlobalExceptionFilter } from '../../../src/common/filters/global-exception.filter';

describe('GlobalExceptionFilter', () => {
  const filter = new GlobalExceptionFilter();
  (filter as any).logger = { error: jest.fn(), warn: jest.fn() };

  const run = (exception: unknown, headers: Record<string, string> = {}) => {
    const json = jest.fn((_body: any) => undefined);
    const status = jest.fn((_code: number) => ({ json }));
    const host: any = {
      switchToHttp: () => ({
        getResponse: () => ({ status, setHeader: jest.fn() }),
        getRequest: () => ({ url: '/api/v1/x', path: '/api/v1/x', method: 'POST', headers }),
      }),
    };
    filter.catch(exception, host);
    return { status: status.mock.calls[0][0], body: json.mock.calls[0][0] };
  };

  it('keeps the status and message of an HttpException', () => {
    const { status, body } = run(new NotFoundException('Item 9 not found'));
    expect(status).toBe(HttpStatus.NOT_FOUND);
    expect(body).toMatchObject({
      statusCode: 404,
      message: 'Item 9 not found',
      path: '/api/v1/x',
      method: 'POST',
    });
    expect(body.correlationId).toEqual(expect.any(String));
  });

  it('passes through validation messages and reuses the caller correlation id', () => {
    const { body } = run(new BadRequestException(['qty must be positive']), {
      'x-correlation-id': 'abc',
    });
    expect(body.message).toEqual(['qty must be positive']);
    expect(body.correlationId).toBe('abc');
    expect(body.statusCode).toBe(400);
  });

  it('handles an HttpException with a string body', () => {
    const { status, body } = run(
      new (class extends BadRequestException {
        getResponse() {
          return 'plain';
        }
      })(),
    );
    expect(status).toBe(400);
    expect(body.message).toBe('plain');
  });

  it('turns unknown errors into a 500', () => {
    expect(run(new Error('boom')).status).toBe(500);
    expect(run({ weird: true }).status).toBe(500);
  });
});
