import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UnitOfMeasure } from '../core/entities/uom.entity';
import { Department } from '../hr/entities/department.entity';
import { LeaveType } from '../hr/entities/leave-type.entity';
import { PaymentTerms } from '../sales/entities/payment-terms.entity';
import { CommonMastersService } from './common-masters.service';
import { CommonMastersController } from './common-masters.controller';
import { OptionList } from './option-lists/option-list.entity';
import { OptionListSeederService } from './option-lists/option-list-seeder.service';
import { OptionListsController } from './option-lists/option-lists.controller';
import { OptionListsService } from './option-lists/option-lists.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([OptionList, Department, UnitOfMeasure, PaymentTerms, LeaveType]),
  ],
  providers: [CommonMastersService, OptionListsService, OptionListSeederService],
  // Before the general controller, whose ":entity" routes would match too.
  controllers: [OptionListsController, CommonMastersController],
})
export class CommonMastersModule {}
