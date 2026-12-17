import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { InventoryPolicyService } from '../services/inventory-policy.service';

export const INVENTORY_POLICY_TYPES = [
    'reorder',
    'valuation',
    'cycle-count',
    'shelf-life',
    'reservation',
] as const;

export class CreateInventoryPolicyDto {
    @IsOptional()
    @IsString()
    @MaxLength(50)
    policyCode?: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    policyName: string;

    @IsOptional()
    @IsIn(INVENTORY_POLICY_TYPES)
    policyType?: string;

    /** Null clears it. */
    @IsOptional()
    @IsString()
    @MaxLength(100)
    category?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string | null;

    /** The policy's settings, keyed by parameter (numbers, text, flags). */
    @IsOptional()
    @IsObject()
    parameters?: Record<string, string | number | boolean>;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    appliesTo?: string | null;

    @IsOptional()
    @IsIn(['active', 'inactive', 'draft'])
    status?: string;
}

export class UpdateInventoryPolicyDto extends PartialType(CreateInventoryPolicyDto) {}

@Controller('inventory/policies')
export class InventoryPolicyController {
    constructor(private readonly policyService: InventoryPolicyService) {}

    @Get()
    findAll(@Query('policyType') policyType?: string, @Query('status') status?: string, @Query('search') search?: string) {
        return this.policyService.findAll({ policyType, status, search });
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.policyService.findOne(id);
    }

    @Post()
    create(@Body() body: CreateInventoryPolicyDto) {
        return this.policyService.create(body);
    }

    @Put(':id')
    update(@Param('id') id: string, @Body() body: UpdateInventoryPolicyDto) {
        return this.policyService.update(id, body);
    }

    @Delete(':id')
    remove(@Param('id') id: string) {
        return this.policyService.remove(id);
    }
}
