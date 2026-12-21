import { buildPurchaseSuggestions, buildTimePhases, mapRequirement } from './mrp-mappers';

const req = (over: Record<string, unknown>) =>
  mapRequirement({ id: 'r', itemCode: 'X', grossRequirement: 10, netRequirement: 10, unitCost: 1, ...over });

describe('buildPurchaseSuggestions', () => {
  it('suggests nothing when a current run left only customer-provided shortages', () => {
    const reqs = [req({ supplyType: 'customer_provided', plannedOrderRelease: 0 })];
    expect(buildPurchaseSuggestions([], reqs)).toEqual([]);
    expect(reqs[0].suggestedAction).toBe('None');
  });

  it('falls back to purchase requirements only for legacy rows without a supply type', () => {
    const out = buildPurchaseSuggestions([], [req({ id: 'a' }), req({ id: 'b', netRequirement: 0 })]);
    expect(out.map((s) => s.id)).toEqual(['a']);
  });

  it('lists purchase planned orders only', () => {
    const out = buildPurchaseSuggestions(
      [
        { id: 'p', orderType: 'purchase', quantity: 4, estimatedCost: 8 },
        { id: 'm', orderType: 'production', quantity: 2 },
      ],
      [req({ supplyType: 'purchase' })],
    );
    expect(out.map((s) => [s.id, s.suggestedQty, s.unitCost])).toEqual([['p', 4, 2]]);
  });
});

describe('buildTimePhases', () => {
  it('opens the projection with all free stock, even when it is split across weeks', () => {
    // 10 in stock: 5 allocated to a purchase line in week 1, 5 to a transfer line in week 2.
    const phases = buildTimePhases([
      { requiredDate: '2026-01-05', grossRequirement: 5, onHandQuantity: 5, scheduledReceipts: 0 },
      { requiredDate: '2026-01-12', grossRequirement: 5, onHandQuantity: 5, scheduledReceipts: 0 },
    ]);
    expect(phases.map((p) => p.projectedOnHand)).toEqual([5, 0]);
    expect(phases.every((p) => p.status !== 'Critical')).toBe(true);
  });
});
