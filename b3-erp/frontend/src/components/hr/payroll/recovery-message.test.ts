import { recoveryMessage } from './PayrollRunsBoard';

describe('recoveryMessage', () => {
  it('reports what a paid run could not settle', () => {
    expect(recoveryMessage({ payrollNumber: 'PR-1', metadata: { recoveryErrors: ['LN-1: Waived'] } } as any)).toBe(
      'PR-1: 1 recovery could not be settled (LN-1: Waived)',
    );
    expect(recoveryMessage({ payrollNumber: 'PR-1', metadata: null } as any)).toBe(
      'PR-1: loan, advance and bonus recoveries settled',
    );
  });
});
