import { BadRequestException } from '@nestjs/common';
import {
  passwordExpired,
  passwordProblems,
} from '../../../src/modules/it-admin/services/password-rules';
import { UserService } from '../../../src/modules/it-admin/services/user.service';

const strict = {
  minLength: 14,
  maxLength: 64,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
  expiryDays: 90,
  historyCount: 3,
  lockoutThreshold: 3,
  lockoutDurationMinutes: 60,
} as any;

describe('password policy rules', () => {
  it('lists what a password lacks', () => {
    expect(passwordProblems(strict, 'Short1!')).toEqual(['at least 14 characters']);
    expect(passwordProblems(strict, 'alllowercaseletters')).toEqual([
      'an uppercase letter',
      'a number',
      'a special character',
    ]);
    expect(passwordProblems(strict, 'Correct-Horse-9-Battery')).toEqual([]);
    expect(passwordProblems(strict, 'Jsmith-Password-9', 'jsmith')).toEqual(['not the username']);
  });

  it('refuses common passwords and the own name only when the policy says so', () => {
    const extra = { preventCommonPasswords: true, preventUserInfo: true };
    const loose = { minLength: 8 } as any;
    const about = ['Priya', 'Raghavan', 'priya.r@example.com'];
    expect(passwordProblems(loose, 'Password123!', 'pr', about)).toEqual([]);
    expect(passwordProblems({ ...loose, extra }, 'Password123!')).toEqual([
      'something less common',
    ]);
    expect(passwordProblems({ ...loose, extra }, 'Raghavan-77-x', 'pr', about)).toEqual([
      'no part of the name or e-mail',
    ]);
    expect(passwordProblems({ ...loose, extra }, 'Correct-Horse-9', 'pr', about)).toEqual([]);
  });

  it('expires passwords older than the policy allows; 0 = never', () => {
    const now = new Date('2026-12-20');
    expect(passwordExpired(strict, '2026-09-01', now)).toBe(true);
    expect(passwordExpired(strict, '2026-11-01', now)).toBe(false);
    expect(passwordExpired({ ...strict, expiryDays: 0 }, '2020-01-01', now)).toBe(false);
  });
});

describe('UserService with a company policy', () => {
  const make = (rules: any, user: any = {}) => {
    const repo = {
      update: jest.fn(async () => undefined),
      createQueryBuilder: () => ({
        addSelect() {
          return this;
        },
        where() {
          return this;
        },
        getOne: async () => ({
          id: 'u1',
          username: 'jsmith',
          companyId: 'c1',
          passwordHash: 'x',
          ...user,
        }),
      }),
    };
    const history = { canUsePassword: jest.fn(async () => true), createHistory: jest.fn() };
    const policies = { rulesFor: jest.fn(async () => rules) };
    const svc = new UserService(
      repo as any,
      history as any,
      {} as any,
      {} as any,
      {} as any,
      policies as any,
    );
    return { svc, repo, history };
  };

  it('uses the policy lockout, else the defaults', async () => {
    const { svc } = make(strict);
    expect(
      await svc.loginLimits({ companyId: 'c1' } as any, { maxAttempts: 5, lockoutMinutes: 15 }),
    ).toEqual({ maxAttempts: 3, lockoutMinutes: 60 });
    const none = make(null).svc;
    expect(
      await none.loginLimits({ companyId: 'c1' } as any, { maxAttempts: 5, lockoutMinutes: 15 }),
    ).toEqual({ maxAttempts: 5, lockoutMinutes: 15 });
  });

  it('flags an expired password for change', async () => {
    const { svc, repo } = make(strict);
    expect(
      await svc.flagExpiredPassword({
        id: 'u1',
        companyId: 'c1',
        passwordChangedAt: new Date('2020-01-01'),
        mustChangePassword: false,
      } as any),
    ).toBe(true);
    expect(repo.update).toHaveBeenCalledWith('u1', { mustChangePassword: true });
    expect(
      await make(null).svc.flagExpiredPassword({
        id: 'u1',
        companyId: 'c1',
        passwordChangedAt: new Date('2020-01-01'),
      } as any),
    ).toBe(false);
  });

  it('refuses a new password the policy does not allow and uses its history count', async () => {
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Old-Password-1!', 4);
    const { svc, history } = make(strict, { passwordHash: hash });
    await expect(
      svc.changePassword('u1', {
        currentPassword: 'Old-Password-1!',
        newPassword: 'Short1!a',
        confirmPassword: 'Short1!a',
      } as any),
    ).rejects.toThrow(BadRequestException);
    expect(history.canUsePassword).not.toHaveBeenCalled();
  });
});

describe('MFA required by the company policy', () => {
  const { MfaService } = require('../../../src/modules/auth/mfa/mfa.service');
  const make = (policy: any) =>
    new MfaService(
      { manager: { getRepository: () => ({ findOne: async () => policy }) } } as any,
      {} as any,
      { get: (k: string, d?: any) => (k === 'JWT_SECRET' ? 'x'.repeat(40) : d) } as any,
    );

  it('applies to every user of a company whose policy requires it', async () => {
    expect(
      await make({ mfaRequired: true }).isRequiredForUser({ companyId: 'c1' }, { roles: [] }),
    ).toBe(true);
    expect(
      await make({ mfaRequired: false }).isRequiredForUser({ companyId: 'c1' }, { roles: [] }),
    ).toBe(false);
    expect(await make(null).isRequiredForUser({ companyId: 'c1' }, { roles: [] })).toBe(false);
    expect(await make(null).isRequiredForUser({ companyId: null }, { isSystemAdmin: true })).toBe(
      true,
    );
  });
});
