import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ContractService } from '../services/contract.service';
import { VendorContract } from '../entities/vendor-contract.entity';
import {
    AmendContractDto,
    ContractNoteDto,
    CreateVendorContractDto,
    RejectContractDto,
    RenewContractDto,
    TerminateContractDto,
    UpdateVendorContractDto,
    VendorContractListQueryDto,
} from '../dto/vendor-contract.dto';

/**
 * Vendor contract lifecycle: draft -> submit -> approve (active) or reject
 * (back to draft); active -> amend / renew / terminate; active past its end
 * date -> expired (nightly and on read); expired -> renew. The acting user
 * comes from the login, never from the body.
 */
@ApiTags('Procurement - Vendor Contracts')
@Controller('procurement/contracts')
export class VendorContractController {
    constructor(private readonly contractService: ContractService) { }

    @Post()
    @ApiOperation({ summary: 'Create a draft vendor contract' })
    create(@Body() dto: CreateVendorContractDto): Promise<VendorContract> {
        return this.contractService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'Get all vendor contracts' })
    findAll(@Query() filters: VendorContractListQueryDto): Promise<VendorContract[]> {
        return this.contractService.findAll(filters);
    }

    @Get('insights')
    @ApiOperation({ summary: 'Register checks, spend under contract, renewals and audit trail' })
    getInsights() {
        return this.contractService.insights();
    }

    @Get('statistics')
    @ApiOperation({ summary: 'Get contract statistics' })
    getStatistics() {
        return this.contractService.getContractStatistics();
    }

    @Get('expiring')
    @ApiOperation({ summary: 'Get expiring contracts' })
    getExpiring(@Query('days') days?: string): Promise<VendorContract[]> {
        const n = Number(days);
        return this.contractService.checkExpiringContracts(Number.isFinite(n) && n > 0 ? n : 30);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get vendor contract by ID' })
    findOne(@Param('id') id: string): Promise<VendorContract> {
        return this.contractService.findOne(id);
    }

    @Put(':id')
    @ApiOperation({ summary: 'Edit a draft vendor contract' })
    update(@Param('id') id: string, @Body() dto: UpdateVendorContractDto): Promise<VendorContract> {
        return this.contractService.update(id, dto);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a draft vendor contract' })
    delete(@Param('id') id: string): Promise<void> {
        return this.contractService.delete(id);
    }

    @Post(':id/submit')
    @ApiOperation({ summary: 'Submit contract for approval' })
    submitForApproval(@Param('id') id: string): Promise<VendorContract> {
        return this.contractService.submitForApproval(id);
    }

    @Post(':id/approve')
    @ApiOperation({ summary: 'Approve vendor contract (it becomes active)' })
    approve(@Param('id') id: string, @Body() dto: ContractNoteDto): Promise<VendorContract> {
        return this.contractService.approve(id, dto.notes);
    }

    @Post(':id/reject')
    @ApiOperation({ summary: 'Send a pending contract back to draft' })
    reject(@Param('id') id: string, @Body() dto: RejectContractDto): Promise<VendorContract> {
        return this.contractService.reject(id, dto.reason);
    }

    @Post(':id/amend')
    @ApiOperation({ summary: 'Amend an active contract' })
    amend(@Param('id') id: string, @Body() dto: AmendContractDto): Promise<VendorContract> {
        return this.contractService.amend(id, dto);
    }

    @Post(':id/terminate')
    @ApiOperation({ summary: 'Terminate vendor contract' })
    terminate(@Param('id') id: string, @Body() dto: TerminateContractDto): Promise<VendorContract> {
        return this.contractService.terminate(id, dto);
    }

    @Post(':id/renew')
    @ApiOperation({ summary: 'Renew vendor contract to a later end date' })
    renew(@Param('id') id: string, @Body() dto: RenewContractDto): Promise<VendorContract> {
        return this.contractService.renew(id, dto);
    }
}
