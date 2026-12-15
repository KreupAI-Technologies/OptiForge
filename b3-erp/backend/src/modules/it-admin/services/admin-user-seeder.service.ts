import { randomBytes } from 'crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { Role } from '../entities/role.entity';
import { UserRole, UserRoleStatus } from '../entities/user-role.entity';
import { User, UserStatus, UserType } from '../entities/user.entity';

/** The password every earlier build seeded; only used to detect it. */
const LEGACY_DEFAULT_ADMIN_PASSWORD = 'Admin@123';

@Injectable()
export class AdminUserSeederService implements OnModuleInit {
  private readonly logger = new Logger(AdminUserSeederService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(UserRole)
    private readonly userRoleRepository: Repository<UserRole>,
  ) {}

  async onModuleInit(): Promise<void> {
    // Demo/perf: skip boot-time seeding unless explicitly enabled (DB already populated).
    if (process.env.SEED_ON_BOOT === 'false') {
      return;
    }
    // Delay to ensure roles are seeded first
    setTimeout(() => this.seedAdminUser(), 3000);
  }

  async seedAdminUser(): Promise<void> {
    this.logger.log('Seeding default admin user...');

    const adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'admin@manufacturingos.com';
    const adminUsername = process.env.INITIAL_ADMIN_USERNAME || 'admin';
    try {
      // Check if admin user already exists
      const existingUser = await this.userRepository.findOne({
        where: [{ email: adminEmail }, { username: adminUsername }],
      });

      if (existingUser) {
        if (!existingUser.isSystemAdmin) {
          existingUser.isSystemAdmin = true;
          await this.userRepository.save(existingUser);
          this.logger.log('Updated existing admin user with isSystemAdmin: true');
        } else {
          this.logger.log('Admin user already exists with isSystemAdmin: true, skipping creation');
        }
        // After the promotion save, so that save can't write back the stale
        // mustChangePassword it loaded.
        await this.flagLegacyDefaultPassword(existingUser.id);
        // Proceed to ensure role assignment
        await this.ensureRoleAssignment(existingUser);
        return;
      }

      const credential = resolveInitialAdminPassword(process.env);
      if (!credential) {
        this.logger.warn(
          'No admin user exists and INITIAL_ADMIN_PASSWORD is not set; skipping admin creation. ' +
            'Set INITIAL_ADMIN_PASSWORD (12+ characters) for the first boot of a production deployment.',
        );
        return;
      }

      // Hash the password
      const saltRounds = 12;
      const passwordHash = await bcrypt.hash(credential.password, saltRounds);

      // Create the admin user
      const adminUser = this.userRepository.create({
        username: adminUsername,
        email: adminEmail,
        passwordHash: passwordHash,
        firstName: 'System',
        lastName: 'Administrator',
        fullName: 'System Administrator',
        phoneNumber: '+1234567890',
        employeeId: 'EMP-ADMIN-001',
        userType: UserType.INTERNAL,
        status: UserStatus.ACTIVE,
        isSystemAdmin: true,
        department: 'IT',
        designation: 'System Administrator',
        location: 'Headquarters',
        isEmailVerified: true,
        twoFactorEnabled: false,
        mustChangePassword: process.env.INITIAL_ADMIN_FORCE_PASSWORD_CHANGE !== 'false',
        activatedAt: new Date(),
        activatedBy: 'system',
        preferences: {
          language: 'en',
          timezone: 'UTC',
          dateFormat: 'DD/MM/YYYY',
          theme: 'light',
          notifications: {
            email: true,
            push: true,
            sms: false,
          },
        },
        metadata: {
          seededAt: new Date().toISOString(),
          source: 'system-seeder',
          version: '1.0',
        },
        createdBy: 'system',
      });

      const savedUser = await this.userRepository.save(adminUser);
      this.logger.log(`Created admin user: ${adminEmail}`);

      await this.ensureRoleAssignment(savedUser);

      this.logger.log('Admin user seeding completed successfully');
      if (credential.generated) {
        // Only for non-production boots without INITIAL_ADMIN_PASSWORD: a
        // one-off random password, shown once so a developer can log in.
        this.logger.warn(
          `Generated a one-time admin password for "${adminUsername}": ${credential.password} ` +
            '(non-production only; you will be asked to change it at first login).',
        );
      } else {
        this.logger.log(`Initial admin "${adminUsername}" created from INITIAL_ADMIN_PASSWORD.`);
      }
    } catch (error) {
      this.logger.error(`Failed to seed admin user: ${error.message}`);
    }
  }

  /**
   * Earlier builds seeded the admin with the well-known password "Admin@123".
   * If an existing admin still has it, force a password change at next login.
   */
  private async flagLegacyDefaultPassword(userId: string): Promise<void> {
    const withHash = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!withHash?.passwordHash) {
      return;
    }
    if (await bcrypt.compare(LEGACY_DEFAULT_ADMIN_PASSWORD, withHash.passwordHash)) {
      await this.userRepository.update(userId, { mustChangePassword: true });
      this.logger.warn(
        'The admin account still uses the old default password; it must be changed at next login.',
      );
    }
  }

  private async ensureRoleAssignment(user: User): Promise<void> {
    // Find the SUPER_ADMIN role
    const superAdminRole = await this.roleRepository.findOne({
      where: { code: 'SUPER_ADMIN' },
    });

    if (!superAdminRole) {
      this.logger.warn('SUPER_ADMIN role not found, user created without role assignment');
      return;
    }

    // Check if user-role mapping already exists
    const existingUserRole = await this.userRoleRepository.findOne({
      where: {
        userId: user.id,
        roleId: superAdminRole.id,
      },
    });

    if (!existingUserRole) {
      // Assign SUPER_ADMIN role to the admin user
      const userRole = this.userRoleRepository.create({
        userId: user.id,
        roleId: superAdminRole.id,
        status: UserRoleStatus.ACTIVE,
        isPrimary: true,
        assignedAt: new Date(),
        assignedBy: 'system',
        effectiveFrom: new Date(),
        approvedBy: 'system',
        approvedAt: new Date(),
        metadata: {
          seededAt: new Date().toISOString(),
          source: 'system-seeder',
          reason: 'Default system administrator',
        },
        createdBy: 'system',
      } as Partial<UserRole>);

      await this.userRoleRepository.save(userRole);
      this.logger.log(`Assigned SUPER_ADMIN role to admin user`);

      // Update role user count
      await this.roleRepository.increment({ id: superAdminRole.id }, 'userCount', 1);
    }
  }
}

/**
 * Work out the initial admin password.
 * - INITIAL_ADMIN_PASSWORD set: use it (must be at least 12 characters).
 * - Not set, NODE_ENV=production: null, so no admin is created and no
 *   well-known password can ever exist on a production database.
 * - Not set, any other environment: a random one-time password.
 */
export function resolveInitialAdminPassword(
  env: Record<string, string | undefined>,
): { password: string; generated: boolean } | null {
  const supplied = env.INITIAL_ADMIN_PASSWORD;
  if (supplied) {
    if (supplied.length < 12) {
      throw new Error('INITIAL_ADMIN_PASSWORD must be at least 12 characters');
    }
    return { password: supplied, generated: false };
  }
  if (env.NODE_ENV === 'production') {
    return null;
  }
  return { password: `${randomBytes(12).toString('base64url')}!a1`, generated: true };
}
