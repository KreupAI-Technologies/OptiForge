import {
  buildSpendAnalytics,
  monthsBetween,
  spendEntries,
} from '../../../src/modules/logistics/services/logistics-spend';

const trip = (id: string, date: string, fuel = 0) => ({
  id,
  date,
  fuel,
  tollsAndParking: 50,
  maintenance: 0,
  driverAllowance: 100,
  other: 0,
  distance: 100,
});

describe('logistics spend', () => {
  it('counts trip fuel only when no fuel record covers the trip', () => {
    const entries = spendEntries({
      trips: [trip('t1', '2026-11-02', 400), trip('t2', '2026-11-03', 300)],
      fuel: [{ date: '2026-11-02', amount: 420, tripId: 't1' }],
      maintenance: [{ date: '2026-11-10', amount: 1000, vendor: 'Workshop' }],
      invoices: [
        {
          date: '2026-11-05',
          vendor: 'Blue Dart',
          amount: 2000,
          total: 2360,
          paid: 2360,
          dueDate: '2026-11-20',
          paidDate: '2026-11-18',
        },
      ],
    });
    const fuel = entries.filter((e) => e.category === 'Fuel').reduce((s, e) => s + e.amount, 0);
    expect(fuel).toBe(720); // 420 fill on t1 + 300 trip fuel on t2
    expect(entries.some((e) => e.amount === 0)).toBe(false);
  });

  it('compares with the previous period and splits vendors, months and unit costs', () => {
    const invoices = [
      {
        date: '2026-11-05',
        vendor: 'Blue Dart',
        amount: 2000,
        total: 2360,
        paid: 2360,
        dueDate: '2026-11-20',
        paidDate: '2026-11-25',
      },
      {
        date: '2026-12-01',
        vendor: 'Blue Dart',
        amount: 1000,
        total: 1180,
        paid: 0,
        dueDate: '2026-12-15',
        paidDate: null,
      },
      {
        date: '2026-10-01',
        vendor: 'Gati',
        amount: 500,
        total: 590,
        paid: 590,
        dueDate: null,
        paidDate: '2026-10-02',
      },
    ];
    const trips = [trip('t1', '2026-11-02', 400)];
    const r = buildSpendAnalytics({
      from: '2026-11-01',
      to: '2026-12-31',
      prevFrom: '2026-09-01',
      prevTo: '2026-10-31',
      entries: spendEntries({ trips, fuel: [], maintenance: [], invoices }),
      invoices,
      trips,
      deliveries: 4,
    });
    expect(r.total).toBe(3550); // 3000 freight + 400 fuel + 50 tolls + 100 allowance
    expect(r.previousTotal).toBe(500);
    expect(r.change).toBe(610);
    expect(r.costPerDelivery).toBe(887.5);
    expect(r.costPerKm).toBe(5.5); // (400 + 50 + 100) / 100 km
    expect(r.monthly.map((m) => [m.month, m.total])).toEqual([
      ['2026-11', 2550],
      ['2026-12', 1000],
    ]);
    expect(r.vendors).toEqual([
      {
        vendor: 'Blue Dart',
        invoices: 2,
        spend: 3000,
        avgInvoice: 1500,
        outstanding: 1180,
        paidOnTime: 0,
      },
    ]);
    expect(r.categories.find((c) => c.category === 'Freight (carriers)')).toMatchObject({
      current: 3000,
      previous: 500,
      share: 84.5,
    });
  });

  it('lists months across a year end', () => {
    expect(monthsBetween('2026-11-15', '2027-02-01')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });
});
