import { BullModule } from '@nestjs/bull';
import { CacheModule } from '@nestjs/cache-manager';
import { Module, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmployeeFieldsResponseInterceptor } from './modules/hr/access/employee-confidential.interceptor';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { LicenseGuard } from './modules/it-admin/guards/license.guard';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessGuard } from './common/access';
import { cacheConfigFactory } from './common/cache/cache.config';
import { PasswordChangeRequiredGuard } from './common/guards/password-change-required.guard';
import { AuditLogger } from './common/logging/audit-logger.service';
import { AccessLogMiddleware } from './common/middleware/access-log.middleware';
import { AuditSubscriber, AuditTrailModule, installAuditQueryHooks } from './common/audit';
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { PersistenceModule } from './common/persistence/persistence.module';
import { SeedingModule } from './common/seeding/seeding.module';
import { RequestIntegrityInterceptor } from './common/request-integrity';
import {
  CompanyCurrencyLoader,
  CompanyCurrencySubscriber,
  installTenantQueryFilter,
  TenantInterceptor,
  TenantSubscriber,
} from './common/tenancy';
import { ExtraFieldsSubscriber } from './common/validation/extra-fields';
import { ApprovalWatchSubscriber } from './common/approvals/approval-watch.subscriber';
import { ApprovalRoutingModule } from './modules/approval-routing/approval-routing.module';
import { SegregationOfDutiesSubscriber } from './common/approvals/segregation-of-duties.subscriber';
import { ActorStampSubscriber } from './common/audit/actor-stamp.subscriber';
import { MIGRATIONS_GLOB, MIGRATIONS_TABLE } from './database/data-source';
import { databaseSsl, stripSslParams } from './database/db-ssl';
import { rateLimitConfig, CustomThrottlerGuard } from './common/security/rate-limit.config';
import { CsrfGuard } from './common/security/csrf.guard';
import { AccountsModule } from './modules/accounts/accounts.module';
import { AdvancedFeaturesModule } from './modules/advanced-features/advanced-features.module';
import { AfterSalesServiceModule } from './modules/after-sales-service/after-sales-service.module';
import { AttachmentsModule } from './modules/attachments/attachments.module';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';

// Modules
import { AuthModule } from './modules/auth/auth.module';
import { CollaborationModule } from './modules/collaboration/collaboration.module';
import { CommonMastersModule } from './modules/common-masters/common-masters.module';
import { ComplianceModule } from './modules/compliance/compliance.module';
import { CoreModule } from './modules/core/core.module';
import { CPQModule } from './modules/cpq/cpq.module';
import { CrmModule } from './modules/crm/crm.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DocumentationModule } from './modules/documentation/documentation.module';
import { EstimationModule } from './modules/estimation/estimation.module';
import { HealthModule } from './modules/health/health.module';
import { HrModule } from './modules/hr/hr.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { IotModule } from './modules/iot/iot.module';
import { ItAdminModule } from './modules/it-admin/it-admin.module';
import { PortalModule } from './modules/portal/portal.module';
import { FinanceModule } from './modules/finance/finance.module';
import { LogisticsModule } from './modules/logistics/logistics.module';
import { PackagingModule } from './modules/packaging/packaging.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { ProductionModule } from './modules/production/production.module';
import { ProjectManagementModule } from './modules/project-management/project-management.module';
import { QualityModule } from './modules/quality/quality.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SalesModule } from './modules/sales/sales.module';
import { SupportModule } from './modules/support/support.module';
import { WorkflowModule } from './modules/workflow/workflow.module';

// Scope every TypeORM select/update/delete to the request's company.
installTenantQueryFilter();
installAuditQueryHooks();

import { bullRootOptions } from './common/jobs/bull-options';
import { JobsModule } from './common/jobs/jobs.module';
@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // Rate Limiting
    ThrottlerModule.forRoot(rateLimitConfig),

    // Caching
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [ConfigModule],
      useFactory: cacheConfigFactory,
      inject: [ConfigService],
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const url = configService.get('DATABASE_URL');
        if (url) {
          return {
            type: 'postgres',
            url: stripSslParams(url),
            entities: [__dirname + '/**/*.entity{.ts,.js}'],
            migrations: [MIGRATIONS_GLOB],
            migrationsTableName: MIGRATIONS_TABLE,
            migrationsRun: configService.get('DB_MIGRATIONS_RUN') === 'true',
            synchronize: configService.get('DB_SYNCHRONIZE') === 'true',
            subscribers: [
              TenantSubscriber,
              CompanyCurrencySubscriber,
              AuditSubscriber,
              SegregationOfDutiesSubscriber,
              ActorStampSubscriber,
              ApprovalWatchSubscriber,
              ExtraFieldsSubscriber,
            ],
            logging: configService.get('DB_LOGGING') === 'true',
            ssl: databaseSsl(process.env, true),
          };
        }
        return {
          type: 'postgres',
          host: configService.get('DB_HOST', 'localhost'),
          port: +configService.get('DB_PORT', 5432),
          username: configService.get('DB_USERNAME', 'postgres'),
          password: configService.get('DB_PASSWORD', 'postgres'),
          database: configService.get('DB_DATABASE', 'manufacturing_erp'),
          entities: [__dirname + '/**/*.entity{.ts,.js}'],
          migrations: [MIGRATIONS_GLOB],
          migrationsTableName: MIGRATIONS_TABLE,
          migrationsRun: configService.get('DB_MIGRATIONS_RUN') === 'true',
          synchronize: configService.get('DB_SYNCHRONIZE') === 'true',
          subscribers: [
            TenantSubscriber,
            CompanyCurrencySubscriber,
            AuditSubscriber,
            SegregationOfDutiesSubscriber,
            ActorStampSubscriber,
            ApprovalWatchSubscriber,
            ExtraFieldsSubscriber,
          ],
          logging: configService.get('DB_LOGGING') === 'true',
          ssl: databaseSsl(process.env, false),
        };
      },
      inject: [ConfigService],
    }),
    PersistenceModule,
    SeedingModule,

    // Bull Queue
    BullModule.forRoot(bullRootOptions()),
    JobsModule,

    // Application Modules
    CoreModule,
    AccountsModule,
    CrmModule,
    CPQModule,
    SalesModule,
    AfterSalesServiceModule,
    EstimationModule,
    InventoryModule,
    HealthModule,
    AuditTrailModule,
    ProductionModule,
    ProcurementModule,
    FinanceModule,
    HrModule,
    QualityModule,
    WorkflowModule,
    AttachmentsModule,
    ReportsModule,
    DashboardModule,
    AdvancedFeaturesModule,
    LogisticsModule,
    PackagingModule,
    NotificationsModule,
    SupportModule,
    ItAdminModule,
    ProjectManagementModule,
    AuthModule,
    PrismaModule,
    CommonMastersModule,
    ComplianceModule,
    DocumentationModule,
    CollaborationModule,
    PortalModule,
    IotModule,
    ApprovalRoutingModule,
  ],
  providers: [
    CompanyCurrencyLoader,
    // Rate limiting runs first so floods are rejected before auth work.
    {
      provide: APP_GUARD,
      useClass: CustomThrottlerGuard,
    },
    // CSRF: reject cross-origin mutating requests before doing auth work.
    {
      provide: APP_GUARD,
      useClass: CsrfGuard,
    },
    // Global authentication: every route requires a valid JWT unless it is
    // annotated with @Public(). Default-deny for the whole API surface.
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // Tenant isolation: scope every request to the caller's company.
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantInterceptor,
    },
    // A user flagged mustChangePassword (e.g. the initial admin) can only use
    // the change-password flow until they have changed it.
    {
      provide: APP_GUARD,
      useClass: PasswordChangeRequiredGuard,
    },
    // Authorisation: every authenticated route needs the permission its
    // module and HTTP method call for (see common/access/access-policy.ts).
    {
      provide: APP_GUARD,
      useClass: AccessGuard,
    },
    // Subscription: unlicensed modules refused; read-only after it ends.
    {
      provide: APP_GUARD,
      useExisting: LicenseGuard,
    },
    // Write-request hygiene: server-owned fields, actor fields, prototype keys.
    // Runs after the tenant interceptor has set the caller's company.
    {
      provide: APP_INTERCEPTOR,
      useClass: RequestIntegrityInterceptor,
    },
    {
      // Pay, bank and id fields of employee rows only reach HR officers.
      provide: APP_INTERCEPTOR,
      useClass: EmployeeFieldsResponseInterceptor,
    },
    AuditLogger,
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(CorrelationIdMiddleware, AccessLogMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
