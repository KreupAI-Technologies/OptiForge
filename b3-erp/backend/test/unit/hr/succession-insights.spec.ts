import {
  benchDepth,
  positionRows,
  riskLevelOf,
  sanitizePlanPatch,
  readinessFromScore,
  successionAnalytics,
  successionBench,
  successionCoverage,
  viewPlan,
} from '../../../src/modules/hr/services/succession-insights';

const NOW = new Date('2026-12-20T00:00:00Z');

const plan = (data: Record<string, any>, id = 'p') => ({ id, recordType: 'plan', data });

const rows = [
  plan(
    {
      positionTitle: 'CFO',
      department: 'Finance',
      criticality: 'critical',
      reason: 'retirement',
      successors: [{ readiness: '1_year' }, { readiness: 'ready_now' }],
      developmentNeeds: ['Board exposure'],
    },
    'cfo',
  ),
  plan(
    {
      positionTitle: 'Plant Head',
      department: 'Production',
      criticality: 'high',
      successors: [{ readiness: '2_3_years' }],
    },
    'plant',
  ),
  plan({ positionTitle: 'IT Lead', department: 'IT', criticality: 'medium', successors: [] }, 'it'),
  // legacy row with a score only
  {
    id: 'legacy',
    recordType: 'critical-position',
    data: { department: 'Finance', successorName: 'A', readinessScore: 65 },
  },
  { id: 't1', recordType: 'talent', data: { name: 'x' } },
  { id: 'm1', recordType: 'mentoring', data: {} },
];

describe('succession insights', () => {
  it('maps legacy scores onto readiness bands', () => {
    expect(readinessFromScore(95)).toBe('ready_now');
    expect(readinessFromScore(60)).toBe('1_year');
    expect(readinessFromScore(40)).toBe('2_3_years');
    expect(readinessFromScore(10)).toBe('3_5_years');
  });

  it("takes a position's readiness from its nearest successor", () => {
    const v = viewPlan(rows[0], NOW);
    expect(v.readiness).toBe('ready_now');
    expect(v.retirementRisk).toBe(true);
    expect(v.inDevelopment).toBe(true);
    expect(viewPlan(rows[2], NOW).readiness).toBeNull();
    expect(viewPlan(rows[3], NOW).readiness).toBe('1_year');
  });

  it('flags retirement within two years', () => {
    expect(viewPlan(plan({ retirementDate: '2028-06-01' }), NOW).retirementRisk).toBe(true);
    expect(viewPlan(plan({ retirementDate: '2030-06-01' }), NOW).retirementRisk).toBe(false);
  });

  it('computes analytics from positions only', () => {
    const a = successionAnalytics(rows, NOW);
    expect(a.overview).toMatchObject({
      totalCriticalPositions: 4,
      positionsWithSuccessors: 3,
      coverageRate: 75,
      readyNowPositions: 1,
      totalSuccessors: 4,
      avgReadinessScore: 65,
      highPotentialTalent: 1,
      activeDevelopmentPlans: 1,
      atRisk: 2,
    });
    expect(a.readinessDistribution.map((r) => r.count)).toEqual([1, 1, 1, 0, 1]);
    expect(a.riskLevels.map((r) => r.count)).toEqual([1, 1, 1, 1]);
    expect(a.byDepartment.find((d) => d.department === 'Finance')).toMatchObject({
      critical: 2,
      covered: 2,
      coverage: 100,
      readyNow: 1,
      avgReadiness: 65,
    });
    expect(a.pipeline.map((p) => [p.criticality, p.total, p.readyNow])).toEqual([
      ['critical', 1, 1],
      ['high', 1, 0],
      ['medium', 1, 0],
      ['low', 0, 0],
      ['unspecified', 1, 0],
    ]);
  });

  it('returns empty, not sample, figures without plans', () => {
    const a = successionAnalytics([], NOW);
    expect(a.overview.totalCriticalPositions).toBe(0);
    expect(a.overview.avgReadinessScore).toBeNull();
    expect(a.byDepartment).toEqual([]);
    expect(a.pipeline.every((p) => p.total === 0)).toBe(true);
  });

  it('summarises coverage per department', () => {
    const c = successionCoverage(rows, NOW);
    expect(c.map((r) => r.department)).toEqual(['Finance', 'IT', 'Production']);
    expect(c[0]).toMatchObject({
      totalPositions: 2,
      criticalPositions: 1,
      coveredPositions: 2,
      uncoveredPositions: 0,
      totalSuccessors: 3,
      avgSuccessorsPerPosition: 1.5,
      readyNow: 1,
      inDevelopment: 2,
    });
  });

  it('rates bench depth per plan', () => {
    const b = successionBench(rows, NOW);
    expect(b.map((r) => [r.id, r.benchDepth])).toEqual([
      ['cfo', 'strong'],
      ['plant', 'weak'],
      ['it', 'critical'],
      ['legacy', 'adequate'],
    ]);
    expect(b[0].successors).toEqual({ ready_now: 1, '1_year': 1, '2_3_years': 0, '3_5_years': 0 });
    expect(benchDepth(viewPlan(plan({ successors: [{}] }), NOW))).toBe('weak');
  });

  it('scores position risk from successor gap, criticality, retirement and replacement', () => {
    const [cfo, plant, it] = positionRows(rows.slice(0, 3), NOW);
    // ready-now successor (0), critical (100), retiring (100), replacement unknown (50)
    expect(cfo.risk.components).toEqual({
      successorGap: 0,
      criticality: 100,
      retirement: 100,
      replacement: 50,
    });
    expect(cfo.risk.score).toBe(53);
    expect(cfo).toMatchObject({ status: 'covered', readySuccessors: 2, retirementRisk: true });
    expect(plant).toMatchObject({ status: 'developing', readySuccessors: 0 });
    expect(plant.risk.actions).toContain('Develop a successor who can be ready within a year');
    expect(it).toMatchObject({ status: 'no_successor' });
    expect(it.risk.components.successorGap).toBe(100);
    expect(it.risk.actions[0]).toBe('Name at least one successor');
    expect(riskLevelOf(80)).toBe('critical');
    expect(riskLevelOf(40)).toBe('medium');
  });

  it('validates plan edits', () => {
    expect(
      sanitizePlanPatch({
        criticality: 'high',
        timeToFill: '90',
        requiredSkills: [' SAP ', ''],
        successors: [{ employeeName: 'A', readiness: '1_year' }],
      }),
    ).toEqual({
      criticality: 'high',
      timeToFill: 90,
      requiredSkills: ['SAP'],
      successors: [
        { employeeName: 'A', employeeCode: '', readiness: '1_year', risk: 'medium', priority: 1 },
      ],
    });
    expect(() => sanitizePlanPatch({ criticality: 'huge' })).toThrow('criticality must be one of');
    expect(() => sanitizePlanPatch({ companyId: 'x' })).toThrow('companyId cannot be changed here');
    expect(() =>
      sanitizePlanPatch({ successors: [{ employeeName: 'A', readiness: 'soon' }] }),
    ).toThrow('readiness must be');
    expect(() => sanitizePlanPatch({ positionTitle: ' ' })).toThrow('needs a title');
  });
});
