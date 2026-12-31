import { PasswordChangeReason } from '../entities/password-history.entity';
import { LicenseService } from './license.service';
import { AuditAction } from '../entities/audit-log.entity';
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { ChangePasswordDto, ResetPasswordDto } from '../dto/change-password.dto';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { User, UserStatus } from '../entities/user.entity';
import { AuditLogService } from './audit-log.service';
import { PasswordHistoryService } from './password-history.service';
import { UserRoleService } from './user-role.service';
import { UserSessionService } from './user-session.service';
import { PasswordPolicyService } from './password-policy.service';
import {
  passwordExpired,
  passwordProblemMessage,
  passwordProblems,
  PasswordRules,
} from './password-rules';
import { TenantContext } from '../../../common/tenancy/tenant-context';

/** Statuses that end the user's open sessions when an edit sets them. */
const BLOCKED_STATUSES: ReadonlySet<string> = new Set([
  UserStatus.INACTIVE,
  UserStatus.SUSPENDED,
  UserStatus.LOCKED,
]);

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly repository: Repository<User>,
    private readonly passwordHistoryService: PasswordHistoryService,
    private readonly auditLogService: AuditLogService,
    private readonly userRoleService: UserRoleService,
    private readonly sessions: UserSessionService,
    @Optional() private readonly policies?: PasswordPolicyService,
    @Optional() private readonly licences?: LicenseService,
  ) {}

  /** The company's saved password policy, if it has one. */
  private async rules(companyId: string | null | undefined): Promise<PasswordRules | null> {
    const policy = this.policies ? await this.policies.rulesFor(companyId ?? null) : null;
    // A policy switched off leaves the built-in floor.
    return policy?.extra?.enabled === false ? null : policy;
  }

  /** Refuses a new password the company's policy doesn't allow. */
  private async assertPasswordAllowed(
    companyId: string | null | undefined,
    password: string,
    username?: string | null,
    about: (string | null | undefined)[] = [],
  ): Promise<PasswordRules | null> {
    const rules = await this.rules(companyId);
    if (rules) {
      const problems = passwordProblems(rules, password, username, about);
      if (problems.length) throw new BadRequestException(passwordProblemMessage(problems));
    }
    return rules;
  }

  /**
   * Failed-login limits: the company's policy when it set them, else the
   * server defaults the caller passes in.
   */
  async loginLimits(
    user: Pick<User, 'companyId'>,
    defaults: { maxAttempts: number; lockoutMinutes: number },
  ): Promise<{ maxAttempts: number; lockoutMinutes: number }> {
    const rules = await this.rules(user.companyId);
    return {
      maxAttempts:
        Number(rules?.lockoutThreshold) > 0
          ? Number(rules!.lockoutThreshold)
          : defaults.maxAttempts,
      lockoutMinutes:
        Number(rules?.lockoutDurationMinutes) > 0
          ? Number(rules!.lockoutDurationMinutes)
          : defaults.lockoutMinutes,
    };
  }

  /**
   * After a good password: when it is older than the company's policy
   * allows, the user must change it before using the app.
   */
  async flagExpiredPassword(
    user: Pick<User, 'id' | 'companyId' | 'passwordChangedAt' | 'mustChangePassword'>,
  ): Promise<boolean> {
    if (user.mustChangePassword) return false;
    const rules = await this.rules(user.companyId);
    if (!rules || !passwordExpired(rules, user.passwordChangedAt)) return false;
    await this.repository.update(user.id, { mustChangePassword: true });
    return true;
  }

  async create(createDto: CreateUserDto, createdBy?: string): Promise<User> {
    // Check if username or email already exists
    const existing = await this.repository.findOne({
      where: [{ username: createDto.username }, { email: createDto.email }],
    });

    if (existing) {
      if (existing.username === createDto.username) {
        throw new ConflictException('Username already exists');
      }
      throw new ConflictException('Email already exists');
    }

    await this.assertPasswordAllowed(
      createDto.companyId ?? TenantContext.companyId(),
      createDto.password,
      createDto.username,
      [createDto.firstName, createDto.lastName, createDto.email],
    );
    await this.licences?.assertSeatForStatusChange(
      createDto.companyId ?? TenantContext.companyId(),
      null,
      (createDto as { status?: string }).status ?? UserStatus.PENDING_ACTIVATION,
      Boolean((createDto as { isSystemAdmin?: boolean }).isSystemAdmin),
    );

    // Hash password
    const passwordHash = await bcrypt.hash(createDto.password, 10);

    // Create user
    const { joinDate, ...fields } = createDto;
    const user = this.repository.create({
      ...fields,
      ...(joinDate ? { metadata: { joinDate } } : {}),
      passwordHash,
      fullName: `${createDto.firstName} ${createDto.lastName}`,
      createdBy,
      passwordChangedAt: new Date(),
    });

    const savedUser = await this.repository.save(user);

    // Save password history
    await this.passwordHistoryService.createHistory(
      savedUser.id,
      passwordHash,
      PasswordChangeReason.FIRST_LOGIN,
    );

    // Assign roles if provided
    if (createDto.roleIds && createDto.roleIds.length > 0) {
      await this.userRoleService.assignRoles(savedUser.id, createDto.roleIds, createdBy);
    }

    // Log audit
    await this.auditLogService.log({
      userId: savedUser.id,
      username: savedUser.username,
      module: 'it-admin',
      action: AuditAction.CREATE,
      description: `User ${savedUser.username} created`,
      entityType: 'User',
      entityId: savedUser.id,
      entityName: savedUser.fullName,
    });

    return savedUser;
  }

  async findAll(filters?: any): Promise<User[]> {
    const query = this.repository.createQueryBuilder('user');

    if (filters?.status) {
      query.andWhere('user.status = :status', { status: filters.status });
    }

    if (filters?.userType) {
      query.andWhere('user.userType = :userType', { userType: filters.userType });
    }

    if (filters?.department) {
      query.andWhere('user.department = :department', {
        department: filters.department,
      });
    }

    if (filters?.search) {
      query.andWhere(
        '(user.username ILIKE :search OR user.email ILIKE :search OR user.fullName ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    query.orderBy('user.fullName', 'ASC');

    return await query.getMany();
  }

  async findOne(id: string): Promise<User> {
    const user = await this.repository.findOne({
      where: { id },
      relations: [
        'userRoles',
        'userRoles.role',
        'userRoles.role.rolePermissions',
        'userRoles.role.rolePermissions.permission',
      ],
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  /**
   * Record a failed password attempt and lock the account once the limit is
   * reached. Returns the lock expiry when the account is (now) locked.
   */
  async recordFailedLogin(
    user: Pick<User, 'id'>,
    maxAttempts: number,
    lockoutMinutes: number,
  ): Promise<Date | null> {
    // One atomic UPDATE, so concurrent wrong passwords can't overwrite each
    // other's increment and slip past the limit.
    const reachesLimit = '"failedLoginAttempts" + 1 >= :maxAttempts';
    const result = await this.repository
      .createQueryBuilder()
      .update(User)
      .set({
        failedLoginAttempts: () =>
          `CASE WHEN ${reachesLimit} THEN 0 ELSE "failedLoginAttempts" + 1 END`,
        lockedUntil: () => `CASE WHEN ${reachesLimit} THEN :lockUntil ELSE "lockedUntil" END`,
      } as any)
      .where('id = :id', { id: user.id })
      .setParameters({ maxAttempts, lockUntil: new Date(Date.now() + lockoutMinutes * 60_000) })
      .returning(['failedLoginAttempts', 'lockedUntil'])
      .execute();
    const row = Array.isArray(result.raw) ? result.raw[0] : undefined;
    if (!row?.lockedUntil) {
      return null;
    }
    const lockedUntil = new Date(row.lockedUntil);
    return lockedUntil.getTime() > Date.now() ? lockedUntil : null;
  }

  /** Clear failed-attempt counters after a successful login. */
  async recordSuccessfulLogin(userId: string): Promise<void> {
    await this.repository.update(userId, {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    } as any);
  }

  async findByUsername(username: string): Promise<User> {
    const user = await this.repository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.username = :username', { username })
      .getOne();

    if (!user) {
      throw new NotFoundException(`User ${username} not found`);
    }

    return user;
  }

  /**
   * The account someone means on the sign-in page: its username, or its
   * e-mail address in any letter case. An exact username wins, so nobody can
   * take over a sign-in name by registering it as an e-mail address. Null
   * when nothing, or more than one account, matches.
   */
  async findForSignIn(login: string): Promise<User | null> {
    const name = login.trim();
    const find = (where: string) =>
      this.repository
        .createQueryBuilder('user')
        .addSelect('user.passwordHash')
        .where(where, { name })
        .take(2)
        .getMany();
    const [exact] = await find('user.username = :name');
    if (exact) return exact;
    if (!name.includes('@')) return null;
    const matches = await find('LOWER(user.email) = LOWER(:name)');
    return matches.length === 1 ? matches[0] : null;
  }

  async findByEmail(email: string): Promise<User> {
    const user = await this.repository.findOne({ where: { email } });

    if (!user) {
      throw new NotFoundException(`User with email ${email} not found`);
    }

    return user;
  }

  async update(id: string, updateDto: UpdateUserDto, updatedBy?: string): Promise<User> {
    const user = await this.findOne(id);

    // If email is being changed, check for conflicts
    if (updateDto.email && updateDto.email !== user.email) {
      const existing = await this.repository.findOne({
        where: { email: updateDto.email },
      });
      if (existing) {
        throw new ConflictException('Email already exists');
      }
    }

    const oldValues = { ...user };
    if ((updateDto as { status?: string }).status !== undefined) {
      await this.licences?.assertSeatForStatusChange(
        user.companyId,
        user.status,
        (updateDto as { status?: string }).status,
        user.isSystemAdmin,
      );
    }
    Object.assign(user, updateDto, { updatedBy });

    if (updateDto.firstName || updateDto.lastName) {
      user.fullName = `${user.firstName} ${user.lastName}`;
    }

    const updated = await this.repository.save(user);
    if (oldValues.status !== updated.status && BLOCKED_STATUSES.has(updated.status)) {
      await this.sessions.endAllForUser(
        id,
        `Account ${String(updated.status).toLowerCase()}`,
        updatedBy ?? 'system',
      );
    }

    // Log audit
    await this.auditLogService.log({
      userId: updated.id,
      username: updated.username,
      module: 'it-admin',
      action: AuditAction.UPDATE,
      description: `User ${updated.username} updated`,
      entityType: 'User',
      entityId: updated.id,
      entityName: updated.fullName,
      oldValues,
      newValues: updated,
    });

    return updated;
  }

  /**
   * `keepSid` is the session the change was made from: it stays signed in,
   * every other session of the user is ended.
   */
  async changePassword(
    id: string,
    changePasswordDto: ChangePasswordDto,
    keepSid?: string | null,
  ): Promise<{ message: string }> {
    const user = await this.repository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    // Verify current password
    const isValid = await bcrypt.compare(changePasswordDto.currentPassword, user.passwordHash);

    if (!isValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    // Verify new password confirmation
    if (changePasswordDto.newPassword !== changePasswordDto.confirmPassword) {
      throw new BadRequestException('New passwords do not match');
    }

    // Check if new password is same as current
    const isSame = await bcrypt.compare(changePasswordDto.newPassword, user.passwordHash);

    if (isSame) {
      throw new BadRequestException('New password cannot be the same as current password');
    }

    const rules = await this.assertPasswordAllowed(
      user.companyId,
      changePasswordDto.newPassword,
      user.username,
      [user.firstName, user.lastName, user.email],
    );

    // Check password history (the policy's count, else the last 5)
    const historyCount = rules ? Number(rules.historyCount) || 0 : 5;
    const canUse =
      historyCount <= 0 ||
      (await this.passwordHistoryService.canUsePassword(
        id,
        changePasswordDto.newPassword,
        historyCount,
      ));

    if (!canUse) {
      throw new BadRequestException(
        'Password was used recently. Please choose a different password',
      );
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(changePasswordDto.newPassword, 10);

    // Update user
    user.passwordHash = passwordHash;
    user.passwordChangedAt = new Date();
    user.mustChangePassword = false;
    await this.repository.save(user);

    // Save to history
    await this.passwordHistoryService.createHistory(
      id,
      passwordHash,
      PasswordChangeReason.USER_INITIATED,
    );
    await this.sessions.endAllForUser(id, 'Password changed', user.username, keepSid);

    // Log audit
    await this.auditLogService.log({
      userId: id,
      username: user.username,
      module: 'it-admin',
      action: AuditAction.PASSWORD_CHANGE,
      description: `User ${user.username} changed password`,
      entityType: 'User',
      entityId: id,
      entityName: user.fullName,
    });

    return { message: 'Password changed successfully' };
  }

  async resetPassword(
    id: string,
    resetPasswordDto: ResetPasswordDto,
    resetBy?: string,
  ): Promise<{ message: string }> {
    const user = await this.findOne(id);

    // Verify password confirmation
    if (resetPasswordDto.newPassword !== resetPasswordDto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    await this.assertPasswordAllowed(user.companyId, resetPasswordDto.newPassword, user.username, [
      user.firstName,
      user.lastName,
      user.email,
    ]);

    // Hash new password
    const passwordHash = await bcrypt.hash(resetPasswordDto.newPassword, 10);

    // Update user
    user.passwordHash = passwordHash;
    user.passwordChangedAt = new Date();
    user.mustChangePassword = true;
    user.failedLoginAttempts = 0;
    user.lockedUntil = null as unknown as Date;
    await this.repository.save(user);

    // Save to history
    await this.passwordHistoryService.createHistory(
      id,
      passwordHash,
      PasswordChangeReason.ADMIN_RESET,
      resetBy,
    );
    await this.sessions.endAllForUser(id, 'Password reset by an administrator', resetBy ?? 'admin');

    // Log audit
    await this.auditLogService.log({
      userId: id,
      username: user.username,
      module: 'it-admin',
      action: AuditAction.PASSWORD_RESET,
      description: `User ${user.username} password reset by admin`,
      entityType: 'User',
      entityId: id,
      entityName: user.fullName,
    });

    return { message: 'Password reset successfully. User must change password on next login' };
  }

  async activate(id: string, activatedBy?: string): Promise<User> {
    const user = await this.findOne(id);
    await this.licences?.assertSeatForStatusChange(
      user.companyId,
      user.status,
      UserStatus.ACTIVE,
      user.isSystemAdmin,
    );

    user.status = UserStatus.ACTIVE;
    user.activatedAt = new Date();
    user.activatedBy = activatedBy ?? 'SYSTEM';

    const updated = await this.repository.save(user);

    // Log audit
    await this.auditLogService.log({
      userId: id,
      username: user.username,
      module: 'it-admin',
      action: AuditAction.ACTIVATE,
      description: `User ${user.username} activated`,
      entityType: 'User',
      entityId: id,
      entityName: user.fullName,
    });

    return updated;
  }

  async deactivate(id: string, reason: string, deactivatedBy?: string): Promise<User> {
    const user = await this.findOne(id);

    user.status = UserStatus.INACTIVE;
    user.deactivatedAt = new Date();
    user.deactivatedBy = deactivatedBy ?? 'SYSTEM';
    user.deactivationReason = reason;

    const updated = await this.repository.save(user);
    await this.sessions.endAllForUser(
      id,
      `Account deactivated: ${reason}`,
      deactivatedBy ?? 'system',
    );

    // Log audit
    await this.auditLogService.log({
      userId: id,
      username: user.username,
      module: 'it-admin',
      action: AuditAction.DEACTIVATE,
      description: `User ${user.username} deactivated: ${reason}`,
      entityType: 'User',
      entityId: id,
      entityName: user.fullName,
    });

    return updated;
  }

  async suspend(id: string, suspendedBy?: string): Promise<User> {
    const user = await this.findOne(id);

    user.status = UserStatus.SUSPENDED;

    const updated = await this.repository.save(user);
    await this.sessions.endAllForUser(id, 'Account suspended', suspendedBy ?? 'system');

    // Log audit
    await this.auditLogService.log({
      userId: id,
      username: user.username,
      module: 'it-admin',
      action: AuditAction.SUSPEND,
      description: `User ${user.username} suspended`,
      entityType: 'User',
      entityId: id,
      entityName: user.fullName,
    });

    return updated;
  }

  async unlock(id: string, unlockedBy?: string): Promise<User> {
    const user = await this.findOne(id);
    await this.licences?.assertSeatForStatusChange(
      user.companyId,
      user.status,
      UserStatus.ACTIVE,
      user.isSystemAdmin,
    );

    user.status = UserStatus.ACTIVE;
    user.failedLoginAttempts = 0;
    user.lockedUntil = null as unknown as Date;

    const updated = await this.repository.save(user);

    // Log audit
    await this.auditLogService.log({
      userId: id,
      username: user.username,
      module: 'it-admin',
      action: AuditAction.UNLOCK,
      description: `User ${user.username} unlocked`,
      entityType: 'User',
      entityId: id,
      entityName: user.fullName,
    });

    return updated;
  }

  async remove(id: string): Promise<void> {
    const user = await this.findOne(id);
    await this.repository.remove(user);
  }
}
