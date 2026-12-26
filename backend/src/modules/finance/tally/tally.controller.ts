import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsObject, IsOptional } from 'class-validator';
import type { Response } from 'express';
import { ImportOptions, TallyService } from './tally.service';

const upload = FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } });

/** Sent beside the file, so everything arrives as text. */
export class TallyImportDto implements ImportOptions {
  @IsOptional()
  @Transform(({ value }) => value || undefined)
  @IsDateString()
  openingDate?: string;

  /** JSON: Tally ledger name to account id, or "new". */
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    try {
      return value ? JSON.parse(value) : undefined;
    } catch {
      return value;
    }
  })
  @IsObject()
  accounts?: Record<string, string>;
}

function bytes(file: Express.Multer.File | undefined): Buffer {
  if (!file?.buffer?.length) {
    throw new BadRequestException('Attach the XML file from Tally as "file"');
  }
  return file.buffer;
}

/** Ledgers and vouchers to and from Tally, as Tally's XML. */
@ApiTags('Finance - Tally')
@Controller('finance/tally')
export class TallyController {
  constructor(private readonly tally: TallyService) {}

  @Post('preview')
  @UseInterceptors(upload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Read a Tally file and say what importing it would do' })
  preview(@Body() dto: TallyImportDto, @UploadedFile() file?: Express.Multer.File) {
    return this.tally.preview(bytes(file), dto);
  }

  // Under "approval" so it needs the finance approval permission: it changes the ledger.
  @Post('approval/import')
  @UseInterceptors(upload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Enter a Tally file; call again while vouchers remain' })
  import(@Body() dto: TallyImportDto, @UploadedFile() file?: Express.Multer.File) {
    return this.tally.import(bytes(file), dto);
  }

  @Get('export/masters')
  @ApiProduces('application/xml')
  @ApiOperation({ summary: 'Ledgers with opening balances, to import in Tally as Masters' })
  async masters(
    @Res({ passthrough: true }) res: Response,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.send(res, 'masters', await this.tally.exportMasters({ startDate, endDate }));
  }

  @Get('export/vouchers')
  @ApiProduces('application/xml')
  @ApiOperation({ summary: 'Vouchers, to import in Tally as Transactions' })
  async vouchers(
    @Res({ passthrough: true }) res: Response,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.send(res, 'vouchers', await this.tally.exportVouchers({ startDate, endDate }));
  }

  private send(res: Response, name: string, xml: string): StreamableFile {
    res.set({
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="tally-${name}.xml"`,
    });
    return new StreamableFile(Buffer.from(xml, 'utf8'));
  }
}
