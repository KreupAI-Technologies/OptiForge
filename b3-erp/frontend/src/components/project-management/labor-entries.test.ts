import { laborErrorMessage, laborStats, laborTemplateRows, normalizeLaborEntry } from './labor-entries';

const row = (over: Record<string, unknown>) => normalizeLaborEntry({
  id: '1', date: '2026-12-20T00:00:00Z', workersDeployed: 4, hoursWorked: '8.00', overtimeHours: '1.00',
  totalManhours: '36.00', plannedManhours: '30.00', variance: '6.00', totalCost: '4500.00', status: 'pending', ...over,
});

describe('labour entries', () => {
  it('turns numeric text into numbers and trims the date', () => {
    const e = row({});
    expect(e.date).toBe('2026-12-20');
    expect(e.totalManhours).toBe(36);
    expect(e.status).toBe('pending');
    expect(normalizeLaborEntry({ status: 'weird' }).status).toBe('pending');
  });

  it('sums stats and weighs efficiency over planned entries only', () => {
    const stats = laborStats([row({}), row({ id: '2', plannedManhours: 0, totalManhours: '10', status: 'approved', workersDeployed: 2 })]);
    expect(stats.manhours).toBe(46);
    expect(stats.overtimeHours).toBe(4 * 1 + 2 * 1);
    expect(stats.efficiency).toBe(83.3);
    expect(stats.pending).toBe(1);
    expect(laborStats([]).efficiency).toBeNull();
  });

  it('formats import row errors', () => {
    const err = { response: { data: { message: '1 row(s) have problems; nothing was imported', errors: [{ row: 3, problems: ['date must be YYYY-MM-DD'] }] } } };
    expect(laborErrorMessage(err, 'x')).toBe('1 row(s) have problems; nothing was imported\nRow 3: date must be YYYY-MM-DD');
    expect(laborErrorMessage({ response: { data: { message: ['a', 'b'] } } }, 'x')).toBe('a, b');
    expect(laborTemplateRows('P-1')[1][1]).toBe('P-1');
  });
});

describe('laborErrorMessage with ApiError bodies', () => {
  it('reads row errors from err.body', () => {
    const err = Object.assign(new Error('2 row(s) have problems'), {
      body: { message: '2 row(s) have problems', errors: [{ row: 2, problems: ['a'] }, { row: 4, problems: ['b', 'c'] }] },
    });
    expect(laborErrorMessage(err, 'x')).toBe('2 row(s) have problems\nRow 2: a\nRow 4: b; c');
  });
});
