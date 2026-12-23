import { downtimeToApi } from './downtime-record';

const form = {
  equipment: 'CNC-CUT-01',
  category: 'breakdown',
  severity: 'high',
  startTime: '2026-12-23T08:00',
  estimatedDuration: '45',
  description: 'Spindle stopped',
  affectedWO: 'WO-7',
  reportedBy: 'Anita Rao',
};

describe('downtimeToApi', () => {
  it('fills the fields the API requires', () => {
    expect(downtimeToApi(form)).toMatchObject({
      downtimeType: 'unplanned',
      category: 'breakdown',
      machineName: 'CNC-CUT-01',
      durationMinutes: 45,
      reason: 'Spindle stopped',
      reportedBy: 'Anita Rao',
    });
  });

  it('maps form categories to the API ones and marks planned stops', () => {
    expect(downtimeToApi({ ...form, category: 'no-operator' }).category).toBe('operator_unavailable');
    expect(downtimeToApi({ ...form, category: 'maintenance' }).downtimeType).toBe('planned');
  });
});
