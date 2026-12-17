import { toInsights, toReorderSuggestions } from './industry4-mappers';

describe('industry4 mappers', () => {
  const insight = (predictedImpact: unknown) => ({
    id: 'i1',
    insightType: 'prediction',
    status: 'new',
    category: 'quality',
    title: 'Scrap rising',
    description: 'Scrap is trending up',
    confidenceScore: 82,
    priority: 'high',
    predictedImpact,
    recommendedActions: null,
  });

  it('maps a single predictedImpact object (as the API returns it) without crashing', () => {
    const [p] = toInsights([
      insight({ metric: 'Scrap %', currentValue: 2, predictedValue: 4, timeframe: '7 days', probability: 0.7 }),
    ]);
    expect(p.prediction).toBe('Scrap %: 2 → 4 (7 days)');
    expect(p.timeframe).toBe('7 days');
    expect(p.metrics).toEqual([{ label: 'Scrap %', current: 2, predicted: 4, unit: '' }]);
    expect(p.actions).toEqual([]);
  });

  it('handles a null or list predictedImpact', () => {
    expect(toInsights([insight(null)])[0].prediction).toBe('Scrap is trending up');
    expect(toInsights([insight([{ metric: 'A', currentValue: 1, predictedValue: 2, timeframe: '1d' }])])[0].metrics).toHaveLength(1);
  });

  it('leaves out reorder suggestions already settled on the risk', () => {
    const risk = {
      id: 'r1',
      riskName: 'Port strike',
      affectedItems: [
        { itemId: 'a', itemName: 'A', stockStatus: 'low', reorderPoint: 5, bufferStock: 1, daysOfSupply: 3 },
        { itemId: 'b', itemName: 'B', stockStatus: 'stockout', reorderPoint: 5, bufferStock: 1, daysOfSupply: 0 },
        { itemId: 'c', itemName: 'C', stockStatus: 'critical', reorderPoint: 5, bufferStock: 1, daysOfSupply: 1 },
      ],
      mitigationActions: [
        { action: 'raised', effectiveness: 'requisitioned', reorderItemId: 'a' },
        { action: 'not raised', effectiveness: 'dismissed', reorderItemId: 'b' },
      ],
    };
    expect(toReorderSuggestions([risk]).suggestions.map((s) => s.itemId)).toEqual(['c']);
  });
});
