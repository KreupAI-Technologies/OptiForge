import {
  applyTraining,
  matrixTotals,
} from '../../../src/modules/support/services/support-team-skills.service';

const skill = (skillName: string, level: string, certifications: string[] = []) => ({
  skillName,
  category: 'Cloud',
  level,
  yearsExperience: 2,
  certifications,
  lastUpdated: '2026-01-01',
});

describe('support team skills', () => {
  it('totals skills, experts and certifications', () => {
    expect(matrixTotals([skill('AWS', 'Expert', ['SAA']), skill('Linux', 'Beginner')])).toEqual({
      totalSkills: 2,
      expertLevel: 1,
      certifications: 1,
    });
  });

  it('adds a trained skill the agent did not have', () => {
    const out = applyTraining(
      [],
      { skill: 'Kubernetes', category: 'Cloud', targetLevel: 'Intermediate', certification: 'CKA' },
      '2026-12-17',
    );
    expect(out).toEqual([
      {
        skillName: 'Kubernetes',
        category: 'Cloud',
        level: 'Intermediate',
        yearsExperience: 0,
        certifications: ['CKA'],
        lastUpdated: '2026-12-17',
      },
    ]);
  });

  it('raises but never lowers an existing level', () => {
    const up = applyTraining(
      [skill('AWS', 'Beginner')],
      { skill: 'aws', category: null, targetLevel: 'Advanced' },
      '2026-12-17',
    );
    expect(up[0].level).toBe('Advanced');
    const keep = applyTraining(
      [skill('AWS', 'Expert')],
      { skill: 'AWS', category: null, targetLevel: 'Intermediate' },
      '2026-12-17',
    );
    expect(keep[0].level).toBe('Expert');
  });
});
