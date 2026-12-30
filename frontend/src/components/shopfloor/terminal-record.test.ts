import { quickDowntimeBody, qualityAlert, supervisorAlert, toDowntimeCategory } from './terminal-record';

describe('terminal-record', () => {
  it('uses the downtime categories the API keeps', () => {
    expect(toDowntimeCategory('breakdown')).toBe('Machine Breakdown');
    expect(toDowntimeCategory('Material shortage')).toBe('Material Shortage');
    expect(toDowntimeCategory('lunch')).toBe('Other');
  });

  it('keeps the minutes, reason and actions of a stoppage', () => {
    expect(quickDowntimeBody({ category: 'tool', estimatedDuration: '15', description: '', immediateActions: ['Stopped', '', 'Tagged'] } as any)).toEqual({
      category: 'Tool Failure', minutes: 15, reason: 'tool', remarks: 'Stopped; Tagged',
    });
  });

  it('raises alerts on the board', () => {
    expect(qualityAlert({ alertType: 'Defect', severity: 'low', stopProduction: true } as any)).toMatchObject({ type: 'quality', severity: 'critical', message: 'Defect' });
    expect(supervisorAlert({ requestType: 'Help', priority: 'normal' } as any)).toMatchObject({ severity: 'info', message: 'Supervisor needed: Help' });
  });
});
