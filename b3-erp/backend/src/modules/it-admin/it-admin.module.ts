import { CompanyExportController } from './controllers/company-export.controller';
import { DataImportController } from './controllers/data-import.controller';
import { DataImportService } from './services/data-import.service';
import { CompanyExportService } from './services/company-export.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PrismaModule } from '../prisma/prisma.module';

// Entities
import { User } from './entities/user.entity';
import { Role } from './entities/role.entity';
import { Permission } from './entities/permission.entity';
import { RolePermission } from './entities/role-permission.entity';
import { UserRole } from './entities/user-role.entity';
import { AuditLog } from './entities/audit-log.entity';
import { UserSession } from './entities/user-session.entity';
import { PasswordHistory } from './entities/password-history.entity';
import { SystemConfig } from './entities/system-config.entity';
import { ComplianceRequirement } from './entities/compliance-requirement.entity';
import { ComplianceRequirementController } from './controllers/compliance-requirement.controller';
import { ComplianceRequirementService } from './services/compliance-requirement.service';
import { Notification } from './entities/notification.entity';
import { NotificationPreference } from './entities/notification-preference.entity';
import { UserPreference } from './entities/user-preference.entity';
import { AccessPolicyDef } from './entities/access-policy.entity';
import { CustomFieldDef } from './entities/custom-field.entity';
import { DocumentTemplate } from './entities/document-template.entity';
import { IntegrationConfig } from './entities/integration-config.entity';
import { IpWhitelistEntry } from './entities/ip-whitelist-entry.entity';
import { ScheduledJob } from './entities/scheduled-job.entity';
import { AutomationRule } from './entities/automation-rule.entity';
import { SecurityAlert } from './entities/security-alert.entity';
import { AlertRule } from './entities/alert-rule.entity';
import { SecuritySignalRecord } from './entities/security-signal.entity';
import { PasswordPolicy } from './entities/password-policy.entity';
import { NotificationSetting } from './entities/notification-setting.entity';
import { NotificationRule } from './entities/notification-rule.entity';
import { UserGroup } from './entities/user-group.entity';
import { LicenseFeature } from './entities/license-feature.entity';
import { LicenseUser } from './entities/license-user.entity';
import { SecurityPolicy } from './entities/security-policy.entity';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';
import { WebhookDelivery } from './entities/webhook-delivery.entity';
import { ApiEndpoint } from './entities/api-endpoint.entity';
import { BackupRecord } from './entities/backup-record.entity';
import { ExportDataset } from './entities/export-dataset.entity';
import { TwoFactorSetting } from './entities/two-factor-setting.entity';
import { TwoFactorEnrollment } from './entities/two-factor-enrollment.entity';
import { ComplianceViolation } from './entities/compliance-violation.entity';
import { CleanupTask } from './entities/cleanup-task.entity';
import { ExportTemplate } from './entities/export-template.entity';
import { ServerInstance } from './entities/server-instance.entity';
import { ServerSample } from './entities/server-sample.entity';
import { ErrorGroup } from './entities/error-group.entity';
import { ErrorOccurrence } from './entities/error-occurrence.entity';
import { EmailTestLog } from './entities/email-test-log.entity';
import { EmailSettings } from './entities/email-settings.entity';
import { EmailLog } from './entities/email-log.entity';
import { ScopedSetting } from './entities/scoped-setting.entity';

// Services
import { UserService } from './services/user.service';
import { RoleService } from './services/role.service';
import { PermissionService } from './services/permission.service';
import { RolePermissionService } from './services/role-permission.service';
import { UserRoleService } from './services/user-role.service';
import { AuditLogService } from './services/audit-log.service';
import { UserSessionService } from './services/user-session.service';
import { PasswordHistoryService } from './services/password-history.service';
import { SystemConfigService } from './services/system-config.service';
import { NotificationService } from './services/notification.service';
import { NotificationPreferenceService } from './services/notification-preference.service';
import { AdminManagementService } from './services/admin-management.service';
import { AccessPolicyService } from './services/access-policy.service';
import { CustomFieldService } from './services/custom-field.service';
import { DocumentTemplateService } from './services/document-template.service';
import { IntegrationConfigService } from './services/integration-config.service';
import { IpWhitelistService } from './services/ip-whitelist.service';
import { SystemJobsService } from './services/system-jobs.service';
import { ScheduledJobRun } from '../../common/jobs/scheduled-job-run.entity';
import { AutomationRuleService } from './services/automation-rule.service';
import { SecurityAlertService } from './services/security-alert.service';
import { AlertRuleService } from './services/alert-rule.service';
import { SecurityAlertingService } from './services/security-alerting.service';
import { PasswordPolicyService } from './services/password-policy.service';
import { NotificationSettingService } from './services/notification-setting.service';
import { NotificationRuleService } from './services/notification-rule.service';
import { UserGroupService } from './services/user-group.service';
import { LicenseFeatureService } from './services/license-feature.service';
import { LicenseUserService } from './services/license-user.service';
import { SecurityPolicyService } from './services/security-policy.service';
import { WebhookEndpointService } from './services/webhook-endpoint.service';
import { WebhookDeliveryService } from './services/webhook-delivery.service';
import { ApiEndpointService } from './services/api-endpoint.service';
import { BackupRecordService } from './services/backup-record.service';
import { ExportDatasetService } from './services/export-dataset.service';
import { TwoFactorService } from './services/two-factor.service';
import { ComplianceViolationService } from './services/compliance-violation.service';
import { CleanupTaskService } from './services/cleanup-task.service';
import { ExportTemplateService } from './services/export-template.service';
import { ServerTelemetryService } from './services/server-telemetry.service';
import { SystemHealthService } from './services/system-health.service';
import { ErrorTrackingService } from './services/error-tracking.service';
import { ErrorTrackingController } from './controllers/error-tracking.controller';
import { EmailSettingsService } from './services/email-settings.service';
import { MailTransportService } from './services/mail-transport.service';
import { ScopedSettingsService } from './services/scoped-settings.service';

// Seeders
import { RoleSeederService } from './services/role-seeder.service';
import { PermissionSeederService } from './services/permission-seeder.service';
import { SystemConfigSeederService } from './services/system-config-seeder.service';
import { RolePermissionSeederService } from './services/role-permission-seeder.service';
import { AdminUserSeederService } from './services/admin-user-seeder.service';

// Controllers
import { UserController } from './controllers/user.controller';
import { RoleController } from './controllers/role.controller';
import { PermissionController } from './controllers/permission.controller';
import { UserRoleController } from './controllers/user-role.controller';
import { AuditLogController } from './controllers/audit-log.controller';
import { UserSessionController } from './controllers/user-session.controller';
import { SystemConfigController } from './controllers/system-config.controller';
import { NotificationController } from './controllers/notification.controller';
import { NotificationPreferenceController } from './controllers/notification-preference.controller';
import { UserPreferenceController } from './controllers/user-preference.controller';
import { UserPreferenceService } from './services/user-preference.service';
import { AccessPolicyController } from './controllers/access-policy.controller';
import { CustomFieldController } from './controllers/custom-field.controller';
import { DocumentTemplateController } from './controllers/document-template.controller';
import { IntegrationConfigController } from './controllers/integration-config.controller';
import { IpWhitelistController } from './controllers/ip-whitelist.controller';
import { ScheduledJobController } from './controllers/scheduled-job.controller';
import { AutomationRuleController } from './controllers/automation-rule.controller';
import { SecurityAlertController } from './controllers/security-alert.controller';
import { AlertRuleController } from './controllers/alert-rule.controller';
import { PasswordPolicyController } from './controllers/password-policy.controller';
import { NotificationSettingController } from './controllers/notification-setting.controller';
import { NotificationRuleController } from './controllers/notification-rule.controller';
import { UserGroupController } from './controllers/user-group.controller';
import { LicenseFeatureController } from './controllers/license-feature.controller';
import { LicenseUserController } from './controllers/license-user.controller';
import { SecurityPolicyController } from './controllers/security-policy.controller';
import { WebhookEndpointController } from './controllers/webhook-endpoint.controller';
import { ApiEndpointController } from './controllers/api-endpoint.controller';
import { BackupRecordController } from './controllers/backup-record.controller';
import { ExportDatasetController } from './controllers/export-dataset.controller';
import { SystemMonitorController } from './controllers/system-monitor.controller';
import { TwoFactorController } from './controllers/two-factor.controller';
import { ComplianceViolationController } from './controllers/compliance-violation.controller';
import { CleanupTaskController } from './controllers/cleanup-task.controller';
import { ExportTemplateController } from './controllers/export-template.controller';
import { EmailSettingsController } from './controllers/email-settings.controller';

import { NotificationRuleDispatcherService } from './services/notification-rule-dispatcher.service';

@Module({
  imports: [
    PrismaModule,
    TypeOrmModule.forFeature([
      User,
      Role,
      Permission,
      RolePermission,
      UserRole,
      AuditLog,
      UserSession,
      PasswordHistory,
      SystemConfig,
      Notification,
      NotificationPreference,
      UserPreference,
      AccessPolicyDef,
      CustomFieldDef,
      DocumentTemplate,
      IntegrationConfig,
      IpWhitelistEntry,
      ScheduledJob,
      ScheduledJobRun,
      AutomationRule,
      SecurityAlert,
      AlertRule,
      SecuritySignalRecord,
      PasswordPolicy,
      NotificationSetting,
      NotificationRule,
      UserGroup,
      LicenseFeature,
      LicenseUser,
      SecurityPolicy,
      WebhookEndpoint,
      WebhookDelivery,
      ApiEndpoint,
      BackupRecord,
      ExportDataset,
      ComplianceRequirement,
      TwoFactorSetting,
      TwoFactorEnrollment,
      ComplianceViolation,
      CleanupTask,
      ExportTemplate,
      ServerInstance,
      ServerSample,
      ErrorGroup,
      ErrorOccurrence,
      EmailTestLog,
      EmailSettings,
      EmailLog,
      ScopedSetting,
    ]),
  ],
  controllers: [
    UserPreferenceController,
    CompanyExportController,
    DataImportController,
    UserController,
    RoleController,
    PermissionController,
    UserRoleController,
    AuditLogController,
    UserSessionController,
    SystemConfigController,
    NotificationController,
    NotificationPreferenceController,
    AccessPolicyController,
    CustomFieldController,
    DocumentTemplateController,
    IntegrationConfigController,
    IpWhitelistController,
    ScheduledJobController,
    AutomationRuleController,
    SecurityAlertController,
    AlertRuleController,
    PasswordPolicyController,
    NotificationSettingController,
    NotificationRuleController,
    UserGroupController,
    LicenseFeatureController,
    LicenseUserController,
    SecurityPolicyController,
    WebhookEndpointController,
    ApiEndpointController,
    BackupRecordController,
    ExportDatasetController,
    SystemMonitorController,
    ErrorTrackingController,
    ComplianceRequirementController,
    TwoFactorController,
    ComplianceViolationController,
    CleanupTaskController,
    ExportTemplateController,
    EmailSettingsController,
  ],
  providers: [
    NotificationRuleDispatcherService,
    CompanyExportService,
    DataImportService,
    UserService,
    RoleService,
    PermissionService,
    RolePermissionService,
    UserRoleService,
    AuditLogService,
    UserSessionService,
    PasswordHistoryService,
    SystemConfigService,
    NotificationService,
    NotificationPreferenceService,
    UserPreferenceService,
    AdminManagementService,
    AccessPolicyService,
    CustomFieldService,
    DocumentTemplateService,
    IntegrationConfigService,
    IpWhitelistService,
    SystemJobsService,
    AutomationRuleService,
    SecurityAlertService,
    AlertRuleService,
    SecurityAlertingService,
    PasswordPolicyService,
    NotificationSettingService,
    NotificationRuleService,
    UserGroupService,
    LicenseFeatureService,
    LicenseUserService,
    SecurityPolicyService,
    WebhookEndpointService,
    WebhookDeliveryService,
    ApiEndpointService,
    BackupRecordService,
    ExportDatasetService,
    ComplianceRequirementService,
    TwoFactorService,
    ComplianceViolationService,
    CleanupTaskService,
    ExportTemplateService,
    ServerTelemetryService,
    SystemHealthService,
    ErrorTrackingService,
    EmailSettingsService,
    MailTransportService,
    ScopedSettingsService,
    // Seeders
    RoleSeederService,
    PermissionSeederService,
    SystemConfigSeederService,
    RolePermissionSeederService,
    AdminUserSeederService,
  ],
  exports: [
    MailTransportService,
    ScopedSettingsService,
    UserService,
    RoleService,
    PermissionService,
    RolePermissionService,
    UserRoleService,
    AuditLogService,
    UserSessionService,
    IpWhitelistService,
    PasswordHistoryService,
    SystemConfigService,
    NotificationService,
    NotificationPreferenceService,
    UserPreferenceService,
    AdminManagementService,
  ],
})
export class ItAdminModule { }
