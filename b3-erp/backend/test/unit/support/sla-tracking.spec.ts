import {
  addBusinessMinutes,
  businessMinutesBetween,
  DEFAULT_BUSINESS_HOURS,
  SLATrackingService,
} from '../../../src/modules/support/services/sla-tracking.service';

const svc = (row: unknown) => new SLATrackingService({ findOne: async () => row } as any);

describe('SLATrackingService', () => {
  it('drops an escalation level that is switched off, and defaults a level with no rule', async () => {
    const sla = await svc({
      slaConfigs: [],
      businessHours: [],
      escalationRules: [
        { level: 1, escalateTo: 'Shift lead', active: false },
        { level: 2, escalateTo: 'Ops manager', active: true },
      ],
    }).resolve('high');
    expect(sla.steps.map((s) => [s.level, s.escalateTo])).toEqual([
      [2, 'Ops manager'],
      [3, 'Head of support'],
    ]);
  });

  it('measures the elapsed share in business time for business-hours priorities', async () => {
    const s = svc(null);
    const sla = await s.resolve('medium'); // P2: 24 business hours
    // Friday 17:00: due 24 business hours later.
    const created = new Date(2026, 11, 11, 17, 0);
    const due = addBusinessMinutes(created, sla.resolutionMinutes, sla.businessHours);
    const mondayEight = new Date(2026, 11, 14, 8, 0);
    // One business hour used (Friday 17-18), not half the wall-clock window.
    expect(
      s.elapsedShare({ createdAt: created, resolutionDue: due }, mondayEight, sla),
    ).toBeCloseTo(1 / 24, 5);
    expect(s.elapsedShare({ createdAt: created, resolutionDue: due }, mondayEight)).toBeGreaterThan(
      0.5,
    );
  });

  it('counts only enabled business hours between two instants', () => {
    const fri = new Date(2026, 11, 11, 17, 0);
    const mon = new Date(2026, 11, 14, 10, 0);
    expect(businessMinutesBetween(fri, mon, DEFAULT_BUSINESS_HOURS)).toBe(60 + 60);
    expect(businessMinutesBetween(fri, mon, null)).toBe(65 * 60);
  });
});
