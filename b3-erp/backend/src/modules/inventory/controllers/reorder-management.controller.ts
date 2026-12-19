import {
    Controller,
    Get,
    Post,
    Put,
    Body,
    Param,
    Query,
    HttpStatus,
    Req,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiParam,
    ApiQuery,
} from '@nestjs/swagger';
import { ReorderManagementService, ReorderSuggestion, InventoryItem } from '../services/reorder-management.service';

@ApiTags('Inventory - Reorder Management')
@Controller('inventory/reorder')
export class ReorderManagementController {
    constructor(private readonly reorderService: ReorderManagementService) { }

    @Get('suggestions')
    @ApiOperation({ summary: 'Generate reorder suggestions' })
    @ApiResponse({ status: HttpStatus.OK })
    async generateSuggestions(): Promise<ReorderSuggestion[]> {
        return this.reorderService.generateReorderSuggestions();
    }

    @Get('open-requisitions')
    @ApiOperation({ summary: 'Items already on an open replenishment requisition' })
    async openRequisitions() {
        return this.reorderService.openReplenishmentLines();
    }

    @Post('suggestions/:id/approve')
    @ApiOperation({ summary: 'Approve reorder suggestion' })
    @ApiParam({ name: 'id' })
    @ApiResponse({ status: HttpStatus.OK })
    async approveSuggestion(
        @Param('id') id: string,
        @Req() req: any,
        @Body('quantity') quantity?: number,
    ): Promise<ReorderSuggestion> {
        // The approver is the signed-in user, not a name from the request body.
        return this.reorderService.approveSuggestion(id, req.user?.username ?? req.user?.id, quantity);
    }

    @Post('suggestions/:id/create-pr')
    @ApiOperation({ summary: 'Create Purchase Requisition from suggestion' })
    @ApiParam({ name: 'id' })
    @ApiResponse({ status: HttpStatus.CREATED })
    async createPurchaseRequisition(
        @Param('id') id: string,
        @Req() req: any,
        @Body('quantity') quantity?: number,
    ): Promise<{ prId: string }> {
        const prId = await this.reorderService.createPurchaseRequisition(id, req.user, quantity);
        return { prId };
    }

    @Get('analysis')
    @ApiOperation({ summary: 'Get stock analysis' })
    @ApiResponse({ status: HttpStatus.OK })
    async getStockAnalysis(): Promise<any[]> {
        return this.reorderService.getStockAnalysis();
    }

    @Get('report')
    @ApiOperation({ summary: 'Get reorder report' })
    @ApiResponse({ status: HttpStatus.OK })
    async getReorderReport(): Promise<any> {
        return this.reorderService.getReorderReport();
    }

    @Put('items/:id/parameters')
    @ApiOperation({ summary: 'Update reorder parameters' })
    @ApiParam({ name: 'id' })
    @ApiResponse({ status: HttpStatus.OK })
    async updateParameters(
        @Param('id') id: string,
        @Body() params: any,
    ): Promise<InventoryItem> {
        return this.reorderService.updateReorderParameters(id, params);
    }

    @Get('items/:id/optimize')
    @ApiOperation({ summary: 'Get optimization suggestions' })
    @ApiParam({ name: 'id' })
    @ApiResponse({ status: HttpStatus.OK })
    async optimizeParameters(@Param('id') id: string): Promise<any> {
        return this.reorderService.optimizeReorderParameters(id);
    }
}
