import { BadRequestException } from '@nestjs/common';
import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import {
  EntityBodyPipe,
  validateEntityBody,
} from '../../../../src/common/validation/entity-body.pipe';
import {
  FinanceAuditTrail,
  FinanceExchangeRate,
} from '../../../../src/modules/finance/entities/finance-extras.entity';

enum Status {
  Draft = 'draft',
  Posted = 'posted',
}

@Entity('probe_parent')
class Parent {
  @PrimaryGeneratedColumn('uuid') id: string;
}

@Entity('probe_base')
class Base {
  @PrimaryGeneratedColumn('uuid') id: string;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
  @VersionColumn() version: number;
  @Column({ nullable: true }) companyId: string;
}

@Entity('probe')
class Probe extends Base {
  @Column({ type: 'varchar', length: 5 }) code: string;
  @Column({ type: 'decimal', precision: 12, scale: 2 }) amount: number;
  @Column({ type: 'int', nullable: true }) qty: number;
  @Column({ type: 'date', nullable: true }) dueDate: Date;
  @Column({ type: 'boolean', default: false }) active: boolean;
  @Column({ type: 'enum', enum: Status, default: Status.Draft }) status: Status;
  @Column({ type: 'uuid', nullable: true }) ownerId: string;
  @Column({ type: 'jsonb', nullable: true }) meta: Record<string, unknown>;
  @Column({ type: 'simple-array', nullable: true }) tags: string[];
  @ManyToOne(() => Parent) parent: Parent;
  @OneToMany(() => Line, (l) => l.probe, { cascade: true }) lines: Line[];
  @ManyToMany(() => Parent) watchers: Parent[];
}

@Entity('probe_line')
class Line {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'int' }) qty: number;
  @ManyToOne(() => Probe, (p) => p.lines) probe: Probe;
  @ManyToOne('Parent') owner: Parent;
}

@Entity('probe_shift')
class Shiftish {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'time', nullable: true }) startTime: string;
}

describe('validateEntityBody', () => {
  it('keeps valid column values', () => {
    const body = {
      code: 'AB',
      amount: '12.50',
      qty: 3,
      dueDate: '2026-12-31',
      active: true,
      status: 'posted',
      ownerId: '6f1c0f1e-6f1c-4f1c-8f1c-6f1c0f1e6f1c',
      meta: { a: 1 },
      tags: ['x'],
    };
    expect(validateEntityBody(Probe, body)).toEqual(body);
  });

  it('drops server-owned, inherited, relation and unknown keys', () => {
    const out = validateEntityBody(Probe, {
      id: 'x',
      createdAt: '2020-01-01',
      updatedAt: '2020-01-01',
      version: 9,
      parent: { id: 'p', evil: true },
      notAColumn: 1,
      code: 'OK',
    });
    expect(out).toEqual({ code: 'OK', parent: { id: 'p' } });
  });

  it('refuses wrong types with one message per field', () => {
    try {
      validateEntityBody(Probe, {
        code: 'TOO-LONG',
        amount: 'abc',
        qty: 1.5,
        dueDate: 'not a date',
        active: 'yes',
        status: 'deleted',
        ownerId: '123',
        meta: 'x',
        tags: 'x',
      });
      fail('expected BadRequestException');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      const messages = (e as BadRequestException).getResponse() as { message: string[] };
      expect(messages.message).toHaveLength(9);
      expect(messages.message).toContain('status must be one of: draft, posted');
      expect(messages.message).toContain('code must be at most 5 characters');
    }
  });

  it('refuses null for NOT NULL columns and allows it for nullable ones', () => {
    expect(validateEntityBody(Probe, { qty: null })).toEqual({ qty: null });
    expect(() => validateEntityBody(Probe, { amount: null })).toThrow(BadRequestException);
  });

  it("treats '' as no value for non-text columns", () => {
    expect(validateEntityBody(Probe, { dueDate: '', code: '' })).toEqual({
      dueDate: null,
      code: '',
    });
  });

  it('validates child rows and reduces links to ids', () => {
    const out = validateEntityBody(Probe, {
      lines: [{ qty: '2', owner: { id: 'o1', name: 'rename me' } }],
      watchers: [{ id: 'w1', isAdmin: true }, 'junk'],
    });
    expect(out).toEqual({ lines: [{ qty: '2', owner: { id: 'o1' } }], watchers: [{ id: 'w1' }] });
    expect(() => validateEntityBody(Probe, { lines: [{ qty: 'many' }] })).toThrow('Bad Request');
    try {
      validateEntityBody(Probe, { lines: [{ qty: 1 }, { qty: 'x' }] });
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject({
        message: ['lines[1].qty must be a whole number'],
      });
    }
  });

  it('keeps the id of an existing child row so it stays linked', () => {
    const out = validateEntityBody(Probe, {
      lines: [{ id: 'l1', qty: 2 }, { qty: 3 }, { id: { evil: 1 }, qty: 4 }],
    });
    expect(out).toEqual({ lines: [{ id: 'l1', qty: 2 }, { qty: 3 }, { qty: 4 }] });
  });

  it('accepts SQL time-of-day values for time columns', () => {
    for (const startTime of ['08:00', '23:59:59', '08:00:30.5', '08:00+05:30']) {
      expect(validateEntityBody(Shiftish, { startTime })).toEqual({ startTime });
    }
    expect(() => validateEntityBody(Shiftish, { startTime: '25:00' })).toThrow('Bad Request');
    expect(() => validateEntityBody(Shiftish, { startTime: '2026-01-01' })).toThrow('Bad Request');
  });

  it('keeps companyId, which the tenant interceptor has already set', () => {
    expect(validateEntityBody(Probe, { companyId: 'c1' })).toEqual({ companyId: 'c1' });
  });

  it('refuses non-object bodies and prototype keys', () => {
    expect(() => validateEntityBody(Probe, [1, 2])).toThrow(BadRequestException);
    expect(() => validateEntityBody(Probe, 'x')).toThrow(BadRequestException);
    const out = validateEntityBody(Probe, JSON.parse('{"__proto__":{"polluted":1},"code":"A"}'));
    expect(out).toEqual({ code: 'A' });
    expect(({} as any).polluted).toBeUndefined();
  });

  it('honours allow and deny lists', () => {
    expect(
      new EntityBodyPipe(Probe, { allow: ['lines'], deny: ['code'] }).transform({
        lines: [1],
        code: 'A',
      }),
    ).toEqual({
      lines: [1],
    });
  });

  it('works on real finance entities', () => {
    expect(
      validateEntityBody(FinanceExchangeRate, {
        fromCurrency: 'USD',
        toCurrency: 'INR',
        rate: 83.1,
        id: 'x',
      }),
    ).toEqual({ fromCurrency: 'USD', toCurrency: 'INR', rate: 83.1 });
    expect(() => validateEntityBody(FinanceExchangeRate, { rate: 'lots' })).toThrow(
      BadRequestException,
    );
    expect(
      validateEntityBody(
        FinanceAuditTrail,
        { action: 'x', performedBy: 'someone' },
        { deny: ['performedBy'] },
      ),
    ).toEqual({ action: 'x' });
  });
});
