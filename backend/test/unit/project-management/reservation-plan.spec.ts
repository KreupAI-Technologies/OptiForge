import { planReservations } from '../../../src/modules/project-management/services/reservation-plan';

describe('planReservations', () => {
  const lines = [
    { id: 'd1', itemId: 'steel', quantity: 5 },
    { id: 'd2', itemId: 'steel', quantity: 4 },
    { id: 'd3', itemId: 'glass', quantity: 1 },
    { id: 'd4', itemId: 'bolt', quantity: 10 },
  ];

  it('reserves lines while free stock (available minus held) covers them', () => {
    const plan = planReservations(
      'p1',
      lines,
      new Map([
        ['steel', 8],
        ['glass', 0],
        ['bolt', 12],
      ]),
      [{ projectId: 'p2', bomDetailId: 'x', itemId: 'bolt', quantity: 3 }],
    );
    // steel 8: d1 (5) fits, d2 (4) no longer does; glass has none; bolt 12 - 3 held < 10
    expect(plan).toEqual([{ bomDetailId: 'd1', itemId: 'steel', quantity: 5 }]);
  });

  it('skips lines this project already reserved', () => {
    const plan = planReservations('p1', lines.slice(0, 1), new Map([['steel', 100]]), [
      { projectId: 'p1', bomDetailId: 'd1', itemId: 'steel', quantity: 5 },
    ]);
    expect(plan).toEqual([]);
  });
});
