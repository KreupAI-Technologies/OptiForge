import {
  fingerprintOf,
  normaliseMessage,
  partsOf,
  topFrame,
} from '../../../src/modules/it-admin/services/error-grouping';
import {
  captureError,
  setErrorSink,
  CapturedError,
} from '../../../src/common/errors/error-capture';

describe('error grouping', () => {
  it('takes ids, numbers and quoted values out of messages', () => {
    expect(
      normaliseMessage(
        'Order 1234 for "ACME Ltd" not found (id 6f1c2a9e-1b2c-4d5e-8f90-1234567890ab)',
      ),
    ).toBe('Order <n> for <str> not found (id <id>)');
  });

  it('finds the first frame in our own code', () => {
    const stack = [
      'Error: boom',
      '    at Object.query (/app/node_modules/pg/lib/client.js:10:5)',
      '    at OrderService.create (/app/dist/modules/sales/order.service.js:120:17)',
      '    at node:internal/process/task_queues:95:5',
    ].join('\n');
    expect(topFrame(stack)).toBe('OrderService.create (modules/sales/order.service.js');
  });

  it('same error on the same route groups together; another route does not', () => {
    const a = fingerprintOf(
      'http',
      '/api/v1/orders/:id',
      partsOf(new TypeError('Cannot read id of 42')),
    );
    const b = fingerprintOf(
      'http',
      '/api/v1/orders/:id',
      partsOf(new TypeError('Cannot read id of 77')),
    );
    const c = fingerprintOf(
      'http',
      '/api/v1/items/:id',
      partsOf(new TypeError('Cannot read id of 77')),
    );
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('handles non-Error throws', () => {
    expect(partsOf('plain')).toEqual({ name: 'Error', message: 'plain' });
    expect(partsOf({ code: 1 })).toMatchObject({ name: 'NonError', message: '{"code":1}' });
  });

  it('buffers errors captured before the tracker starts, then replays them', () => {
    setErrorSink(null);
    captureError({ source: 'http', error: new Error('early'), route: '/x' });
    const seen: CapturedError[] = [];
    setErrorSink((e) => seen.push(e));
    captureError({ source: 'job', error: new Error('late'), route: 'q/j' });
    expect(seen.map((e) => (e.error as Error).message)).toEqual(['early', 'late']);
    expect(seen[0].at).toBeInstanceOf(Date);
    setErrorSink(() => {
      throw new Error('sink broke');
    });
    expect(() => captureError({ source: 'http', error: 'x' })).not.toThrow();
    setErrorSink(null);
  });
});
