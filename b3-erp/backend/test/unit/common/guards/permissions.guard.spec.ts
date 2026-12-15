import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../../../../src/common/guards/permissions.guard';

describe('PermissionsGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() } as unknown as jest.Mocked<Reflector>;
  const userService = { findOne: jest.fn() };
  const guard = new PermissionsGuard(reflector, userService as any);

  const ctx = (user?: any): any => ({
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  });

  const withPermissions = (codes: string[], extra: any = {}) => ({
    userRoles: [
      { role: { rolePermissions: codes.map((code) => ({ permission: { code } })) } },
      { role: null },
      { role: { rolePermissions: [{ permission: null }] } },
    ],
    ...extra,
  });

  beforeEach(() => jest.resetAllMocks());

  it('allows routes that declare no permissions', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    await expect(guard.canActivate(ctx())).resolves.toBe(true);
  });

  it('denies when there is no authenticated user or the user no longer exists', async () => {
    reflector.getAllAndOverride.mockReturnValue(['finance.post']);
    await expect(guard.canActivate(ctx())).resolves.toBe(false);
    userService.findOne.mockResolvedValue(null);
    await expect(guard.canActivate(ctx({ id: 'u1' }))).resolves.toBe(false);
  });

  it('allows a user holding every required permission', async () => {
    reflector.getAllAndOverride.mockReturnValue(['finance.post', 'finance.read']);
    userService.findOne.mockResolvedValue(withPermissions(['finance.post', 'finance.read']));
    await expect(guard.canActivate(ctx({ id: 'u1' }))).resolves.toBe(true);
  });

  it('forbids a user missing any required permission', async () => {
    reflector.getAllAndOverride.mockReturnValue(['finance.post', 'finance.read']);
    userService.findOne.mockResolvedValue(withPermissions(['finance.read']));
    await expect(guard.canActivate(ctx({ id: 'u1' }))).rejects.toThrow(ForbiddenException);
  });

  it('forbids a user with no roles', async () => {
    reflector.getAllAndOverride.mockReturnValue(['finance.read']);
    userService.findOne.mockResolvedValue({ userRoles: undefined });
    await expect(guard.canActivate(ctx({ id: 'u1' }))).rejects.toThrow(ForbiddenException);
  });

  it('lets super admins and system admins through', async () => {
    reflector.getAllAndOverride.mockReturnValue(['anything']);
    userService.findOne.mockResolvedValueOnce(withPermissions(['SUPER_ADMIN']));
    await expect(guard.canActivate(ctx({ id: 'u1' }))).resolves.toBe(true);
    userService.findOne.mockResolvedValueOnce(withPermissions(['*']));
    await expect(guard.canActivate(ctx({ id: 'u1' }))).resolves.toBe(true);
    userService.findOne.mockResolvedValueOnce(withPermissions([], { isSystemAdmin: true }));
    await expect(guard.canActivate(ctx({ id: 'u1' }))).resolves.toBe(true);
  });
});
