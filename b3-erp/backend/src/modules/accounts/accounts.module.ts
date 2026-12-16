import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// Entities
import { PettyCash } from './entities/petty-cash.entity';
import { ExpenseClaim } from './entities/expense-claim.entity';

// Services
import { PettyCashService } from './services/petty-cash.service';
import { ExpenseClaimService } from './services/expense-claim.service';

// Controllers
import { PettyCashController } from './controllers/petty-cash.controller';
import { ExpenseClaimController } from './controllers/expense-claim.controller';

/**
 * Petty cash and expense claims. Bank accounts and reconciliation live in the
 * finance module (finance/bank-accounts, finance/bank-reconciliations).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      PettyCash,
      ExpenseClaim,
    ]),
  ],
  controllers: [
    PettyCashController,
    ExpenseClaimController,
  ],
  providers: [
    PettyCashService,
    ExpenseClaimService,
  ],
  exports: [
    PettyCashService,
    ExpenseClaimService,
  ],
})
export class AccountsModule { }
