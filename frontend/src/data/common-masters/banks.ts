export interface Bank {
  id: string;
  bankCode: string;
  bankName: string;
  branchName: string;
  branchCode: string;

  // Account Details
  accountNumber: string;
  accountType: 'savings' | 'current' | 'cash_credit' | 'overdraft' | 'fixed_deposit';
  accountHolderName: string;
  accountCurrency: string;

  // Bank Identification
  ifscCode: string;
  micrCode?: string;
  swiftCode?: string;
  ibanNumber?: string;

  // Contact Information
  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  phone: string;
  email: string;
  contactPerson?: string;

  // Balances
  currentBalance: number;
  openingBalance: number;
  availableBalance: number;
  overdraftLimit?: number;
  minimumBalance: number;

  // Transaction Limits
  dailyTransactionLimit?: number;
  singleTransactionLimit?: number;
  monthlyTransactionLimit?: number;

  // Usage & Purpose
  isPrimaryAccount: boolean;
  accountPurpose: 'operations' | 'payroll' | 'tax' | 'vendor_payments' | 'customer_receipts' | 'multi_purpose';
  allowedTransactionTypes: string[];

  // Internet Banking
  internetBankingEnabled: boolean;
  internetBankingId?: string;
  lastLoginDate?: string;

  // Integration
  bankIntegrationEnabled: boolean;
  apiEndpoint?: string;
  lastSyncDate?: string;
  autoReconciliation: boolean;

  // Statistics
  totalDeposits: number;
  totalWithdrawals: number;
  transactionCount: number;
  lastTransactionDate: string;

  // Compliance
  taxDeductionAccount: boolean;
  gstRegistered: boolean;
  gstNumber?: string;

  isActive: boolean;
  createdBy: string;
  createdDate: string;
  modifiedBy: string;
  modifiedDate: string; currency?: string;
}
