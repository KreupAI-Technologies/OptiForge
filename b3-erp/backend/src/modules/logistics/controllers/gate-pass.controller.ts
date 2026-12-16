import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { GatePassService } from '../services/gate-pass.service';

const actor = () => TenantContext.current()?.username ?? 'system';

@Controller('api/logistics/gate-pass')
export class GatePassController {
    constructor(private readonly gatePassService: GatePassService) { }

    @Get()
    async listGatePasses() {
        return {
            success: true,
            data: await this.gatePassService.listGatePasses()
        };
    }

    @Post()
    async createGatePass(
        @Body() body: { type: string; vehicle: string; driver: string; items: any[]; referenceId?: string }
    ) {
        const result = await this.gatePassService.createGatePass({
            type: body.type as any,
            vehicleNumber: body.vehicle,
            driverName: body.driver,
            items: Array.isArray(body.items) ? body.items : [],
            referenceId: body.referenceId ?? '',
            issuedBy: actor(),
        });
        return {
            success: true,
            data: result
        };
    }

    @Post(':id/check-out')
    async recordCheckOut(
        @Param('id') passId: string,
        @Body() body: { securityOfficer: string }
    ) {
        const result = await this.gatePassService.recordCheckOut(passId, body?.securityOfficer || actor());
        return {
            success: true,
            data: result
        };
    }

    @Post(':id/check-in')
    async recordCheckIn(
        @Param('id') passId: string,
        @Body() body: { securityOfficer: string }
    ) {
        const result = await this.gatePassService.recordCheckIn(passId, body?.securityOfficer || actor());
        return {
            success: true,
            data: result
        };
    }

    @Get(':id')
    async getGatePass(@Param('id') passId: string) {
        const result = await this.gatePassService.getGatePass(passId);
        return {
            success: true,
            data: result
        };
    }
}
