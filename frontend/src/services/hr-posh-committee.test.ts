import { avgResolutionDays, poshCommitteeIssues, type PoshCommitteeMember } from './hr-posh-committee.service';

const m = (over: Partial<PoshCommitteeMember>): PoshCommitteeMember => ({
  id: 'x', employeeId: null, name: 'N', designation: null, role: 'Member', gender: 'Female', termFrom: '2026-01-01', termTo: '2028-12-31', ...over,
});

describe('poshCommitteeIssues', () => {
  it('passes a compliant committee', () => {
    const ok = [
      m({ role: 'Presiding Officer' }),
      m({ role: 'Member', gender: 'Male' }),
      m({ role: 'Member' }),
      m({ role: 'External Member', gender: 'Male' }),
    ];
    expect(poshCommitteeIssues(ok, '2026-12-19')).toEqual([]);
  });
  it('lists what is missing', () => {
    const issues = poshCommitteeIssues(
      [m({ role: 'Presiding Officer', gender: 'Male', termFrom: '2020-01-01', termTo: '2025-01-01' }), m({ role: 'Member', gender: 'Male' })],
      '2026-12-19',
    );
    expect(issues).toEqual([
      'Needs exactly one presiding officer in term',
      'Needs at least two employee members',
      'Needs an external member (NGO or legal expert)',
      'At least half the members must be women',
      'Term longer than three years: N',
    ]);
  });
});

describe('avgResolutionDays', () => {
  it('averages closed complaints only', () => {
    expect(avgResolutionDays([
      { filedDate: '2026-01-01', actualCompletionDate: '2026-01-31' },
      { filedDate: '2026-02-01', actualCompletionDate: '2026-03-03' },
      { filedDate: '2026-02-01' },
    ])).toBe(30);
    expect(avgResolutionDays([])).toBeNull();
  });
});
