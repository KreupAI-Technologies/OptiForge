import { carbonView, energyView, supplierView, wasteView, waterView } from './sustainability-insights';

const T = '2026-06-30';

describe('sustainability insights', () => {
  it('energy: 30-day kWh, change, renewable share, cost per kWh, zones and hourly profile', () => {
    const v = energyView(
      [
        { id: '1', recordDate: '2026-06-20', energyType: 'electricity', zoneName: 'CNC', consumptionAmount: 800, consumptionUnit: 'kWh', cost: 96, peakDemand: 120, hourlyBreakdown: [{ hour: 9, consumption: 40 }] },
        { id: '2', recordDate: '2026-06-25', energyType: 'solar', zoneName: 'CNC', consumptionAmount: 200, consumptionUnit: 'kWh', cost: 0 },
        { id: '3', recordDate: '2026-05-20', energyType: 'electricity', consumptionAmount: 500, consumptionUnit: 'kWh', cost: 60 },
        { id: '4', recordDate: '2026-06-21', energyType: 'diesel', consumptionAmount: 50, consumptionUnit: 'L', cost: 45 },
      ],
      T,
    );
    expect(v).toMatchObject({ kwh30: 1000, kwhChange: 100, renewableShare: 20, costPerKwh: 0.096, cost30: 141, peakDemand: 120 });
    expect(v.zones[0]).toMatchObject({ name: 'CNC', value: 1000, share: 100 });
    expect(v.hourly).toEqual([{ hour: 9, kwh: 40 }]);
    expect(v.trend).toHaveLength(12);
    expect(v.trend[11]).toMatchObject({ month: 'Jun 26', kwh: 1000, renewable: 200, cost: 141 });
    expect(energyView([], T).renewableShare).toBeNull();
  });

  it('water: recycled share and open leaks', () => {
    const v = waterView(
      [
        { id: '1', recordDate: '2026-06-10', waterSource: 'municipal', useType: 'process', zoneName: 'Paint', consumptionAmount: 100, recycledAmount: 25, cost: 50, leakDetection: { detected: true, status: 'identified', estimatedLoss: 3 } },
        { id: '2', recordDate: '2026-06-12', waterSource: 'municipal', useType: 'cooling', consumptionAmount: 100, recycledAmount: 15, leakDetection: { detected: true, status: 'resolved' }, isCompliant: false },
      ],
      T,
    );
    expect(v).toMatchObject({ use30: 200, recycledShare: 20, cost30: 50, nonCompliant: 1 });
    expect(v.leaks).toHaveLength(1);
    expect(v.zones.find((z) => z.name === 'Paint')?.leak).toBe(true);
  });

  it('carbon: scopes, offsets, targets and products', () => {
    const v = carbonView(
      [
        { id: '1', recordDate: '2026-03-01', scope: 'scope1', source: 'fuel', emissionAmount: 100, targetAmount: 80, offsetData: { offsetAmount: 10 }, isVerified: true, dataType: 'actual' },
        { id: '2', recordDate: '2026-04-01', scope: 'scope2', source: 'electricity', emissionAmount: 300, productEmissions: [{ productName: 'Sink', emission: 40 }], dataType: 'estimated' },
        { id: '3', recordDate: '2025-01-01', scope: 'scope3', source: 'supply_chain', emissionAmount: 999 },
      ],
      T,
    );
    expect(v).toMatchObject({ total12: 400, scope1: 100, scope2: 300, scope3: 0, offsets12: 10, net12: 390, verifiedShare: 50, estimatedShare: 50 });
    expect(v.targets).toEqual([{ scope: 'scope1', target: 80, current: 100, vsTarget: 25 }]);
    expect(v.products).toEqual([{ name: 'Sink', value: 40 }]);
  });

  it('waste: diversion, landfill, net cost', () => {
    const v = wasteView(
      [
        { id: '1', recordDate: '2026-05-01', wasteType: 'recyclable', disposalMethod: 'recycled', wasteAmount: 300, recycledAmount: 300, disposalCost: 10, recyclingRevenue: 40 },
        { id: '2', recordDate: '2026-05-02', wasteType: 'non_hazardous', disposalMethod: 'landfill', wasteAmount: 100, disposalCost: 50, scrapData: { reason: 'Burr', materialCost: 20 } },
      ],
      T,
    );
    expect(v).toMatchObject({ total12: 400, recycledShare: 75, divertedShare: 75, landfillShare: 25, netCost12: 20, scrapCost12: 20 });
    expect(v.scrapReasons).toEqual([{ name: 'Burr', value: 100 }]);
  });

  it('suppliers: expiring and expired certificates, assessments due', () => {
    const v = supplierView(
      [
        { id: '1', vendorId: 'v1', vendorName: 'Acme', tier: 'gold', sustainabilityScore: 80, certifications: [{ type: 'iso14001', name: 'ISO 14001', expiryDate: '2026-08-01' }], nextAssessmentDate: '2026-06-01', isPreferred: true },
        { id: '2', vendorId: 'v2', vendorName: 'Beta', tier: 'bronze', sustainabilityScore: 60, certifications: [{ type: 'fsc', name: 'FSC', expiryDate: '2026-01-01' }] },
        { id: '3', vendorId: 'v3', vendorName: 'Gone', tier: 'gold', sustainabilityScore: 99, isActive: false },
      ],
      T,
    );
    expect(v).toMatchObject({ suppliers: 2, preferred: 1, avgScore: 70, certified: 2 });
    expect(v.expiring.map((c) => c.supplier)).toEqual(['Acme']);
    expect(v.expired.map((c) => c.supplier)).toEqual(['Beta']);
    expect(v.assessmentsDue).toEqual([{ supplier: 'Acme', due: '2026-06-01' }]);
    expect(v.list.map((s) => s.name)).toEqual(['Acme', 'Beta']);
  });
});
