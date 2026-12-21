import {
  laborEntryProblems,
  laborRowFields,
  laborTotals,
} from '../../../src/modules/project-management/services/labor-calc';

describe('labour entry arithmetic', () => {
  it('computes manhours, cost, variance and efficiency per worker-day', () => {
    expect(
      laborTotals({
        workersDeployed: 5,
        hoursWorked: 8,
        overtimeHours: 2,
        plannedManhours: 40,
        hourlyRate: 100,
        overtimeRate: 150,
      }),
    ).toEqual({ totalManhours: 50, totalCost: 5500, variance: 10, efficiency: 80 });
  });

  it('treats strings from numeric columns as numbers and missing plan as 0% efficiency', () => {
    expect(laborTotals({ workersDeployed: '2' as any, hoursWorked: '7.5' as any })).toEqual({
      totalManhours: 15,
      totalCost: 0,
      variance: 15,
      efficiency: 0,
    });
  });

  it('lists problems with an entry', () => {
    expect(
      laborEntryProblems({
        date: '2026-12-20',
        projectId: 'p',
        workPackage: 'Install',
        workersDeployed: 3,
        hoursWorked: 8,
      }),
    ).toEqual([]);
    expect(
      laborEntryProblems({
        date: '20/12/2026',
        workersDeployed: 0,
        hoursWorked: 20,
        overtimeHours: 6,
        shift: 'Late',
      }),
    ).toEqual([
      'date must be YYYY-MM-DD',
      'project is required',
      'work package is required',
      'workers must be a whole number above 0',
      'overtime must be 0 or more, and hours + overtime at most 24',
      'shift must be one of Day, Night, General',
    ]);
  });

  it('maps spreadsheet headers in any case', () => {
    expect(
      laborRowFields({
        Date: '2026-12-20',
        'Project Code': 'PRJ-1',
        'Work Package': 'Hood',
        Workers: '4',
        'OT Rate': '150',
        Junk: 'x',
        Remarks: '',
      }),
    ).toEqual({
      date: '2026-12-20',
      project: 'PRJ-1',
      workPackage: 'Hood',
      workersDeployed: '4',
      overtimeRate: '150',
    });
  });
});
