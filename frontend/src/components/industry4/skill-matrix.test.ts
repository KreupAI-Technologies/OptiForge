import { skillBucket, toSkillMatrix } from './skill-matrix';
import { ergonomicSummary } from './ErgonomicAlerts';

const now = new Date('2026-12-19T00:00:00Z');

describe('skill matrix from HR records', () => {
  it('buckets categories by name', () => {
    expect(skillBucket('Workplace Safety')).toBe('safety');
    expect(skillBucket('Quality')).toBe('quality');
    expect(skillBucket('Behavioural')).toBe('soft_skills');
    expect(skillBucket('Production', 'CNC turning')).toBe('operational');
    expect(skillBucket('Software')).toBe('technical');
  });

  it('employees with assessed skills, targets from gaps (department first), certificate status by expiry', () => {
    const v = toSkillMatrix(
      [
        { id: 's1', name: 'Welding', category: { name: 'Production' } },
        { id: 's2', name: 'Forklift', category: { name: 'Safety' } },
        { id: 's3', name: 'Unused', category: { name: 'Other' } },
      ],
      [
        { id: 'u1', employeeId: 'e1', skillId: 's1', proficiencyLevel: 2, lastAssessmentDate: '2026-10-01', verifiedByName: 'Lead' },
        { id: 'u2', employeeId: 'e1', skillId: 's2', proficiencyLevel: 4, certificateNumber: 'C-1', certificationExpiryDate: '2027-01-05', skill: { name: 'Forklift' } },
        { id: 'u3', employeeId: 'e2', skillId: 's1', proficiencyLevel: 9, isEnabled: false },
      ],
      [
        { id: 'e1', firstName: 'Asha', lastName: 'K', departmentId: 'd1', department: { name: 'Fabrication' }, designation: { title: 'Welder' } },
        { id: 'e2', fullName: 'Ravi', departmentId: 'd2' },
      ],
      [
        { skillId: 's1', requiredProficiencyLevel: 3 },
        { skillId: 's1', departmentId: 'd1', requiredProficiencyLevel: 4 },
      ],
      now,
    );
    expect(v.skills.map((s) => [s.id, s.category, s.requiredLevel])).toEqual([
      ['s1', 'operational', 4],
      ['s2', 'safety', 0],
    ]);
    expect(v.employees).toHaveLength(1);
    const e = v.employees[0];
    expect(e).toMatchObject({ name: 'Asha K', department: 'Fabrication', role: 'Welder' });
    expect(e.skills.find((s) => s.skillId === 's1')).toMatchObject({ currentLevel: 2, targetLevel: 4, assessedBy: 'Lead' });
    expect(e.skills.find((s) => s.skillId === 's2')).toMatchObject({ currentLevel: 4, targetLevel: 4 });
    expect(e.certifications).toEqual([expect.objectContaining({ name: 'Forklift', status: 'expiring' })]);
  });
});

describe('ergonomic summary', () => {
  it('orders open alerts by severity then newest and counts follow-ups due', () => {
    const s = ergonomicSummary([
      { id: 'a', status: 'active', severity: 'medium', category: 'posture', triggeredAt: '2026-12-18' },
      { id: 'b', status: 'acknowledged', severity: 'critical', category: 'force', triggeredAt: '2026-12-10' },
      { id: 'c', status: 'resolved', severity: 'high', category: 'force', triggeredAt: '2026-12-01' },
      { id: 'd', status: 'active', severity: 'medium', category: 'posture', triggeredAt: '2026-12-19', followUpRequired: true, followUpDate: '2020-01-01' },
    ]);
    expect(s.open.map((a) => a.id)).toEqual(['b', 'd', 'a']);
    expect([s.critical, s.unacknowledged, s.followUpsDue, s.resolved]).toEqual([1, 2, 1, 1]);
    expect(s.byCategory).toEqual([{ category: 'force', count: 1 }, { category: 'posture', count: 2 }]);
  });
});
