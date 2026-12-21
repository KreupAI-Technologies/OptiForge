import {
  assessScenario,
  parameterRole,
  severityFor,
} from '../../../src/modules/production/services/scenario-impact-model';
import { ScenarioPlanningService } from '../../../src/modules/production/services/scenario-planning.service';
import { BadRequestException } from '@nestjs/common';

describe('scenario impact model', () => {
  it('converts week, month and hour durations to days', () => {
    const out = assessScenario([
      { name: 'Supply Reduction', scenarioValue: 100, unit: '%' },
      { name: 'Duration', scenarioValue: 2, unit: 'weeks' },
      { name: 'Revenue exposed per day', scenarioValue: 1000, unit: 'currency' },
    ]);
    expect(out.estimatedRecoveryDays).toBe(14);
    expect(out.estimatedFinancialImpact).toBe(14000);
    expect(
      assessScenario([{ name: 'Outage', scenarioValue: 1, unit: 'month', impact: 'duration' }])
        .estimatedRecoveryDays,
    ).toBe(30);
    expect(
      assessScenario([{ name: 'Repair Time', scenarioValue: 36, unit: 'hours' }])
        .estimatedRecoveryDays,
    ).toBe(2);
  });

  it('infers parameter roles from name and unit', () => {
    expect(parameterRole({ name: 'Supply Reduction', scenarioValue: 50, unit: '%' })).toBe(
      'impact',
    );
    expect(parameterRole({ name: 'Duration', scenarioValue: 30, unit: 'days' })).toBe('duration');
    expect(parameterRole({ name: 'Insurance Coverage', scenarioValue: 70, unit: '%' })).toBe(
      'mitigating',
    );
    expect(parameterRole({ name: 'Material Availability', scenarioValue: 40, unit: '%' })).toBe(
      'available',
    );
    expect(
      parameterRole({ name: 'Revenue exposed per day', scenarioValue: 1000, unit: 'currency' }),
    ).toBe('exposure');
    expect(parameterRole({ name: 'Affected Machines', scenarioValue: 2, unit: 'machines' })).toBe(
      'info',
    );
    expect(parameterRole({ name: 'Anything', scenarioValue: 2, unit: '%', impact: 'info' })).toBe(
      'info',
    );
  });

  it('prices the loss as exposure x days x impact x (1 - coverage)', () => {
    const r = assessScenario([
      { name: 'Facility Damage', scenarioValue: 40, unit: '%' },
      { name: 'Recovery Time', scenarioValue: 45, unit: 'days' },
      { name: 'Insurance Coverage', scenarioValue: 50, unit: '%' },
      {
        name: 'Revenue exposed per day',
        scenarioValue: 10000,
        unit: 'currency',
        impact: 'exposure',
      },
    ]);
    // 10000 * 45 * 0.4 * 0.5
    expect(r.estimatedFinancialImpact).toBe(90000);
    expect(r.estimatedRecoveryDays).toBe(45);
    expect(r.severity).toBe('significant');
    const revenue = r.impactAnalysis.find((x) => x.area === 'Revenue')!;
    expect(revenue.baselineValue).toBe(450000);
    expect(revenue.projectedValue).toBe(360000);
    expect(r.impactAnalysis.find((x) => x.area === 'Facility Damage')!.financialImpact).toBe(90000);
  });

  it('leaves the financial impact unknown without an exposure figure', () => {
    const r = assessScenario([
      { name: 'Material Availability', scenarioValue: 20, unit: '%' },
      { name: 'Duration', scenarioValue: 90, unit: 'days' },
    ]);
    expect(r.estimatedFinancialImpact).toBeNull();
    expect(r.impactPercent).toBe(80);
    expect(r.severity).toBe('catastrophic');
  });

  it('weights severity by duration', () => {
    expect(severityFor(100, 3)).toBe('moderate');
    expect(severityFor(100, 30)).toBe('catastrophic');
    expect(severityFor(5, null)).toBe('minimal');
    expect(assessScenario([]).severity).toBe('minimal');
  });
});

describe('ScenarioPlanningService.analyze', () => {
  const repo: any = { findOne: jest.fn(), save: jest.fn(async (x: any) => x) };
  const service = new ScenarioPlanningService(repo);

  it('stores the computed impact and marks the scenario analyzed', async () => {
    repo.findOne.mockResolvedValue({
      id: 's1',
      status: 'draft',
      parameters: [
        { name: 'Capacity Loss', baseValue: 0, scenarioValue: 60, unit: '%', impact: 'impact' },
        { name: 'Repair Time', baseValue: 0, scenarioValue: 30, unit: 'days', impact: 'duration' },
        {
          name: 'Revenue exposed per day',
          baseValue: 0,
          scenarioValue: 1000,
          unit: 'currency',
          impact: 'exposure',
        },
      ],
    });
    const out = await service.analyze('s1');
    expect(out.status).toBe('analyzed');
    expect(out.severity).toBe('severe');
    expect(Number(out.estimatedFinancialImpact)).toBe(18000);
    expect(out.estimatedRecoveryDays).toBe(30);
    expect(out.impactAnalysis.length).toBe(2);
  });

  it('refuses to re-analyze an approved scenario', async () => {
    repo.findOne.mockResolvedValue({ id: 's2', status: 'approved', parameters: [] });
    await expect(service.analyze('s2')).rejects.toThrow(BadRequestException);
  });
});
