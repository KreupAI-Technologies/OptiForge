import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PasswordChangeRequiredGuard } from '../../../../src/common/guards/password-change-required.guard';

describe('PasswordChangeRequiredGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as jest.Mocked<Reflector>;
  const guard = new PasswordChangeRequiredGuard(reflector);
  const ctx = (user?: any): any => ({
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  });

  beforeEach(() => jest.resetAllMocks());

  it('ignores anonymous requests and users with no pending change', () => {
    expect(guard.canActivate(ctx())).toBe(true);
    expect(guard.canActivate(ctx({ id: 'u1', mustChangePassword: false }))).toBe(true);
  });

  it('blocks a user who must change their password on ordinary routes', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(() => guard.canActivate(ctx({ id: 'u1', mustChangePassword: true }))).toThrow(
      ForbiddenException,
    );
  });

  it('lets that user reach routes marked for the password-change flow', () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    expect(guard.canActivate(ctx({ id: 'u1', mustChangePassword: true }))).toBe(true);
  });
});
