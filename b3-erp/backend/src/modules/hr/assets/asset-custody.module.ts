import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssetAllocation } from '../entities/asset-allocation.entity';
import { AssetItem } from '../entities/asset-item.entity';
import { AssetReturn } from '../entities/asset-return.entity';
import { AssetCustodyController } from './asset-custody.controller';
import { AssetCustodyService } from './asset-custody.service';

@Module({
  imports: [TypeOrmModule.forFeature([AssetItem, AssetAllocation, AssetReturn])],
  controllers: [AssetCustodyController],
  providers: [AssetCustodyService],
})
export class AssetCustodyModule {}
