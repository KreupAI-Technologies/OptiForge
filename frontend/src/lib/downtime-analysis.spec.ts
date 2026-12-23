import { analyseDowntime } from './downtime-analysis';

describe('analyseDowntime', () => {
  it('ranks equipment and causes by the recorded minutes', () => {
    const data = analyseDowntime([
      { equipment: 'Press 1', category: 'breakdown', duration: 60 },
      { equipment: 'Press 1', category: 'power-outage', duration: 30 },
      { equipment: 'Laser 2', category: 'breakdown', duration: 10 },
    ]);
    expect(data.summary).toEqual({ totalDowntime: 1.7, totalEvents: 3 });
    expect(data.topEquipment[0]).toMatchObject({ equipment: 'Press 1', downtimeHours: 1.5, eventCount: 2 });
    expect(data.topCategories.map((c) => c.category)).toEqual(['Breakdown', 'Power Outage']);
  });

  it('is empty without records', () => {
    expect(analyseDowntime([])).toMatchObject({ topEquipment: [], topCategories: [], recommendations: [] });
  });
});
