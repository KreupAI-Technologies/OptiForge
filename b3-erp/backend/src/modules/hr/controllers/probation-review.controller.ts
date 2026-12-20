import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProbationReviewService } from '../services/probation-review.service';
import { ProbationReview } from '../entities/probation-review.entity';

import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('HR - Probation Reviews')
@Controller('hr/probation-reviews')
export class ProbationReviewController {
  constructor(private readonly service: ProbationReviewService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
  ): Promise<ProbationReview[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<ProbationReview> {
    return this.service.findOne(id);
  }

  // Writes go through hr/probation (ProbationController), which applies the
  // probation workflow; this controller only reads the raw rows.
}
