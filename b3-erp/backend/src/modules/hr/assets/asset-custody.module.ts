import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssetAllocation } from '../entities/asset-allocation.entity';
import { AssetItem } from '../entities/asset-item.entity';
import { AssetRequest } from '../entities/asset-request.entity';
import { AssetReturn } from '../entities/asset-return.entity';
import { AssetCustodyController } from './asset-custody.controller';
import { AssetCustodyService } from './asset-custody.service';
import { AssetRequestWorkflowController } from './asset-request-workflow.controller';
import { AssetRequestWorkflowService } from './asset-request-workflow.service';

@Module({
  imports: [TypeOrmModule.forFeature([AssetItem, AssetAllocation, AssetReturn, AssetRequest])],
  controllers: [AssetCustodyController, AssetRequestWorkflowController],
  providers: [AssetCustodyService, AssetRequestWorkflowService],
})
export class AssetCustodyModule {}
