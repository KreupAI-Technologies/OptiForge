import {
  daysSinceMovementOf,
  lastMovementOf,
  InventoryAnalyticsService,
} from '../../../src/modules/inventory/services/inventory-analytics.service';

const NOW = new Date('2026-12-20T00:00:00Z');

describe('stock aging dates', () => {
  it('accepts pg date strings and uses the later of receipt and issue', () => {
    const b = {
      lastIssueDate: '2026-06-01',
      lastReceiptDate: '2026-11-20',
      createdAt: new Date('2025-01-01'),
    } as any;
    expect(lastMovementOf(b)?.toISOString().slice(0, 10)).toBe('2026-11-20');
    expect(daysSinceMovementOf(b, NOW)).toBe(30);
  });

  it('falls back to createdAt and never goes negative', () => {
    expect(daysSinceMovementOf({ createdAt: new Date('2026-09-21T00:00:00Z') } as any, NOW)).toBe(
      90,
    );
    expect(daysSinceMovementOf({ lastReceiptDate: '2027-01-01' } as any, NOW)).toBe(0);
    expect(daysSinceMovementOf({} as any, NOW)).toBe(0);
  });

  it('nightly run flags rows from string dates and saves changed day counts', async () => {
    const rows: any[] = [
      {
        lastIssueDate: '2025-01-01',
        lastReceiptDate: null,
        createdAt: new Date('2024-01-01'),
        isSlowMoving: false,
        isNonMoving: false,
        isObsolete: false,
        daysSinceLastMovement: 0,
      },
      {
        lastIssueDate: null,
        lastReceiptDate: new Date().toISOString().slice(0, 10),
        createdAt: new Date(),
        isSlowMoving: false,
        isNonMoving: false,
        isObsolete: false,
        daysSinceLastMovement: 0,
      },
    ];
    const repo = {
      find: jest.fn().mockResolvedValue(rows),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const svc = new InventoryAnalyticsService(repo as any);
    const updated = await svc.runStockAgingAnalysis();
    expect(rows[0]).toMatchObject({ isSlowMoving: true, isNonMoving: true, isObsolete: true });
    expect(rows[0].daysSinceLastMovement).toBeGreaterThan(365);
    expect(updated).toBe(1);
  });
});
