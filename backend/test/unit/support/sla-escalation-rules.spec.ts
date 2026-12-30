import {
  SLATrackingService,
  thresholdPercent,
} from '../../../src/modules/support/services/sla-tracking.service';

const repo = (rows: any[]) => ({
  findOne: async () => null,
  find: async () => rows,
  increment: jest.fn(),
});

describe('SLATrackingService escalation rules', () => {
  it('uses the SLA defaults when there are no escalation rules', async () => {
    const svc = new SLATrackingService(repo([]) as any, repo([]) as any);
    const sla = await svc.resolve('high');
    expect(sla.steps.map((s) => [s.level, s.atPercent, s.ruleId])).toEqual([
      [1, 0.5, undefined],
      [2, 0.75, undefined],
      [3, 0.9, undefined],
    ]);
  });

  it('lets an active escalation rule set who a level goes to and when it fires', async () => {
    const rules = [
      {
        id: 'r2',
        level: 2,
        escalateTo: 'Ops manager',
        trigger: { type: 'SLA Threshold', threshold: '60%' },
        active: true,
      },
    ];
    const svc = new SLATrackingService(repo([]) as any, repo(rules) as any);
    const step = (await svc.resolve('high')).steps.find((s) => s.level === 2)!;
    expect(step).toEqual({ level: 2, atPercent: 0.6, escalateTo: 'Ops manager', ruleId: 'r2' });
  });

  it('keeps the SLA threshold when the rule gives none', async () => {
    const rules = [
      {
        id: 'r1',
        level: 1,
        escalateTo: 'Shift lead',
        trigger: { type: 'SLA Threshold', threshold: '' },
        active: true,
      },
    ];
    const svc = new SLATrackingService(repo([]) as any, repo(rules) as any);
    const step = (await svc.resolve('high')).steps.find((s) => s.level === 1)!;
    expect(step.atPercent).toBe(0.5);
    expect(step.escalateTo).toBe('Shift lead');
  });

  it.each([
    ['60%', 60],
    [' 75 ', 75],
    ['15m without first response', null],
    ['reopens > 2', null],
    ['0', null],
    ['150%', null],
    [undefined, null],
  ])('reads the threshold %s as %s percent', (text, expected) => {
    expect(thresholdPercent(text)).toBe(expected);
  });
});
