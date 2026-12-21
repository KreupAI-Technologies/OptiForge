import { BadRequestException } from '@nestjs/common';
import {
  PrismaBodyPipe,
  formatTimeOfDay,
  validatePrismaBody,
} from '../../../src/common/validation/prisma-body.pipe';
import {
  MAX_DEPTH,
  UntypedBodyPipe,
  sanitizeUntypedBody,
} from '../../../src/common/validation/untyped-body.pipe';

describe('PrismaBodyPipe', () => {
  it('keeps scalar fields and drops ids, timestamps, relations and unknown keys', () => {
    const out = validatePrismaBody('Department', {
      id: 'attacker-chosen',
      name: 'Assembly',
      companyId: 'c1',
      branchId: 'b1',
      isActive: 'false',
      createdAt: '2000-01-01',
      updatedAt: '2000-01-01',
      company: { connect: { id: 'other-company' } },
      employees: { create: [{ name: 'x' }] },
      notAField: 1,
    });
    expect(out).toEqual({ name: 'Assembly', companyId: 'c1', branchId: 'b1', isActive: false });
  });

  it('accepts the client accessor name of a model', () => {
    expect(new PrismaBodyPipe('department').transform({ name: 'A' })).toEqual({ name: 'A' });
  });

  it('refuses wrong types with a 400 listing every problem', () => {
    try {
      validatePrismaBody('Department', { name: { $gt: '' }, isActive: 'maybe' });
      fail('expected a 400');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      expect((e as BadRequestException).getResponse()).toMatchObject({
        message: ['name must be text', 'isActive must be true or false'],
      });
    }
  });

  it('refuses null for a required field but allows it for an optional one', () => {
    expect(validatePrismaBody('Department', { branchId: null })).toEqual({ branchId: null });
    expect(() => validatePrismaBody('Department', { name: null })).toThrow(BadRequestException);
  });

  it('turns numeric strings and date-only strings into what Prisma expects', () => {
    const out = validatePrismaBody('Holiday', { date: '2027-01-26', name: 'Republic Day' });
    expect(out.date).toBeInstanceOf(Date);
    expect((out.date as Date).toISOString()).toBe('2027-01-26T00:00:00.000Z');
  });

  it('validates child rows against their own model', () => {
    const out = validatePrismaBody(
      'SalesInvoice',
      {
        items: [{ id: 'x', description: 'Hob', quantity: '2', invoice: { connect: { id: 'y' } } }],
      },
      { children: { items: 'SalesInvoiceItem' } },
    );
    expect((out.items as any[])[0]).not.toHaveProperty('invoice');
    expect((out.items as any[])[0]).not.toHaveProperty('id');
  });

  it('fails at startup for an unknown model', () => {
    expect(() => new PrismaBodyPipe('NoSuchModel')).toThrow(/unknown Prisma model/);
  });
});

describe('PrismaBodyPipe time-of-day fields', () => {
  it('turns HH:MM into the Date Prisma writes to a time column, and back', () => {
    const out = validatePrismaBody('Shift', {
      code: 'G',
      name: 'General',
      startTime: '09:30',
      endTime: '18:00:15',
    });
    expect(out.startTime).toEqual(new Date('1970-01-01T09:30:00Z'));
    expect(formatTimeOfDay(out.endTime as Date)).toBe('18:00:15');
  });

  it('refuses a value that is not a time of day', () => {
    expect(() => validatePrismaBody('Shift', { startTime: '25:00' })).toThrow(BadRequestException);
    expect(() => validatePrismaBody('Shift', { startTime: '2026-01-01' })).toThrow(
      BadRequestException,
    );
  });
});

describe('UntypedBodyPipe', () => {
  const body = { type: 'body' as const, metatype: Object, data: undefined };

  it('removes prototype keys at every depth', () => {
    const raw = JSON.parse(
      '{"a":1,"__proto__":{"isAdmin":true},"b":{"constructor":{"x":1},"c":2}}',
    );
    const out = new UntypedBodyPipe().transform(raw, body) as any;
    expect(Object.keys(out)).toEqual(['a', 'b']);
    expect(out.b).toEqual({ c: 2 });
    expect(({} as any).isAdmin).toBeUndefined();
  });

  it('refuses nested ORM writes', () => {
    expect(() => sanitizeUntypedBody({ name: 'x', company: { connect: { id: 'other' } } })).toThrow(
      /cannot write related records/,
    );
    expect(() =>
      sanitizeUntypedBody({ items: [{ product: { connectOrCreate: { where: {}, create: {} } } }] }),
    ).toThrow(BadRequestException);
  });

  it('keeps ordinary data that happens to use those words', () => {
    expect(sanitizeUntypedBody({ update: 'Site visit done', flags: { create: true } })).toEqual({
      update: 'Site visit done',
      flags: { create: true },
    });
  });

  it('refuses non-object bodies and unbounded nesting', () => {
    expect(() => sanitizeUntypedBody('text')).toThrow(BadRequestException);
    let deep: any = {};
    for (let i = 0; i <= MAX_DEPTH + 1; i++) {
      deep = { d: deep };
    }
    expect(() => sanitizeUntypedBody(deep)).toThrow(/nested too deeply/);
  });

  it('leaves DTO-typed bodies and single fields to ValidationPipe', () => {
    class Dto {}
    const raw = { __proto__x: 1 };
    const pipe = new UntypedBodyPipe();
    expect(pipe.transform(raw, { type: 'body', metatype: Dto })).toBe(raw);
    expect(pipe.transform('x', { type: 'body', metatype: String, data: 'name' })).toBe('x');
    expect(pipe.transform('x', { type: 'query', metatype: Object })).toBe('x');
  });
});
