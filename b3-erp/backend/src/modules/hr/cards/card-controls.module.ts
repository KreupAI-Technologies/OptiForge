import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CardReconciliation } from '../entities/card-reconciliation.entity';
import { CardTransaction } from '../entities/card-transaction.entity';
import { CorporateCard } from '../entities/corporate-card.entity';
import { CardControlsController } from './card-controls.controller';
import { CardControlsService } from './card-controls.service';

@Module({
  imports: [TypeOrmModule.forFeature([CorporateCard, CardTransaction, CardReconciliation])],
  controllers: [CardControlsController],
  providers: [CardControlsService],
})
export class CardControlsModule {}
