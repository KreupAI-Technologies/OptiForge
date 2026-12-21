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
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { PerformanceReviewService } from '../services/performance-review.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { PerformanceReview } from '../entities/performance-review.entity';

/** Stage, ratings and sign-offs move only through /hr/performance/reviews/* (PerformanceWorkflowService). */
const WORKFLOW_OWNED = {
  deny: [
    'status',
    'selfRating',
    'selfComments',
    'managerRating',
    'managerComments',
    'hrRating',
    'hrComments',
    'finalRating',
    'overallRating',
    'calibratedRating',
    'calibrationNotes',
    'isSelfAssessmentCompleted',
    'selfAssessmentDate',
    'isManagerReviewCompleted',
    'managerReviewDate',
    'isHrReviewCompleted',
    'hrReviewDate',
    'isEmployeeAcknowledged',
    'employeeAcknowledgementDate',
    'completedDate',
    'reviewCycleId',
  ],
};

@ApiTags('HR - PerformanceReview')
@Controller('hr/performance-reviews')
export class PerformanceReviewController {
  constructor(private readonly service: PerformanceReviewService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new performance-review' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'PerformanceReview created successfully',
  })
  async create(
    @Body(new EntityBodyPipe(PerformanceReview, WORKFLOW_OWNED)) createDto: any,
  ): Promise<any> {
    return this.service.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all performance-reviews' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of performance-reviews',
  })
  async findAll(@Query() filters: any): Promise<any[]> {
    return this.service.findAll(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get performance-review by ID' })
  @ApiParam({ name: 'id', description: 'PerformanceReview ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'PerformanceReview details',
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'PerformanceReview not found' })
  async findOne(@Param('id') id: string): Promise<any> {
    return this.service.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update performance-review' })
  @ApiParam({ name: 'id', description: 'PerformanceReview ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'PerformanceReview updated successfully',
  })
  async update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PerformanceReview, WORKFLOW_OWNED)) updateDto: any,
  ): Promise<any> {
    return this.service.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete performance-review' })
  @ApiParam({ name: 'id', description: 'PerformanceReview ID' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'PerformanceReview deleted successfully',
  })
  async remove(@Param('id') id: string): Promise<void> {
    return this.service.remove(id);
  }
}
