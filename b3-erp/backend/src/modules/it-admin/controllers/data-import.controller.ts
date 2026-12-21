import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DataImportService } from '../services/data-import.service';

const upload = FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } });

function fileOf(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file?.buffer?.length) throw new BadRequestException('Attach a .csv or .xlsx file as "file"');
  return file;
}

@ApiTags('IT Admin - Data Import')
@Controller('it-admin/data-import')
export class DataImportController {
  constructor(private readonly imports: DataImportService) {}

  @Get('datasets')
  @ApiOperation({ summary: 'Master data that can be imported, with their columns' })
  datasets() {
    return this.imports.list();
  }

  @Get(':dataset/template')
  @ApiOperation({ summary: 'CSV header row to fill in for a dataset' })
  @ApiProduces('text/csv')
  template(@Param('dataset') dataset: string, @Res() res: Response): void {
    const csv = this.imports.template(dataset);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${dataset.replace(/[^a-z]/g, '')}-template.csv"`,
    );
    res.send(csv);
  }

  @Post(':dataset/preview')
  @UseInterceptors(upload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Validate a .csv/.xlsx file without importing it' })
  async preview(@Param('dataset') dataset: string, @UploadedFile() file?: Express.Multer.File) {
    const f = fileOf(file);
    const result = await this.imports.preview(dataset, f.buffer, f.originalname);
    // The typed rows are only needed by commit; keep the response small.
    return { ...result, rows: result.rows.slice(0, 20) };
  }

  @Post(':dataset/commit')
  @UseInterceptors(upload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Import a .csv/.xlsx file; refused while any row is invalid' })
  commit(@Param('dataset') dataset: string, @UploadedFile() file?: Express.Multer.File) {
    const f = fileOf(file);
    return this.imports.commit(dataset, f.buffer, f.originalname);
  }
}
