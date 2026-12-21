import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CustomerSegmentService } from './services/customer-segment.service';
import {
  CreateCustomerSegmentDto,
  SegmentCriteriaDto,
  UpdateCustomerSegmentDto,
} from './dto/customer-segment.dto';
import { SEGMENT_FIELDS, SEGMENT_OPERATORS } from './engines/segment-criteria';

@Controller('crm/customer-segments')
export class CustomerSegmentController {
  constructor(private readonly service: CustomerSegmentService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  /** Fields and operators a segment rule can use. */
  @Get('fields')
  fields() {
    return {
      fields: Object.entries(SEGMENT_FIELDS).map(([value, f]) => ({ value, ...f })),
      operators: SEGMENT_OPERATORS,
    };
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() body: SegmentCriteriaDto) {
    return this.service.preview(body.criteria);
  }

  @Get(':id/customers')
  members(@Param('id') id: string) {
    return this.service.members(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() data: CreateCustomerSegmentDto) {
    return this.service.create(data);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() data: UpdateCustomerSegmentDto) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
