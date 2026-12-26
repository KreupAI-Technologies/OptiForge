import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentReminderProcessor } from './processors/payment-reminder.processor';
import { FINANCE_REMINDERS_QUEUE } from './services/payment-reminder.service';

// Entities
import {
  ChartOfAccounts,
  GeneralLedger,
  JournalEntry,
  JournalEntryLine,
  Invoice,
  InvoiceLine,
  Payment,
  BankAccount,
  BankReconciliation,
  BankStatement,
  ReconciliationMatch,
  FinancialYear,
  FinancialPeriod,
  Budget,
  BudgetLine,
  CostCenter,
  StandardCost,
  VarianceAnalysis,
  WIPAccounting,
  JobCostSheet,
  CashFlowTransaction,
  AnticipatedReceipt,
  AnticipatedPayment,
  FixedAsset,
  AssetDepreciation,
  AssetMaintenance,
  TaxMaster,
  GstReturn,
  TdsReturn,
  TdsChallan,
  PeriodCloseStep,
} from './entities';
import { ApVendorAccount } from './entities/ap-vendor-account.entity';
import { ArCustomerAccount } from './entities/ar-customer-account.entity';
import { AdvancedFeature } from './entities/advanced-feature.entity';
import { IntercompanyTransaction } from './entities/intercompany-transaction.entity';
import { CashTransaction } from './entities/cash-transaction.entity';
import { CurrencyMaster } from './entities/currency-master.entity';
import { CollectionActivity } from './entities/collection-activity.entity';
import { PaymentReminder } from './entities/payment-reminder.entity';
import { ForecastScenario } from './entities/forecast-scenario.entity';
import {
  FinanceExchangeRate,
  FinanceRecurringTransaction,
  FinanceApprovalWorkflow,
  FinanceAlert,
  FinanceDocument,
  FinanceAuditTrail,
  FinanceCreditLimit,
  FinanceInvestment,
  FinanceReportTemplate,
} from './entities/finance-extras.entity';

// Controllers
import {
  ChartOfAccountsController,
  ChartOfAccountsSeederController,
  JournalEntryController,
  InvoiceController,
  PaymentController,
  FinancialReportsController,
  JobCostSheetController,
  BudgetController,
  FixedAssetController,
  CostCenterController,
  TaxMasterController,
  CashAnalyticsController,
} from './controllers';
import { AdvancedAnalyticsController } from './controllers/advanced-analytics.controller';
import { ApVendorAccountController } from './controllers/ap-vendor-account.controller';
import { ArCustomerAccountController } from './controllers/ar-customer-account.controller';
import { AdvancedFeatureController } from './controllers/advanced-feature.controller';
import { IntercompanyTransactionController } from './controllers/intercompany-transaction.controller';
import { CashTransactionController } from './controllers/cash-transaction.controller';
import { CurrencyMasterController } from './controllers/currency-master.controller';
import { CollectionActivityController } from './controllers/collection-activity.controller';
import { PaymentReminderController } from './controllers/payment-reminder.controller';
import { PartyStatementController } from './controllers/party-statement.controller';
import { PartyStatementService } from './services/party-statement.service';
import { FinanceDashboardController } from './controllers/finance-dashboard.controller';
import { FinanceDashboardService } from './services/finance-dashboard.service';
import { ForecastScenarioController } from './controllers/forecast-scenario.controller';

// Services
import {
  ChartOfAccountsService,
  ChartOfAccountsSeederService,
  JournalEntryService,
  InvoiceService,
  PaymentService,
  FinancialReportsService,
  FinancialPeriodSeederService,
  TaxConfigSeederService,
  CostCenterSeederService,
  JobCostSheetService,
  BudgetCrudService,
  FixedAssetService,
  CostCenterCrudService,
  TaxMasterService,
  CashAnalyticsService,
} from './services';
import { BankReconciliationService } from './services/bank-reconciliation.service';
import { BankAccountService } from './services/bank-account.service';
import { CreditControlService } from './services/credit-control.service';
import { CreditControlController } from './controllers/credit-control.controller';
import { CreditLimitRequest } from './entities/credit-limit-request.entity';
import { FinancialPeriodService } from './services/financial-period.service';
import { ProfitCenterService } from './services/profit-center.service';
import { AssetDisposalService } from './services/asset-disposal.service';
import { AssetDisposalController } from './controllers/asset-disposal.controller';
import { AssetDisposal } from './entities/asset-disposal.entity';
import { FinancialPeriodController } from './controllers/financial-period.controller';
import { BankAccountController } from './controllers/bank-account.controller';
import { BankReconciliationController } from './controllers/bank-reconciliation.controller';
import { ConsolidationService } from './services/consolidation.service';
import { FinanceSeederService } from './services/finance-seeder.service';
import { LedgerPostingService } from './posting/ledger-posting.service';
import { PostingAccount } from './posting/posting-account.entity';
import { LedgerOutboxEntry } from './posting/ledger-outbox.entity';
import { LedgerOutboxController } from './posting/ledger-outbox.controller';
import { LedgerOutboxService } from './posting/ledger-outbox.service';
import { PostingAccountsController } from './posting/posting-accounts.controller';
import { PostingAccountsService } from './posting/posting-accounts.service';
import { AdvancedAnalyticsService } from './services/advanced-analytics.service';
import { ApVendorAccountService } from './services/ap-vendor-account.service';
import { ArCustomerAccountService } from './services/ar-customer-account.service';
import { AdvancedFeatureService } from './services/advanced-feature.service';
import { IntercompanyTransactionService } from './services/intercompany-transaction.service';
import { CashTransactionService } from './services/cash-transaction.service';
import { CurrencyMasterService } from './services/currency-master.service';
import { CollectionActivityService } from './services/collection-activity.service';
import { PaymentReminderService } from './services/payment-reminder.service';
import { InvoiceOverdueService } from './services/invoice-overdue.service';
import { ForecastScenarioService } from './services/forecast-scenario.service';
import { FinanceExtrasService } from './services/finance-extras.service';
import { FinanceExtrasController } from './controllers/finance-extras.controller';
import { FinanceOperationsService } from './services/finance-operations.service';
import { FinanceOperationsController } from './controllers/finance-operations.controller';
import { Company } from '../core/entities/company.entity';

// Statutory filings + period close + reports export
import { GstReturnService } from './services/gst-return.service';
import { TdsReturnService } from './services/tds-return.service';
import { PeriodCloseService } from './services/period-close.service';
import { GstReturnController } from './controllers/gst-return.controller';
import { TdsReturnController } from './controllers/tds-return.controller';
import { PeriodCloseController } from './controllers/period-close.controller';
import { StatementsExportController } from './controllers/statements-export.controller';
import { CashForecastController } from './controllers/cash-forecast.controller';
import { CashForecastService } from './services/cash-forecast.service';
import { FinancialAnalysisService } from './services/financial-analysis.service';
import { FinancialStatementsService } from './services/financial-statements.service';

import { BooksController } from './books/books.controller';
import { BooksService } from './books/books.service';
import { TallyCheckService } from './books/tally-check.service';
import { VoucherController } from './books/voucher.controller';
import { VoucherService } from './books/voucher.service';
import { TallyController } from './tally/tally.controller';
import { TallyLedgerLink } from './tally/tally-ledger-link.entity';
import { TallyService } from './tally/tally.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      // Core Accounting
      ChartOfAccounts,
      PostingAccount,
      TallyLedgerLink,
      LedgerOutboxEntry,
      GeneralLedger,
      Company,

      // Journal Entries
      JournalEntry,
      JournalEntryLine,

      // Invoicing
      Invoice,
      InvoiceLine,

      // Payments
      Payment,

      // Banking
      BankAccount,
      BankReconciliation,
      BankStatement,
      ReconciliationMatch,

      // Financial Periods
      FinancialYear,
      FinancialPeriod,

      // Budgeting
      Budget,
      BudgetLine,

      // Cost Accounting
      CostCenter,
      StandardCost,
      VarianceAnalysis,
      WIPAccounting,
      JobCostSheet,

      // Cash Flow
      CashFlowTransaction,
      AnticipatedReceipt,
      AnticipatedPayment,

      // Fixed Assets
      FixedAsset,
      AssetDepreciation,
      AssetMaintenance,

      // Taxation
      TaxMaster,

      // Statutory filings (GST/TDS returns, challans) + period close
      GstReturn,
      TdsReturn,
      TdsChallan,
      PeriodCloseStep,

      // Accounts Payable / Receivable master
      ApVendorAccount,
      ArCustomerAccount,
      AdvancedFeature,

      // Net-new finance subsystems
      IntercompanyTransaction,
      CashTransaction,
      CurrencyMaster,
      CollectionActivity,
      PaymentReminder,
      ForecastScenario,

      // Finance extras (new page-backing entities)
      FinanceExchangeRate,
      FinanceRecurringTransaction,
      FinanceApprovalWorkflow,
      FinanceAlert,
      FinanceDocument,
      FinanceAuditTrail,
      FinanceCreditLimit,
      CreditLimitRequest,
      AssetDisposal,
      FinanceInvestment,
      FinanceReportTemplate,
    ]),

    // Async delivery of payment reminders via Bull (Redis from global forRootAsync).
    BullModule.registerQueue({
      name: FINANCE_REMINDERS_QUEUE,
      defaultJobOptions: {
        removeOnComplete: true,
        removeOnFail: 5000, // kept for inspection and retry (GET /admin/jobs)
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
      },
    }),

    // EmailService for real email delivery.
    NotificationsModule,
  ],
  controllers: [
    BooksController,
    VoucherController,
    TallyController,
    BankAccountController,
    BankReconciliationController,
    CreditControlController,
    AssetDisposalController,
    FinancialPeriodController,
    PostingAccountsController,
    LedgerOutboxController,
    ChartOfAccountsController,
    ChartOfAccountsSeederController,
    JournalEntryController,
    InvoiceController,
    PaymentController,
    FinancialReportsController,
    JobCostSheetController,
    BudgetController,
    FixedAssetController,
    CostCenterController,
    TaxMasterController,
    CashAnalyticsController,
    AdvancedAnalyticsController,
    ApVendorAccountController,
    ArCustomerAccountController,
    AdvancedFeatureController,
    IntercompanyTransactionController,
    CashTransactionController,
    CurrencyMasterController,
    CollectionActivityController,
    PaymentReminderController,
    PartyStatementController,
    FinanceDashboardController,
    ForecastScenarioController,
    FinanceExtrasController,
    FinanceOperationsController,
    GstReturnController,
    TdsReturnController,
    PeriodCloseController,
    StatementsExportController,
    CashForecastController,
  ],
  providers: [
    BooksService,
    TallyCheckService,
    VoucherService,
    TallyService,
    ChartOfAccountsService,
    ChartOfAccountsSeederService,
    JournalEntryService,
    LedgerPostingService,
    PostingAccountsService,
    LedgerOutboxService,
    InvoiceService,
    PaymentService,
    FinancialReportsService,
    FinancialStatementsService,
    BankReconciliationService,
    BankAccountService,
    CreditControlService,
    FinancialPeriodService,
    ProfitCenterService,
    AssetDisposalService,
    FinancialPeriodSeederService,
    TaxConfigSeederService,
    CostCenterSeederService,
    ConsolidationService,
    FinanceSeederService,
    JobCostSheetService,
    BudgetCrudService,
    FixedAssetService,
    CostCenterCrudService,
    TaxMasterService,
    CashAnalyticsService,
    AdvancedAnalyticsService,
    ApVendorAccountService,
    ArCustomerAccountService,
    AdvancedFeatureService,
    IntercompanyTransactionService,
    CashTransactionService,
    CurrencyMasterService,
    CollectionActivityService,
    PaymentReminderService,
    InvoiceOverdueService,
    PartyStatementService,
    FinanceDashboardService,
    PaymentReminderProcessor,
    ForecastScenarioService,
    FinanceExtrasService,
    FinanceOperationsService,
    GstReturnService,
    TdsReturnService,
    PeriodCloseService,
    CashForecastService,
    FinancialAnalysisService,
  ],
  exports: [
    ChartOfAccountsService,
    ChartOfAccountsSeederService,
    JournalEntryService,
    LedgerPostingService,
    PostingAccountsService,
    LedgerOutboxService,
    InvoiceService,
    PaymentService,
    FinancialReportsService,
    FinancialStatementsService,
    BankReconciliationService,
    FinancialPeriodSeederService,
    TaxConfigSeederService,
    CostCenterSeederService,
    ConsolidationService,
    FinanceSeederService,
  ],
})
export class FinanceModule {}
