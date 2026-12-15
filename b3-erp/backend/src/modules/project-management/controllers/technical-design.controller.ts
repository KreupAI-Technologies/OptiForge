import { Controller, Get, Post, Patch, Body, Param } from '@nestjs/common';
import { TechnicalDesignService } from '../services/technical-design.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { BOMHeader } from '../entities/bom-header.entity';

@Controller('api/technical-design')
export class TechnicalDesignController {
    constructor(private readonly service: TechnicalDesignService) { }

    @Get('at-risk/:projectId')
    getAtRiskTasks(@Param('projectId') projectId: string) {
        return this.service.getAtRiskDesignTasks(projectId);
    }

    @Post('bom')
    createBOM(@Body(new EntityBodyPipe(BOMHeader)) data: { projectId: string; name: string }) {
        return this.service.createBOMHeader(data.projectId, data.name);
    }

    @Get('bom/:id')
    getBOM(@Param('id') id: string) {
        return this.service.getBOM(id);
    }

    @Post('bom/:id/explode')
    explodeBOM(@Param('id') id: string, @Body() data: { itemId: string; quantity: number }) {
        return this.service.explodePrototypeToBOM(id, data.itemId, data.quantity);
    }

    @Patch('bom/:id/verify')
    verifyBOM(@Param('id') id: string, @Body('verifiedBy') verifiedBy: string) {
        return this.service.verifyAndLockBOM(id, verifiedBy);
    }

    @Patch('bom/:id/release')
    releaseBOM(@Param('id') id: string) {
        return this.service.releaseBOM(id);
    }
}
