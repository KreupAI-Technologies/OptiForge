import { rateHistoryEntries } from '../../../src/modules/estimation/services/rate-history';

const ev = (over: Record<string, unknown>) =>
  ({
    id: 'e1',
    occurredAt: new Date('2026-12-01T10:00:00Z'),
    companyId: 'c1',
    userId: 'u1',
    entityId: 'r1',
    tableName: 'estimation_equipment_rates',
    entityName: 'EquipmentRate',
    correlationId: null,
    ...over,
  }) as any;

describe('rate history from the audit trail', () => {
  it('lists price changes newest first and skips other fields', () => {
    const entries = rateHistoryEntries([
      ev({
        id: 'e1',
        action: 'insert',
        changes: { name: 'Crane', hourlyRate: '100.00', dailyRate: 800, weeklyRate: null },
      }),
      ev({
        id: 'e2',
        occurredAt: new Date('2026-12-05T10:00:00Z'),
        action: 'update',
        changes: {
          hourlyRate: { from: '100.00', to: 120 },
          notes: { from: 'a', to: 'b' },
          dailyRate: { from: '800.00', to: 800 },
        },
      }),
    ]);
    expect(entries.map((e) => [e.changeType, e.field, e.previousRate, e.newRate])).toEqual([
      ['updated', 'hourlyRate', 100, 120],
      ['created', 'hourlyRate', undefined, 100],
      ['created', 'dailyRate', undefined, 800],
    ]);
    expect(entries[0]).toMatchObject({
      changedBy: 'u1',
      effectiveFrom: '2026-12-05T10:00:00.000Z',
    });
  });

  it('shows a changed service price list as text', () => {
    const [e] = rateHistoryEntries([
      ev({ action: 'update', changes: { services: { from: [{ rate: 1 }], to: [{ rate: 2 }] } } }),
    ]);
    expect(e).toMatchObject({
      field: 'services',
      previousValue: '[{"rate":1}]',
      newValue: '[{"rate":2}]',
    });
  });
});
