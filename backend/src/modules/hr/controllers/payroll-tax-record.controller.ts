import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { PayrollTaxRecordService } from '../services/payroll-tax-record.service';
import { PayrollTaxRecord } from '../entities/payroll-tax-record.entity';

import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
class EmailForm16Dto {
  @IsOptional()
  @IsEmail()
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  message?: string;
}

@ApiTags('HR - Payroll Tax Records')
@Controller('hr/tax-records')
export class PayrollTaxRecordController {
  constructor(private readonly service: PayrollTaxRecordService) {}

  @Get()
  @ApiOperation({ summary: 'Get TDS / declarations / Form-16 records' })
  @ApiQuery({ name: 'companyId', required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'financialYear', required: false })
  @ApiQuery({ name: 'search', required: false })
  findAll(
    @Query('companyId') companyId?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('financialYear') financialYear?: string,
    @Query('search') search?: string,
  ): Promise<PayrollTaxRecord[]> {
    return this.service.findAll({
      companyId,
      category,
      status,
      financialYear,
      search,
    });
  }

  @Get('form16/bundle.pdf')
  @ApiOperation({ summary: 'All generated/issued Form 16 (Part B) of a year in one PDF' })
  @ApiQuery({ name: 'financialYear', required: false })
  async form16Bundle(
    @Query('financialYear') financialYear: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { buffer, fileBase } = await this.service.form16Bundle(financialYear);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileBase}.pdf"`,
    });
    return new StreamableFile(buffer);
  }

  @Get(':id/form16.pdf')
  @ApiOperation({ summary: 'Form 16 (Part B) certificate as PDF' })
  async form16Pdf(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { buffer, fileBase } = await this.service.form16Pdf([id]);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileBase}.pdf"`,
    });
    return new StreamableFile(buffer);
  }

  @Post(':id/form16/email')
  @ApiOperation({ summary: 'E-mail the Form 16 (Part B) PDF to the employee' })
  emailForm16(
    @Param('id') id: string,
    @Body() body: EmailForm16Dto,
  ): Promise<{ sentTo: string; status: string }> {
    return this.service.emailForm16(id, body?.to, body?.message);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a tax record by ID' })
  findOne(@Param('id') id: string): Promise<PayrollTaxRecord> {
    return this.service.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a tax record' })
  create(
    @Body(new EntityBodyPipe(PayrollTaxRecord))
    body: Partial<PayrollTaxRecord> & { companyId?: string },
  ): Promise<PayrollTaxRecord> {
    return this.service.create(body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a tax record' })
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PayrollTaxRecord)) body: Partial<PayrollTaxRecord>,
  ): Promise<PayrollTaxRecord> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a tax record' })
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
