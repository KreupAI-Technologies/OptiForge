import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException, NotFoundException } from '@nestjs/common';

import * as bcrypt from 'bcryptjs';
import { UserSessionService } from '../../src/modules/it-admin/services/user-session.service';
import { AuthService } from '../../src/modules/auth/auth.service';
import { UserService } from '../../src/modules/it-admin/services/user.service';
import { UserFactory } from '../factories/user.factory';
import { UserStatus } from '../../src/modules/it-admin/entities/user.entity';
import { createMockService } from '../utils/test-setup';

jest.mock('bcryptjs');

describe('AuthService', () => {
    let service: AuthService;
    let userService: jest.Mocked<UserService>;
    let jwtService: jest.Mocked<JwtService>;
    let configService: jest.Mocked<ConfigService>;

    let sessions: { start: jest.Mock; rotate: jest.Mock; endBySid: jest.Mock };

    beforeEach(async () => {
        userService = createMockService<UserService>([
            'findByUsername', 'findOne', 'recordFailedLogin', 'recordSuccessfulLogin', 'loginLimits', 'flagExpiredPassword',
        ]);
        // No company password policy: the server defaults pass through.
        userService.loginLimits.mockImplementation(async (_u: any, d: any) => d);
        userService.flagExpiredPassword.mockResolvedValue(false);
        jwtService = createMockService<JwtService>(['sign', 'verify', 'decode']);
        sessions = {
            start: jest.fn(async () => ({})),
            rotate: jest.fn(async () => 'next-jti'),
            endBySid: jest.fn(async () => undefined),
        };
        configService = createMockService<ConfigService>(['get']);
        // Default: no dedicated refresh secret configured → falls back to JWT_SECRET.
        configService.get.mockImplementation((key: string, def?: any) => {
            if (key === 'JWT_SECRET') return 'test-secret';
            if (key === 'JWT_REFRESH_EXPIRES_IN') return def ?? '7d';
            return def;
        });

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                AuthService,
                {
                    provide: UserService,
                    useValue: userService,
                },
                {
                    provide: JwtService,
                    useValue: jwtService,
                },
                {
                    provide: ConfigService,
                    useValue: configService,
                },
                {
                    provide: UserSessionService,
                    useValue: sessions,
                },
            ],
        }).compile();

        service = module.get<AuthService>(AuthService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('validateUser', () => {
        it('should return user info without passwordHash if validation successful', async () => {
            const user = UserFactory.create({ passwordHash: 'hashedPassword' });
            userService.findByUsername.mockResolvedValue(user as any);
            (bcrypt.compare as jest.Mock).mockResolvedValue(true);

            const result = await service.validateUser(user.username, 'password123');

            expect(result).not.toHaveProperty('passwordHash');
            expect(result.username).toBe(user.username);
            expect(userService.findByUsername).toHaveBeenCalledWith(user.username);
            expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hashedPassword');
        });

        it.each([UserStatus.INACTIVE, UserStatus.SUSPENDED, UserStatus.LOCKED])(
            'refuses a %s account even with the right password',
            async (status) => {
                const user = UserFactory.create({ passwordHash: 'hashedPassword', status });
                userService.findByUsername.mockResolvedValue(user as any);
                (bcrypt.compare as jest.Mock).mockResolvedValue(true);

                expect(await service.validateUser(user.username, 'password123')).toBeNull();
                expect(userService.recordSuccessfulLogin).not.toHaveBeenCalled();
            },
        );

        it('lets a Pending Activation account sign in (first sign-in)', async () => {
            const user = UserFactory.create({ passwordHash: 'h', status: UserStatus.PENDING_ACTIVATION });
            userService.findByUsername.mockResolvedValue(user as any);
            (bcrypt.compare as jest.Mock).mockResolvedValue(true);

            expect(await service.validateUser(user.username, 'pw')).not.toBeNull();
        });

        it('should return null if password does not match', async () => {
            const user = UserFactory.create({ passwordHash: 'hashedPassword' });
            userService.findByUsername.mockResolvedValue(user as any);
            (bcrypt.compare as jest.Mock).mockResolvedValue(false);

            const result = await service.validateUser(user.username, 'wrongPassword');

            expect(result).toBeNull();
        });

        it('should return null if user not found', async () => {
            userService.findByUsername.mockRejectedValue(new NotFoundException('User not found'));

            const result = await service.validateUser('nonexistent', 'anyPassword');

            expect(result).toBeNull();
        });

        it('counts a failed attempt against the account', async () => {
            const user = UserFactory.create({ passwordHash: 'h' });
            (user as any).failedLoginAttempts = 2;
            userService.findByUsername.mockResolvedValue(user as any);
            userService.recordFailedLogin.mockResolvedValue(null);
            (bcrypt.compare as jest.Mock).mockResolvedValue(false);

            await service.validateUser(user.username, 'wrong');

            expect(userService.recordFailedLogin).toHaveBeenCalledWith(user, 5, 15);
            expect(userService.recordSuccessfulLogin).not.toHaveBeenCalled();
        });

        it('uses the configured attempt limit and lockout window', async () => {
            configService.get.mockImplementation((key: string, def?: any) =>
                ({ LOGIN_MAX_ATTEMPTS: '3', LOGIN_LOCKOUT_MINUTES: '30', JWT_SECRET: 's' } as any)[key] ?? def,
            );
            const user = UserFactory.create({ passwordHash: 'h' });
            userService.findByUsername.mockResolvedValue(user as any);
            userService.recordFailedLogin.mockResolvedValue(new Date());
            (bcrypt.compare as jest.Mock).mockResolvedValue(false);

            await service.validateUser(user.username, 'wrong');

            expect(userService.recordFailedLogin).toHaveBeenCalledWith(user, 3, 30);
        });

        it('refuses a locked account even with the right password, without checking it', async () => {
            const user = UserFactory.create({ passwordHash: 'h' });
            (user as any).lockedUntil = new Date(Date.now() + 60_000);
            userService.findByUsername.mockResolvedValue(user as any);
            (bcrypt.compare as jest.Mock).mockResolvedValue(true);

            expect(await service.validateUser(user.username, 'right')).toBeNull();
            expect(bcrypt.compare).not.toHaveBeenCalled();
            expect(userService.recordFailedLogin).not.toHaveBeenCalled();
        });

        it('allows login again once the lock has expired, and resets the counter', async () => {
            const user = UserFactory.create({ passwordHash: 'h' });
            (user as any).lockedUntil = new Date(Date.now() - 1000);
            userService.findByUsername.mockResolvedValue(user as any);
            (bcrypt.compare as jest.Mock).mockResolvedValue(true);

            expect(await service.validateUser(user.username, 'right')).not.toBeNull();
            expect(userService.recordSuccessfulLogin).toHaveBeenCalledWith(user.id);
        });
    });

    describe('getProfile', () => {
        it('should correctly map user roles and permissions', async () => {
            const mockUser = UserFactory.create({
                isSystemAdmin: false,
            });
            // Mock user roles and permissions
            (mockUser as any).userRoles = [
                {
                    role: {
                        code: 'INVENTORY_MANAGER',
                        rolePermissions: [
                            { permission: { code: 'STOCK_CREATE' } },
                            { permission: { code: 'STOCK_DELETE' } },
                        ],
                    },
                },
            ];

            userService.findOne.mockResolvedValue(mockUser as any);

            const profile = await service.getProfile(mockUser.id);

            expect(profile.username).toBe(mockUser.username);
            expect(profile.roles).toContain('INVENTORY_MANAGER');
            expect(profile.permissions).toContain('STOCK_CREATE');
            expect(profile.permissions).toContain('STOCK_DELETE');
            expect(profile.isSystemAdmin).toBe(false);
        });

        it('should grant all permissions (*) to a system admin', async () => {
            const mockUser = UserFactory.create({ isSystemAdmin: true });
            userService.findOne.mockResolvedValue(mockUser as any);

            const profile = await service.getProfile(mockUser.id);

            expect(profile.permissions).toContain('*');
            expect(profile.isSystemAdmin).toBe(true);
        });

        it('should grant SUPER_ADMIN permission to a user with SUPER_ADMIN role', async () => {
            const mockUser = UserFactory.create({ isSystemAdmin: false });
            (mockUser as any).userRoles = [
                {
                    role: {
                        code: 'SUPER_ADMIN',
                        rolePermissions: [],
                    },
                },
            ];
            userService.findOne.mockResolvedValue(mockUser as any);

            const profile = await service.getProfile(mockUser.id);

            expect(profile.roles).toContain('SUPER_ADMIN');
            expect(profile.permissions).toContain('*');
            expect(profile.permissions).toContain('SUPER_ADMIN');
        });
    });

    describe('login', () => {
        it('should return access_token, refresh_token and profile info', async () => {
            const user = { username: 'testuser', id: 'uuid-1' };

            // login calls getProfile which calls userService.findOne
            userService.findOne.mockResolvedValue(UserFactory.create({ id: 'uuid-1', username: 'testuser' }) as any);
            jwtService.sign.mockReturnValue('mock-jwt-token');

            const result = await service.login(user);

            expect(result.access_token).toBe('mock-jwt-token');
            expect(result.refresh_token).toBe('mock-jwt-token');
            expect(result.user.username).toBe('testuser');
            // signed twice: once for access, once for refresh
            expect(jwtService.sign).toHaveBeenCalledTimes(2);
            // one session opened, named in both tokens
            expect(sessions.start).toHaveBeenCalledWith('uuid-1', expect.objectContaining({ sid: expect.any(String), jti: expect.any(String) }), expect.any(Date), { companyId: null });
            const sid = sessions.start.mock.calls[0][1].sid;
            expect(jwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ sid }));
        });

        it('logout ends the session the refresh cookie names', async () => {
            jwtService.verify.mockReturnValue({ sub: 'uuid-1', type: 'refresh', sid: 's9', jti: 'j' } as any);
            await service.logout('cookie');
            expect(sessions.endBySid).toHaveBeenCalledWith('s9');
            jwtService.verify.mockImplementation(() => { throw new Error('bad'); });
            await expect(service.logout('garbage')).resolves.toBeUndefined();
        });
    });

    describe('currentIdentity', () => {
        it('reads roles and status from the database and reuses the answer briefly', async () => {
            userService.findOne.mockResolvedValue(UserFactory.create({ id: 'uuid-1', status: UserStatus.ACTIVE }) as any);
            const first = await service.currentIdentity('uuid-1');
            const second = await service.currentIdentity('uuid-1');
            expect(first).toMatchObject({ status: UserStatus.ACTIVE });
            expect(second).toBe(first);
            expect(userService.findOne).toHaveBeenCalledTimes(1);
        });

        it('a new sign-in drops the cached identity (password just changed)', async () => {
            userService.findOne.mockResolvedValue(
                UserFactory.create({ id: 'uuid-1', status: UserStatus.ACTIVE, mustChangePassword: true } as any) as any,
            );
            expect((await service.currentIdentity('uuid-1'))?.mustChangePassword).toBe(true);
            userService.findOne.mockResolvedValue(
                UserFactory.create({ id: 'uuid-1', status: UserStatus.ACTIVE, mustChangePassword: false } as any) as any,
            );
            jwtService.sign.mockReturnValue('t');
            await service.login({ id: 'uuid-1' });
            expect((await service.currentIdentity('uuid-1'))?.mustChangePassword).toBe(false);
        });

        it('is null for a user that no longer exists', async () => {
            userService.findOne.mockRejectedValue(new NotFoundException());
            await expect(service.currentIdentity('gone')).resolves.toBeNull();
        });
    });

    describe('refreshTokens', () => {
        it('should reject a missing refresh token', async () => {
            await expect(service.refreshTokens(undefined)).rejects.toThrow(UnauthorizedException);
        });

        it('should reject an invalid/expired refresh token', async () => {
            jwtService.verify.mockImplementation(() => {
                throw new Error('jwt expired');
            });

            await expect(service.refreshTokens('bad-token')).rejects.toThrow(UnauthorizedException);
        });

        it('should reject a token that is not of type refresh', async () => {
            jwtService.verify.mockReturnValue({ sub: 'uuid-1', username: 'testuser' } as any); // no type: 'refresh'

            await expect(service.refreshTokens('access-token-as-refresh')).rejects.toThrow(UnauthorizedException);
        });

        it('should mint a rotated pair for a valid refresh token', async () => {
            jwtService.verify.mockReturnValue({ sub: 'uuid-1', username: 'testuser', type: 'refresh', sid: 's1', jti: 'j1' } as any);
            userService.findOne.mockResolvedValue(UserFactory.create({ id: 'uuid-1', username: 'testuser' }) as any);
            jwtService.sign.mockReturnValue('rotated-token');

            const result = await service.refreshTokens('valid-refresh');

            expect(result.access_token).toBe('rotated-token');
            expect(result.refresh_token).toBe('rotated-token');
            expect(result.user.username).toBe('testuser');
            expect(sessions.rotate).toHaveBeenCalledWith('s1', 'uuid-1', 'j1', expect.any(Date), undefined);
            expect(jwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ sid: 's1', jti: 'next-jti', type: 'refresh' }), expect.anything());
        });

        it('refuses a refresh token that names no session (issued before sessions were tracked)', async () => {
            jwtService.verify.mockReturnValue({ sub: 'uuid-1', username: 'testuser', type: 'refresh' } as any);
            await expect(service.refreshTokens('old-refresh')).rejects.toThrow(UnauthorizedException);
            expect(sessions.rotate).not.toHaveBeenCalled();
        });

        it('issues nothing when the session refuses to rotate (ended or reused token)', async () => {
            jwtService.verify.mockReturnValue({ sub: 'uuid-1', username: 'testuser', type: 'refresh', sid: 's1', jti: 'old' } as any);
            userService.findOne.mockResolvedValue(UserFactory.create({ id: 'uuid-1', username: 'testuser' }) as any);
            sessions.rotate.mockRejectedValue(new UnauthorizedException());
            await expect(service.refreshTokens('replayed')).rejects.toThrow(UnauthorizedException);
            expect(jwtService.sign).not.toHaveBeenCalled();
        });

        it('ends the session of an account deactivated since sign-in', async () => {
            jwtService.verify.mockReturnValue({ sub: 'uuid-1', username: 'testuser', type: 'refresh', sid: 's1', jti: 'j1' } as any);
            userService.findOne.mockResolvedValue(
                UserFactory.create({ id: 'uuid-1', status: UserStatus.SUSPENDED }) as any,
            );

            await expect(service.refreshTokens('valid-refresh')).rejects.toThrow(UnauthorizedException);
            expect(jwtService.sign).not.toHaveBeenCalled();
        });

        it('rejects a refresh token for a deleted user with 401, not 404', async () => {
            jwtService.verify.mockReturnValue({ sub: 'gone', username: 'x', type: 'refresh', sid: 's1', jti: 'j1' } as any);
            userService.findOne.mockRejectedValue(new NotFoundException());

            await expect(service.refreshTokens('valid-refresh')).rejects.toThrow(UnauthorizedException);
        });
    });

    describe('login', () => {
        it('refuses to issue tokens to a deactivated account (MFA path signs in by id)', async () => {
            userService.findOne.mockResolvedValue(
                UserFactory.create({ id: 'uuid-1', status: UserStatus.INACTIVE }) as any,
            );

            await expect(service.login({ id: 'uuid-1' })).rejects.toThrow(UnauthorizedException);
        });
    });
});

describe('tokenPermissions', () => {
    const { tokenPermissions } = jest.requireActual('../../src/modules/auth/auth.service');

    it('keeps only the wildcard grants for an administrator', () => {
        expect(tokenPermissions(['HR_VIEW', '*', 'SALES_EDIT', 'SUPER_ADMIN'])).toEqual(['*', 'SUPER_ADMIN']);
    });

    it('keeps a normal user list as is and drops junk', () => {
        expect(tokenPermissions(['HR_VIEW', 3, 'SALES_*'])).toEqual(['HR_VIEW', 'SALES_*']);
        expect(tokenPermissions(undefined)).toEqual([]);
    });
});
