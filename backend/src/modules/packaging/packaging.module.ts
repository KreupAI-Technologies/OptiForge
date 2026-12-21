import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  PackagingJob,
  PackagingMaterial,
  PackagingShippingBill,
  PackagingStaging,
} from './entities/packaging.entity';
import { PackagingController } from './packaging.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PackagingMaterial,
      PackagingJob,
      PackagingStaging,
      PackagingShippingBill,
    ]),
  ],
  controllers: [PackagingController],
})
export class PackagingModule {}
