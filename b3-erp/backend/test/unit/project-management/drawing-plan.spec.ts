import { drawingPlanDates } from '../../../src/modules/project-management/services/drawing-plan';

describe('drawingPlanDates', () => {
  it('scales by designers and skips weekends', () => {
    // 2026-12-18 is a Friday: 5 working days -> Fri 25th
    expect(drawingPlanDates('Medium', 2, '2026-12-18')).toEqual({
      estimatedDays: 5,
      completionDate: '2026-12-25',
    });
    expect(drawingPlanDates('Complex', 4, '2026-12-14')).toEqual({
      estimatedDays: 9,
      completionDate: '2026-12-25',
    });
    expect(drawingPlanDates('Low', 1, '2026-12-14')).toEqual({
      estimatedDays: 6,
      completionDate: '2026-12-22',
    });
  });
});
