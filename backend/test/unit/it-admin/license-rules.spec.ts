import {
  holdsSeat,
  licenceModuleOf,
  moduleAllowed,
  subscriptionProblems,
  subscriptionState,
} from '../../../src/modules/it-admin/services/license';
import { LicenseService } from '../../../src/modules/it-admin/services/license.service';
import { moduleOfPath } from '../../../src/common/access/access-policy';

describe('licence rules', () => {
  it('no subscription or no module list = everything', () => {
    expect(moduleAllowed(null, 'FINANCE')).toBe(true);
    expect(moduleAllowed({ modules: null }, 'FINANCE')).toBe(true);
  });

  it('licensed modules only; administration and self-service always', () => {
    const sub = { modules: ['SALES', 'HR'] };
    expect(moduleAllowed(sub, 'SALES')).toBe(true);
    expect(moduleAllowed(sub, 'FINANCE')).toBe(false);
    expect(moduleAllowed(sub, 'HR_CONFIDENTIAL')).toBe(true);
    expect(moduleAllowed(sub, 'ADMIN')).toBe(true);
    expect(moduleAllowed(sub, 'AUTHENTICATED')).toBe(true);
    expect(licenceModuleOf('HR_CONFIDENTIAL')).toBe('HR');
  });

  it('maps routes to modules', () => {
    expect(moduleOfPath('finance/invoices/:id')).toBe('FINANCE');
    expect(moduleOfPath('auth/login')).toBe('AUTHENTICATED');
  });

  it('subscription state over time', () => {
    const sub = { validUntil: '2027-01-31', graceDays: 10 };
    expect(subscriptionState(null)).toBe('unlimited');
    expect(subscriptionState(sub, new Date('2026-11-01T00:00:00Z'))).toBe('active');
    expect(subscriptionState(sub, new Date('2027-01-15T00:00:00Z'))).toBe('expiring');
    expect(subscriptionState(sub, new Date('2027-02-05T00:00:00Z'))).toBe('grace');
    expect(subscriptionState(sub, new Date('2027-02-11T00:00:00Z'))).toBe('expired');
  });

  it('who holds a seat', () => {
    expect(holdsSeat('Active')).toBe(true);
    expect(holdsSeat('Pending Activation')).toBe(true);
    expect(holdsSeat('Locked')).toBe(true);
    expect(holdsSeat('Inactive')).toBe(false);
    expect(holdsSeat('Suspended')).toBe(false);
  });

  it('validates subscription input', () => {
    expect(subscriptionProblems({ seatLimit: 0 })).toHaveLength(1);
    expect(subscriptionProblems({ seatLimit: 2.5 })).toHaveLength(1);
    expect(subscriptionProblems({ modules: ['SALES', 'NOPE'] })).toEqual(['Unknown modules: NOPE']);
    expect(subscriptionProblems({ validUntil: '31/01/2027' })).toHaveLength(1);
    expect(subscriptionProblems({ graceDays: 120 })).toHaveLength(1);
    expect(
      subscriptionProblems({
        seatLimit: 25,
        modules: ['SALES'],
        validUntil: '2027-01-31',
        graceDays: 14,
      }),
    ).toEqual([]);
  });

  it('refuses a new seat holder only when seats are full and the move takes a seat', async () => {
    const subs = { findOne: jest.fn().mockResolvedValue({ companyId: 'c1', seatLimit: 2 }) };
    const users = { count: jest.fn().mockResolvedValue(2) };
    const svc = new LicenseService(subs as any, users as any);
    await expect(svc.assertSeatForStatusChange('c1', null, 'Active')).rejects.toThrow(
      /All 2 user seats/,
    );
    await expect(svc.assertSeatForStatusChange('c1', 'Locked', 'Active')).resolves.toBeUndefined();
    await expect(
      svc.assertSeatForStatusChange('c1', 'Active', 'Inactive'),
    ).resolves.toBeUndefined();
    await expect(
      svc.assertSeatForStatusChange('c1', null, 'Active', true),
    ).resolves.toBeUndefined();
    users.count.mockResolvedValue(1);
    await expect(
      svc.assertSeatForStatusChange('c1', 'Inactive', 'Active'),
    ).resolves.toBeUndefined();
  });
});
