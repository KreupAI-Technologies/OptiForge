import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { QuotationService } from '../services/quotation.service';
import { AcceptQuotationDto, CreateQuotationDto, RejectQuotationDto, UpdateQuotationDto } from '../dto/quotation.dto';

@Controller('sales/quotations')
export class QuotationController {
    constructor(private readonly quotationService: QuotationService) { }

    @Get()
    async findAll(
        @Query('status') status?: string,
        @Query('customerId') customerId?: string,
        @Query('search') search?: string,
    ) {
        return await this.quotationService.findAll({ status, customerId, search });
    }

    @Get(':id')
    async findOne(@Param('id') id: string) {
        return await this.quotationService.findOne(id);
    }

    @Post()
    async create(@Body() createQuotationDto: CreateQuotationDto) {
        return await this.quotationService.create(createQuotationDto);
    }

    @Put(':id')
    async update(@Param('id') id: string, @Body() updateQuotationDto: UpdateQuotationDto) {
        return await this.quotationService.update(id, updateQuotationDto);
    }

    @Delete(':id')
    async delete(@Param('id') id: string) {
        return await this.quotationService.delete(id);
    }

    @Post(':id/send')
    send(@Param('id') id: string) {
        return this.quotationService.send(id);
    }

    @Post(':id/approve')
    approve(@Param('id') id: string) {
        return this.quotationService.approve(id);
    }

    @Post(':id/accept')
    accept(@Param('id') id: string, @Body() body: AcceptQuotationDto) {
        return this.quotationService.accept(id, body ?? {});
    }

    @Post(':id/reject')
    reject(@Param('id') id: string, @Body() body: RejectQuotationDto) {
        return this.quotationService.reject(id, body.reason);
    }

    @Post(':id/convert')
    convert(@Param('id') id: string) {
        return this.quotationService.convert(id);
    }

    @Post(':id/revise')
    revise(@Param('id') id: string) {
        return this.quotationService.revise(id);
    }

    @Post(':id/duplicate')
    duplicate(@Param('id') id: string) {
        return this.quotationService.duplicate(id);
    }
}
